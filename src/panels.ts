import * as T from 'three'
import type {Frame} from './fracture'
import {doorHalfWidth,doorHeight,type FloorPlan} from './interiors'
import {advance,entrain,type Wake} from './flightDebris'
import {randomSequence,v} from './cityArt'
import {atmosphere,weatherTexture} from './sfSky'
import {facade} from './facade'
import type {CityLight} from './cityLight'

type V=T.Vector3
type Face={polygon:V[],normal:V,paint:V,spec:T.Vector4,building:number}
type Surface=Face & {cell:number}
type Plate=Surface & {
  p:V,center:V,velocity:V,axis:V,bend:V,spin:number,age:number,lag:number,
  gauge:number,fold:number[],radius:number,glass:boolean,bounced:boolean,wake?:Wake
}

const {clamp}=T.MathUtils
const axes=['x','y','z'] as const
type Axis=typeof axes[number]

// Cut a convex polygon without triangulating its interior. Adjacent pieces
// inherit the same intersection points, including on sloping walls.
function clip(poly:V[],axis:Axis,line:number,above:boolean){
  const out:V[]=[]
  let a=poly[poly.length-1]
  for(const b of poly){
    const da=a[axis]-line,db=b[axis]-line
    if(da*db<0)out.push(a.clone().lerp(b,da/(da-db)))
    if(above?db>=0:db<=0)out.push(b)
    a=b
  }
  return out
}
function gridPoint(f:Frame,p:V){
  const x=p.x-f.b.x,z=p.z-f.b.z
  return v((x*f.c-z*f.s)/f.dx+f.nx/2,(p.y-f.base)/f.dy,(x*f.s+z*f.c)/f.dz+f.nz/2)
}
function worldPoint(f:Frame,p:V){
  const u=(p.x-f.nx/2)*f.dx,w=(p.z-f.nz/2)*f.dz
  return v(f.b.x+f.c*u+f.s*w,f.base+p.y*f.dy,f.b.z+f.c*w-f.s*u)
}
function middle(points:V[]){
  const p=v()
  for(const q of points)p.add(q)
  return p.multiplyScalar(1/points.length)
}
export function area(poly:V[]){
  const sum=v(),a=v(),b=v()
  for(let j=2;j<poly.length;j++)sum.add(a.subVectors(poly[j-1],poly[0]).cross(b.subVectors(poly[j],poly[0])))
  return sum.length()*.5
}

// Build a sparse description of the *rendered* mesh only after first impact.
// Paired wall triangles are one physical panel. Roof triangles stay separate.
export function surfaceOf(f:Frame,geometry:T.BufferGeometry){
  const {position,plane,paint,spec}=geometry.attributes
  const indices=geometry.index!.array,faces:Face[]=[]
  const points=Array.from({length:position.count},(_,i)=>gridPoint(f,v().fromBufferAttribute(position,i)))
  for(let i=0;i<indices.length;){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    const wall=b===a+1&&indices[i+3]===b&&indices[i+4]===c+1&&indices[i+5]===c
    const polygon=wall?[points[a],points[b],points[c+1],points[c]]:[points[a],points[b],points[c]]
    i+=wall?6:3
    const normal=v().fromBufferAttribute(plane,c).normalize()
    faces.push({polygon,normal,paint:v().fromBufferAttribute(paint,c),
      spec:new T.Vector4(spec.getX(c),spec.getY(c),spec.getZ(c),spec.getW(c)),building:f.b.id})
  }
  return (cuts:number[],max=240)=>cutSurfaces(f,faces,cuts,max)
}

function cutSurfaces(f:Frame,faces:Face[],cuts:number[],max:number){
  const dims=[f.nx,f.ny,f.nz],stride=[1,f.n,f.nx]
  const removed=new Set(cuts),pieces:Surface[]=[]
  const low=[f.nx,f.ny,f.nz],high=[-1,-1,-1]
  for(const id of cuts){
    const cell=[id%f.nx,Math.floor(id/f.n),Math.floor(id/f.nx)%f.nz]
    for(let i=0;i<3;i++){low[i]=Math.min(low[i],cell[i]);high[i]=Math.max(high[i],cell[i])}
  }
  function carve(face:Face,poly:V[],dim:number,index:number){
    if(pieces.length>=max)return
    if(dim===3){
      if(!removed.has(index))return
      const polygon=poly.map(p=>worldPoint(f,p))
      if(area(polygon)>.003)pieces.push({...face,polygon,cell:index})
      return
    }
    const axis=axes[dim],last=dims[dim]-1
    let min=Infinity,maxVal=-Infinity
    for(const p of poly){min=Math.min(min,p[axis]);maxVal=Math.max(maxVal,p[axis])}
    const start=Math.max(low[dim],clamp(Math.floor(min),0,last))
    const end=Math.min(high[dim],clamp(Math.floor(maxVal),0,last))
    for(let j=start;j<=end;j++){
      let section=poly
      if(j>0&&min<j)section=clip(section,axis,j,true)
      if(section.length>=3&&j<last&&maxVal>j+1)section=clip(section,axis,j+1,false)
      if(section.length>=3)carve(face,section,dim+1,index+j*stride[dim])
    }
  }
  for(const face of faces){
    if(pieces.length>=max)break
    carve(face,face.polygon,0,0)
  }
  return pieces
}

// Crack along shared, oblique cuts. Brittle glass gets a radial fracture
// pattern, heavier cladding separates into fewer, larger sections.
export function fractureFace(polygon:V[],hit:V,glass:boolean,rand:()=>number){
  const center=middle(polygon),size=area(polygon)
  if(size<.074)return [polygon]
  if(glass){
    const closest=polygon.reduce((a,b)=>a.distanceToSquared(hit)<b.distanceToSquared(hit)?a:b)
    center.lerp(closest,.14+.44*rand())
    return polygon.map((p,i)=>[center,p,polygon[(i+1)%polygon.length]])
  }
  const a=Math.floor(rand()*polygon.length),b=(a+Math.floor(polygon.length/2))%polygon.length
  const mixEdge=(i:number)=>polygon[i].clone().lerp(polygon[(i+1)%polygon.length],.18+rand()*.64)
  const p=mixEdge(a),q=mixEdge(b)
  function side(i:number,j:number,start:V,end:V){
    const out=[start]
    while(i!==j){i=(i+1)%polygon.length;out.push(polygon[i])}
    out.push(end)
    return out
  }
  return [side(a,b,p,q),side(b,a,q,p)]
}

// Split panes from their spandrels at the same story heights used by
// exterior(). The narrow opaque strips have their own thickness and mass.
export function layers(face:Surface){
  const {polygon,spec,normal}=face
  const style=spec.w
  if(style<=0||Math.abs(normal.y)>.65||!spec.z)return [{polygon,glass:false}]
  const curtain=style===1||style>6,house=style===3,bronze=style===6
  const [lo,hi]=curtain?[.131,.94]:house?[.282,.856]:bronze?[.086,.981]:[.201,.866]
  const story=Math.max(.53,spec.y/spec.z)
  let low=Infinity,high=-Infinity
  for(const p of polygon){low=Math.min(low,p.y);high=Math.max(high,p.y)}
  const parts:{polygon:V[],glass:boolean}[]=[]
  function strip(bottom:number,top:number,glass:boolean){
    if(bottom>=high||top<=low)return
    let poly=polygon
    if(bottom>low)poly=clip(poly,'y',bottom,true)
    if(top<high&&poly.length>=3)poly=clip(poly,'y',top,false)
    if(poly.length>=3&&area(poly)>.0004)parts.push({polygon:poly,glass})
  }
  const first=Math.floor((low-spec.x)/story)
  for(let row=first;row<=Math.floor((high-spec.x)/story);row++){
    const base=spec.x+row*story
    strip(base,base+story*lo,false)
    strip(base+story*lo,base+story*hi,true)
    strip(base+story*hi,base+story,false)
  }
  return parts
}

// Clip the actual partitions of the affected stories against the new
// damage cells. Leave the door openings empty, including on tapered floors.
export function roomFaces(f:Frame,cuts:number[],point:V,plan:FloorPlan){
  const {n,nx,nz,dx,dy,dz,c,s,cells}=f
  const walls:Face[]=[],spec=new T.Vector4(0,1,1,-1)
  const taper=plan.attributes.taper
  for(const k of new Set(cuts.map(id=>Math.floor(id/n)))){
    if(k>=plan.instanceCount)continue
    for(const {across,line,left,right,door} of plan.partitions){
      const normal=across?v(s,0,c):v(c,0,-s)
      const paint=across?v(.37,.347,.296):v(.13,.207,.223)
      function corner(t:number,y:number){
        const scale=T.MathUtils.lerp(taper.getX(k),taper.getY(k),y)
        return v(nx*.5+(across?t:line)*scale/dx,k+y,nz*.5+(across?line:t)*scale/dz)
      }
      function strip(a:number,b:number,lo:number){
        const polygon=[corner(a,lo),corner(b,lo),corner(b,.94),corner(a,.94)]
        walls.push({polygon,normal,paint,spec,building:f.b.id})
      }
      if(door<left)strip(left,right,.04)
      else{
        strip(left,door-doorHalfWidth,.04)
        strip(door-doorHalfWidth,door+doorHalfWidth,doorHeight)
        strip(door+doorHalfWidth,right,.04)
      }
    }
  }
  const faces=cutSurfaces(f,walls,cuts,72),slabs:Surface[]=[]
  const nearest=(a:Surface,b:Surface)=>a.polygon[0].distanceToSquared(point)-b.polygon[0].distanceToSquared(point)
  // A floor slab falls free only when both stories bordering it are cut.
  const removed=new Set(cuts),p=v(),paint=v(.17,.15,.13),slab=new T.Vector4(0,1,1,0)
  const u=v(c,0,-s).multiplyScalar(dx*.5),w=v(s,0,c).multiplyScalar(dz*.5)
  const first=v()
  let farthest=Infinity
  for(const cell of cuts)for(const off of [-n,n]){
    if(cells[cell+off]!==2||off<0&&removed.has(cell+off))continue
    f.position(cell,p);p.y+=Math.sign(off)*dy*.5
    if(first.copy(p).sub(u).add(w).distanceToSquared(point)>farthest)continue
    const polygon=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,y])=>p.clone().addScaledVector(u,x).addScaledVector(w,y))
    slabs.push({polygon,normal:v(0,Math.sign(off),0),paint,spec:slab,cell,building:f.b.id})
    if(slabs.length>=3){
      slabs.sort(nearest);slabs.length=3
      farthest=slabs[2].polygon[0].distanceToSquared(point)
    }
  }
  // Keep the heavy floor chunks sparse so they don't crowd the lighter
  // walls and furniture out of the flight path.
  return faces.sort(nearest).slice(0,28).concat(slabs)
}

const panelVertex=`
  attribute vec3 rest,plane,paint;
  attribute vec4 spec;
  attribute vec2 tag;
  varying vec3 source,world,n,base;
  varying vec4 finish;
  varying vec2 info;
  void main(){
    world=position;source=rest;n=plane;base=paint;finish=spec;info=tag;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }`
const panelFragment=`
  ${atmosphere}
  ${facade}
  varying vec3 source,world,n,base;
  varying vec4 finish;
  varying vec2 info;
  void main(){
    keepCameraClear(world);
    vec3 eye=cameraPosition-world;
    if(dot(eye,eye)<.48)discard;
    vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
    vec3 light=surfaceLight(normal,shadowAt(world));
    vec3 color;
    if((info.y<.5||info.y>1.5)&&finish.w>0.&&abs(n.y)<.68){
      vec3 facing=dot(n,cameraPosition-source)<0.?-n:n;
      color=exterior(source,facing,finish.x,finish.y,finish.z,finish.w,info.x,base);
      color*=clamp((light+.17)/(surfaceLight(facing,shadowAt(source))+.17),vec3(.38),vec3(1.95));
    }else if(finish.w<0.&&info.y<.5){
      color=base*light;
    }else{
      vec2 uv=vec2(source.x-.58*source.z,source.y+.59*source.z);
      float speckle=.41*tileHash(floor(uv*83.))+.19*tileHash(floor(uv*31.));
      color=mix(base,vec3(.27,.236,.21),.66)*light*(.5+speckle);
    }
    if(info.y>1.5){
      vec3 refl=reflect(-normalize(eye),normal);
      float fresnel=pow(1.-abs(dot(normal,normalize(eye))),3.);
      color=mix(color,skyRadiance(refl)*vec3(.64,.89,1.),.24+.58*fresnel);
      color+=vec3(1.,.97,.88)*pow(max(0.,dot(refl,baySun)),54.);
    }
    gl_FragColor=vec4(airPerspective(color,world),1.);
    #include <colorspace_fragment>
  }`

type Landing=(p:V,previous:number,half:number,speed:number)=>{height:number,roof:number}
type Deposit=(p:V,w:number,h:number,d:number,tint:number,parent?:number)=>void
export function detachedPanels(root:T.Group,light:CityLight,landing:Landing,deposit:Deposit){
  const limit=640,vertexLimit=limit*48
  const g=new T.BufferGeometry()
  const attr=(name:string,n:number)=>{
    const a=new T.BufferAttribute(new Float32Array(vertexLimit*n),n).setUsage(T.DynamicDrawUsage)
    g.setAttribute(name,a)
    return a
  }
  const pos=attr('position',3),rest=attr('rest',3),plane=attr('plane',3),paint=attr('paint',3)
  const spec=attr('spec',4),tag=attr('tag',2)
  const mesh=new T.Mesh(g,new T.ShaderMaterial({side:T.DoubleSide,
    uniforms:{...light.uniforms,weatherField:{value:weatherTexture()}},
    vertexShader:panelVertex,fragmentShader:panelFragment}))
  mesh.name='Detached facade panels'
  mesh.frustumCulled=false;mesh.visible=false;root.add(mesh)
  const active:Plate[]=[]
  let rand=randomSequence(25379)
  function launch(piece:Surface,hit:V,dir:V,force:number,glass:boolean,delay:number,frame?:Frame,flightSpeed=0){
    const center=middle(piece.polygon),radial=center.clone().sub(hit)
    const distance=radial.length()
    radial.addScaledVector(dir,-radial.dot(dir)).normalize()
    const axis=v().crossVectors(radial,dir)
    if(axis.lengthSq()<.01)axis.set(0,1,0)
    axis.normalize()
    const mass=area(piece.polygon)
    const speed=(.58+rand()*.58)*force*(glass?.82:.49)/(1+mass*.74)
    const velocity=dir.clone().multiplyScalar(.36+rand()*.69).addScaledVector(radial,.62+rand()*.67)
    if(rand()<.17)velocity.addScaledVector(dir,-1.41)
    velocity.y+=.06+rand()*.27
    velocity.multiplyScalar(speed)
    const radius=Math.sqrt(mass)*.6
    const bend=dir.clone().multiplyScalar(glass?.009:Math.min(.19,.08*force/10)*radius)
    const fold=piece.polygon.map(pt=>clamp((distance-pt.distanceTo(hit))/(radius+.025),-1,1))
    const p=center.clone()
    const gauge=glass?.017:piece.spec.w<0?.038:.069+rand()*.076
    // Carry a portion of the shattered skin and partitions through the
    // channel. Keep the rest at the impact for the lateral spray.
    const wake=frame&&flightSpeed>2&&rand()<(piece.spec.w<0?.39:piece.spec.w===0?.12:glass?.31:.36)?
      entrain(frame,p,hit,dir,flightSpeed,velocity,rand,glass):undefined
    active.push({...piece,p,center,velocity,axis,bend,spin:(rand()<.5?1:-1)*(glass?6:2.8)*(rand()+.54),
      age:0,lag:wake?delay*.15:delay+rand()*.014,gauge,fold,radius,glass,bounced:false,wake})
    if(active.length>limit)active.shift()
  }
  function eject(panels:Surface[],hit:V,dir:V,power:number,r:number,frame?:Frame,flightSpeed=0){
    for(const piece of panels){
      const mid=middle(piece.polygon)
      const lag=.068*clamp(mid.distanceTo(hit)/r,0,1.34)
      for(const layer of layers(piece)){
        const {glass}=layer
        const delay=lag*(glass?.58:1)
        for(const polygon of fractureFace(layer.polygon,hit,glass,rand)){
          if(area(polygon)<.00045)continue
          launch({...piece,polygon},hit,dir,power,glass,delay,frame,flightSpeed)
        }
      }
    }
  }
  const q=new T.Quaternion(),out=v(),thickness=v()
  let cursor=0
  function draw(b:Plate){
    const {polygon,normal,paint:color,spec:panel,p,axis,center,age,lag,spin,glass}=b
    const n=polygon.length
    if(cursor+12*n>vertexLimit)return
    const time=Math.max(0,age-lag)
    const flex=1-Math.exp(-age*36)
    q.setFromAxisAngle(axis,spin*time)
    thickness.copy(normal).multiplyScalar(-b.gauge)
    const front=glass?2:0
    function emit(i:number,back:boolean,skin:number){
      const point=polygon[i]
      out.subVectors(point,center).addScaledVector(b.bend,b.fold[i]*flex)
      if(back)out.add(thickness)
      out.applyQuaternion(q).add(p)
      pos.setXYZ(cursor,out.x,out.y,out.z)
      rest.setXYZ(cursor,point.x,point.y,point.z)
      plane.setXYZ(cursor,normal.x,normal.y,normal.z)
      paint.setXYZ(cursor,color.x,color.y,color.z)
      spec.setXYZW(cursor,panel.x,panel.y,panel.z,panel.w)
      tag.setXY(cursor++,b.building,skin)
    }
    for(let i=1;i<n-1;i++){
      emit(0,false,front);emit(i,false,front);emit(i+1,false,front)
      emit(0,true,glass?2:1);emit(i+1,true,glass?2:1);emit(i,true,glass?2:1)
    }
    for(let i=0;i<n;i++){
      const j=(i+1)%n,edge=glass?2:1
      emit(i,false,edge);emit(j,false,edge);emit(j,true,edge)
      emit(j,true,edge);emit(i,true,edge);emit(i,false,edge)
    }
  }
  function update(dt:number){
    if(!active.length&&!mesh.visible)return
    cursor=0
    for(let i=active.length-1;i>=0;i--){
      const b=active[i],{p,velocity,glass}=b
      b.age+=dt
      const t=Math.min(dt,Math.max(0,b.age-b.lag))
      const previous=p.y,half=glass?.02:b.gauge
      if(b.age>b.lag){
        velocity.y-=4.36*t
        if(b.wake){
          if(!advance(b.wake,p,velocity,t))b.wake=undefined
        }else{
          velocity.multiplyScalar(Math.exp(-(glass?.63:.19)*t))
          p.addScaledVector(velocity,t)
        }
      }
      const hit=velocity.y<0&&t>0?landing(p,previous-half,half,glass?0:-velocity.y):null
      if(hit&&p.y<=hit.height+half){
        p.y=hit.height+half
        if(glass||b.bounced||hit.height<.02||velocity.y> -2){
          if(!glass&&hit.height>.02)deposit(p,b.radius*2,.13,b.radius*1.5,0x91897e,hit.roof)
          active.splice(i,1);continue
        }
        b.bounced=true;b.wake=undefined;velocity.multiplyScalar(.51);velocity.y*=-.46
      }
      if(b.age>(glass?3.6:11)){active.splice(i,1);continue}
      draw(b)
    }
    g.setDrawRange(0,cursor);mesh.visible=cursor>0
    for(const a of [pos,rest,plane,paint,spec,tag]){
      a.clearUpdateRanges()
      if(cursor){a.addUpdateRange(0,cursor*a.itemSize);a.needsUpdate=true}
    }
  }
  function reset(){active.length=0;rand=randomSequence(25379);mesh.visible=false;g.setDrawRange(0,0)}
  return {eject,update,reset}
}

// The tile mesh has only four corners per wall. Give the promoted wall a
// local surface that can buckle without stretching the undamaged windows.
export function deformable(f:Frame,source:T.BufferGeometry){
  const {position,plane,paint,spec}=source.attributes,idx=source.index!.array
  const a=v(),b=v(),c=v(),d=v(),lhs=v(),rhs=v(),point=v()
  const pitch=clamp(Math.sqrt(2*(f.w+f.d)*f.b.height/26000),.31,2.3)
  // Size the GPU arrays in a cheap first pass. Avoid constructing several
  // hundred thousand boxed numbers and copying them during first contact.
  let count=0,indexCount=0
  const size=new Uint8Array(idx.length)
  for(let t=0;t<idx.length;){
    const i=idx[t],j=idx[t+1],k=idx[t+2]
    if(j!==i+1||idx[t+3]!==j||idx[t+4]!==k+1||idx[t+5]!==k){
      count+=3;indexCount+=3;t+=3;continue
    }
    a.fromBufferAttribute(position,i);b.fromBufferAttribute(position,j);c.fromBufferAttribute(position,k)
    const nx=size[t]=clamp(Math.ceil(a.distanceTo(c)/pitch),1,112)
    const ny=size[t+1]=clamp(Math.ceil(a.distanceTo(b)/pitch),1,192)
    count+=(nx+1)*(ny+1);indexCount+=nx*ny*6;t+=6
  }
  const coords=new Float32Array(count*3),normals=new Float32Array(count*3)
  const colors=new Float32Array(count*3),params=new Float32Array(count*4)
  const indices=count>=65535?new Uint32Array(indexCount):new Uint16Array(indexCount)
  let cursor=0,offset=0
  for(let t=0;t<idx.length;){
    const i=idx[t],j=idx[t+1],k=idx[t+2],nx=size[t],ny=size[t+1]
    const start=cursor
    a.fromBufferAttribute(position,i);b.fromBufferAttribute(position,j);c.fromBufferAttribute(position,k)
    const px=plane.getX(k),py=plane.getY(k),pz=plane.getZ(k)
    const r=paint.getX(k),g=paint.getY(k),blue=paint.getZ(k)
    const base=spec.getX(k),height=spec.getY(k),floors=spec.getZ(k),style=spec.getW(k)
    const add=(p:V)=>{
      const q=3*cursor,w=4*cursor++
      coords[q]=p.x;coords[q+1]=p.y;coords[q+2]=p.z
      normals[q]=px;normals[q+1]=py;normals[q+2]=pz
      colors[q]=r;colors[q+1]=g;colors[q+2]=blue
      params[w]=base;params[w+1]=height;params[w+2]=floors;params[w+3]=style
    }
    if(!nx){
      add(a);add(b);add(c)
      indices[offset++]=start;indices[offset++]=start+1;indices[offset++]=start+2
      t+=3;continue
    }
    d.fromBufferAttribute(position,k+1)
    for(let y=0;y<=ny;y++){
      lhs.lerpVectors(a,b,y/ny);rhs.lerpVectors(c,d,y/ny)
      for(let x=0;x<=nx;x++){
        add(point.lerpVectors(lhs,rhs,x/nx))
        if(x&&y){
          const p=cursor-1
          indices[offset++]=p-nx-2;indices[offset++]=p-1;indices[offset++]=p-nx-1
          indices[offset++]=p-1;indices[offset++]=p;indices[offset++]=p-nx-1
        }
      }
    }
    t+=6
  }
  const geometry=new T.BufferGeometry()
  const rest=new T.BufferAttribute(coords,3),pos=rest.clone().setUsage(T.DynamicDrawUsage)
  const strain=new T.BufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',pos);geometry.setAttribute('rest',rest);geometry.setAttribute('strain',strain)
  geometry.setAttribute('plane',new T.BufferAttribute(normals,3))
  geometry.setAttribute('paint',new T.BufferAttribute(colors,3))
  geometry.setAttribute('spec',new T.BufferAttribute(params,4))
  geometry.setAttribute('token',new T.BufferAttribute(new Float32Array(count).fill(f.b.id),1))
  geometry.setIndex(new T.BufferAttribute(indices,1))
  geometry.computeBoundingSphere()
  geometry.boundingSphere!.radius+=1.5
  const deformation=v(),delta=v(),radial=v()
  function bend(hit:V,dir:V,r:number,force:number,time:number){
    const extent=Math.min(1.58,.6+r*.43),limit=(r+extent)**2
    let first=count,last=-1
    for(let i=0;i<count;i++){
      point.fromBufferAttribute(rest,i)
      const d2=point.distanceToSquared(hit)
      if(d2>limit)continue
      first=Math.min(first,i);last=i
      const dist=Math.sqrt(d2),style=params[4*i+3]
      const buckling=1-T.MathUtils.smoothstep(dist,r*.61,r+extent)
      const give=style===1||style===7?.52:style===4?.16:.32
      const depth=give*buckling*clamp(force/13,.44,1.4)
      const ripple=Math.sin(point.y*7.1+point.x*3.4-point.z*4.45)
      radial.subVectors(point,hit).normalize()
      deformation.fromBufferAttribute(pos,i).sub(point)
      delta.copy(dir).multiplyScalar(depth*(1+.27*ripple))
      delta.addScaledVector(radial,depth*(.35+.16*ripple))
      delta.y-=depth*.24
      deformation.add(delta).clampLength(0,.78)
      pos.setXYZ(i,point.x+deformation.x,point.y+deformation.y,point.z+deformation.z)
      strain.setXYZW(i,delta.x,delta.y,delta.z,time+Math.min(.089,dist*.032))
    }
    if(last<first)return
    pos.addUpdateRange(first*3,(last-first+1)*3)
    strain.addUpdateRange(first*4,(last-first+1)*4)
    pos.needsUpdate=strain.needsUpdate=true
  }
  return {geometry,bend}
}
