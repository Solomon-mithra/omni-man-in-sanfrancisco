import * as T from 'three'
import {ground} from './sfMap'
import {building,buildingCount,buildingInfo,type BuildingInfo} from './sfBuildings'
import {aerialShader,aerialUniforms} from './aerial'
import {atmosphere,weatherTexture} from './sfSky'
import {facade} from './facade'
import {floorPlan,interiorMesh,interiorProgram} from './interiors'
import {deformable,surfaceOf} from './panels'
import type {Frame} from './fracture'
import type {CityLight} from './cityLight'

// The municipal records supply real heights, while city space is divided
// by 3.8. Use the surveyed story counts wherever the inventory includes them.
export function stories(info:BuildingInfo){
  return Math.max(1,info.stories||Math.round(info.height*3.8/(info.height>6?3.8:3.18)))
}
const houses=[0xe3d9c5,0xb5bbb3,0xdcb698,0xddd4c0,0xbdb5a7,0xcdc3bb,0xe7dbcd,0xc6d0cd,0xd6c39c,0xb2b5b6,0xe4d2bf,0xe0c4aa,0xd8c6bd]
const offices=[0xdfd7bf,0x9c9991,0xc2bcb0,0x808487,0xaabbc5,0xddd4c4,0x828585]
const glass=[0x7a8d96,0x506873,0x597484,0x8c9fa9,0x435962,0x516273]
const brick=[0x985743,0xba8568,0xae765d,0x855245]
export function finish(b:BuildingInfo){
  const f=b.facade?.toLowerCase()||''
  const rnd=Math.imul(b.id+2009,1597334677)>>>0
  if(b.name==='555 California Street')return {style:6,tint:0x854736}
  if(b.name==='181 Fremont')return {style:7,tint:0x99aaaa}
  if(b.name==='101 California Street')return {style:8,tint:0xc1babb}
  if(b.name?.includes('Embarcadero Cent'))return {style:2,tint:0xe4daca}
  const group=f.includes('brick')?4:f.includes('glass')||(!f&&b.height>7&&rnd%5<2)?1:b.height<4?3:2
  const palette=group===1?glass:group===4?brick:group===3?houses:offices
  return {style:group,tint:palette[(rnd>>>5)%palette.length]}
}

const tileSize=126
type Tile={x:number,z:number,high:boolean,landmark?:boolean,ids:number[],far?:T.Mesh,near?:T.Mesh,last:number}
const temp=new T.Color()
const declarations=`
  varying vec3 wPos,albedo;
  varying vec4 surface;
  varying float item;
  #ifdef FRACTURE
    varying vec3 moved;
  #endif
`
const vertex=`
  ${declarations}
  #ifndef APPROX
    attribute vec3 plane;
    flat out vec3 planeDirection;
  #endif
  #ifdef FRACTURE
    attribute vec3 rest;
    attribute vec4 strain;
    uniform float clockTime;
  #endif
  attribute vec4 spec;
  attribute float token;
  attribute vec3 paint;
  uniform sampler2D removed;
  #ifdef APPROX
    attribute vec4 placement;
    attribute vec2 angle;
  #endif
  void main(){
    int index=int(token);
    vec3 p=position;
    #ifdef APPROX
      vec2 pt=position.xz*placement.zw;
      p.xz=placement.xy+vec2(pt.x*angle.x+pt.y*angle.y,pt.y*angle.x-pt.x*angle.y);
      p.y=spec.x+position.y*spec.y+.5*spec.y+min(0.,position.y)*2.;
    #endif
    #ifndef APPROX
      planeDirection=plane;
    #endif
    wPos=p;albedo=paint;surface=spec;item=token;
    #ifdef FRACTURE
      wPos=rest;
      float t=max(0.,clockTime-strain.w);
      float kick=exp(-t*19.)*cos(29.*t);
      moved=(modelMatrix*vec4(p-strain.xyz*kick,1.)).xyz;
      planeDirection=mat3(modelMatrix)*plane;
      gl_Position=projectionMatrix*viewMatrix*vec4(moved,1.);
    #else
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      if(texelFetch(removed,ivec2(index%512,index/512),0).r<0.)gl_Position=vec4(2.,2.,2.,1.);
    #endif
  }`
const fragment=`
  ${declarations}
  ${atmosphere}
  ${aerialShader}
  ${facade}
  #ifndef APPROX
    flat in vec3 planeDirection;
  #endif
  #ifdef FRACTURE
    uniform sampler2D broken;
    uniform vec3 basePoint,cellSize,grid;
    uniform vec2 basis,limits;
    uniform float crushLine;
    uniform vec4 impact;
    float crack(vec3 r){
      // Fracture rays branch along irregular facets in the plane of the wall.
      float dist=length(r);
      vec2 face=abs(planeDirection.y)>.65?r.xz:vec2(dot(r.xz,vec2(-planeDirection.z,planeDirection.x)),r.y);
      float arc=atan(face.y,face.x)*2.069;
      float mark=dist*6.4;
      vec2 key=vec2(floor(arc),floor(mark));
      float jitter=mix(tileHash(key),tileHash(key+vec2(0.,1.)),fract(mark))-.5;
      float angle=fract(arc)-.5+.23*jitter/max(dist,.6);
      float line=abs(angle)*dist;
      if(tileHash(floor(arc)*vec2(.43,.63))>.46&&dist>impact.w+.42)
        line=min(line,abs(angle*dist-.26*(dist-impact.w-.42)));
      float fade=1.-smoothstep(impact.w+1.,impact.w+2.1,dist);
      return fade*(1.-smoothstep(.009,.022+fwidth(dist),line));
    }
    float missing(vec3 cell){
      ivec3 g=ivec3(clamp(floor(cell),vec3(0.),grid-1.));
      return step(.0059,texelFetch(broken,ivec2(g.x,g.z+g.y*int(grid.z)),0).r);
    }
    // Interpolate the damage field across the wall. This rounds only the
    // shattered corners, preserving the outline of neighboring windows.
    float fractureEdge(vec3 q){
      vec3 p=floor(q-.5)+.5,t=fract(q-.5);
      vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.zyx;
      float a=mix(mix(missing(p),missing(p+x),t.x),mix(missing(p+z),missing(p+x+z),t.x),t.z);
      p+=y;
      float b=mix(mix(missing(p),missing(p+x),t.x),mix(missing(p+z),missing(p+x+z),t.x),t.z);
      return mix(a,b,t.y);
    }
  #endif
  void main(){
    float soot=0.;
    #ifdef FRACTURE
      keepCameraClear(moved);
      vec3 r=wPos-basePoint;
      vec3 q=vec3(dot(r.xz,vec2(basis.x,-basis.y)),r.y,dot(r.xz,basis.yx))/cellSize+grid*vec3(.5,0.,.5);
      vec2 f=wPos.xz+wPos.y*vec2(.82,-.66);
      float fine=tileHash(floor(f*19.));
      float grain=tileHash(floor(f*5.))*.64+fine*.36;
      float coarse=tileHash(floor(f*2.63));
      float splinter=(grain-.5)*.32+(coarse-.5)*.28;
      if(wPos.y<limits.x||wPos.y>limits.y+splinter||moved.y<crushLine+splinter)discard;
      float damage=fractureEdge(q)+splinter*.52;
      if(damage>.472)discard;
      soot=smoothstep(.16,.48,damage)*(.54+.42*fine);
      soot=max(soot,(1.-smoothstep(0.,.54,limits.y-wPos.y))*.89);
      if(impact.w>0.)soot=max(soot,.96*crack(wPos-impact.xyz));
    #else
      keepCameraClear(wPos);
    #endif
    #ifdef APPROX
      vec3 normal=normalize(cross(dFdx(wPos),dFdy(wPos)));
    #else
      vec3 normal=normalize(planeDirection);
      if(dot(normal,cameraPosition-wPos)<0.)normal=-normal;
    #endif
    vec3 lit;
    float dist=distance(wPos,cameraPosition);
    if(normal.y>.65){
      vec4 photo=aerial(wPos.xz);
      float choice=fract(item*.7127);
      vec3 roof=mix(vec3(.117,.116,.124),vec3(.53,.532,.511),choice);
      float grain=texture2D(weatherField,wPos.xz*.042).a;
      float paintWeight=surface.y>7.?.18:.48;
      vec3 base=mix(roof,clamp(photo.rgb,vec3(.054),vec3(.78)),paintWeight*photo.a);
      // Cap sheet joints, gravel and gutters break up large flat roofs.
      vec2 roofUV=mat2(.987,.161,-.161,.987)*wPos.xz;
      if(wPos.z> -624.&&wPos.x>800.)roofUV=mat2(.707,.707,-.707,.707)*wPos.xz;
      float edge=abs(fract(roofUV.x*1.419+choice)-.5);
      float joint=1.-smoothstep(.014,.022+fwidth(roofUV.x),edge);
      float finish=tileHash(floor(roofUV*vec2(1.419,.355))*.61);
      float fading=1.-smoothstep(28.,184.,dist);
      float shadow=shadowAt(wPos);
      if(surface.w==0.)base=albedo;
      else base*=(.754+.298*grain)*(1.+fading*(.113*(finish-.5)-.29*joint));
      lit=base*surfaceLight(normal,shadow);
    }else if(surface.w==0.){lit=albedo*surfaceLight(normal,shadowAt(wPos));}
    else{
      #ifdef APPROX
        float glass=surface.w<1.5?.75:surface.w<2.5?.392:.231;
        lit=mix(albedo,vec3(.082,.114,.142),glass)*surfaceLight(normal,0.)*.83;
      #else
        lit=exterior(wPos,normal,surface.x,surface.y,surface.z,surface.w,item,albedo);
      #endif
    }
    #ifdef FRACTURE
      vec3 bent=normalize(cross(dFdx(moved),dFdy(moved)));
      float crease=1.-abs(dot(normal,bent));
      lit*=clamp(1.+.57*dot(bent-normal,baySun)-.49*crease,.38,1.49);
      gl_FragColor=vec4(airPerspective(lit*(1.-.88*soot),moved),1.);
    #else
      gl_FragColor=vec4(airPerspective(lit,wPos),1.);
    #endif
    #include <colorspace_fragment>
  }`

function farMesh(tile:Tile,material:T.ShaderMaterial,cube:T.BoxGeometry){
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',cube.getAttribute('position'))
  g.setIndex(cube.getIndex())
  const n=tile.ids.length,place=new Float32Array(4*n),angle=new Float32Array(2*n)
  const spec=new Float32Array(4*n),paint=new Float32Array(3*n)
  for(let j=0;j<n;j++){
    const b=buildingInfo(tile.ids[j]),style=finish(b)
    const y=ground(b.x,b.z)
    place.set([b.x,b.z,b.width,b.depth],4*j)
    angle.set([Math.cos(b.yaw),Math.sin(b.yaw)],2*j)
    spec.set([y,b.height,stories(b),style.style],4*j)
    temp.setHex(style.tint).toArray(paint,j*3)
  }
  g.setAttribute('placement',new T.InstancedBufferAttribute(place,4))
  g.setAttribute('angle',new T.InstancedBufferAttribute(angle,2))
  g.setAttribute('paint',new T.InstancedBufferAttribute(paint,3))
  g.setAttribute('token',new T.InstancedBufferAttribute(new Float32Array(tile.ids),1))
  g.setAttribute('spec',new T.InstancedBufferAttribute(spec,4))
  g.instanceCount=n
  g.boundingSphere=new T.Sphere(new T.Vector3(tile.x,38,tile.z),143)
  return new T.Mesh(g,material)
}

// The last index determines the flat normal in WebGL 2. A lower corner
// carries the outgoing wall normal and its upper counterpart carries the
// roof normal. This keeps window coordinates stable as the camera moves.
function nearMesh(tile:Tile,material:T.ShaderMaterial){
  const g=new T.BufferGeometry(),positions:number[]=[],indices:number[]=[]
  const spec:number[]=[],paint:number[]=[],token:number[]=[],planes:number[]=[]
  for(const id of tile.ids){
    const b=building(id),base=ground(b.x,b.z),h=b.height
    const {style,tint}=finish(b)
    const color=temp.setHex(tint),levels=stories(b)
    function shell(rings:number[][],y:number,height:number,lower:number,finishStyle=style,topScale=1,rows=levels,roof=true){
      const start=token.length
      const contours:T.Vector2[][]=[]
      for(const ring of rings){
        const first=token.length,contour:T.Vector2[]=[]
        for(let i=0;i<ring.length;i+=2){
          const x=ring[i],z=ring[i+1]
          contour.push(new T.Vector2(x,z))
          const j=token.length,k=i+2===ring.length?first:j+2
          positions.push(x,lower,z,b.x+(x-b.x)*topScale,y+height,b.z+(z-b.z)*topScale)
          const next=(i+2)%ring.length,dx=ring[next]-x,dz=ring[next+1]-z
          const ny=(topScale-1)*((x-b.x)*dz-(z-b.z)*dx)/Math.max(.01,y+height-lower)
          const scale=32767/Math.max(.00001,Math.hypot(dx,dz,ny))
          planes.push(-dz*scale,ny*scale,dx*scale,0,32767,0)
          indices.push(k,k+1,j,k+1,j+1,j)
          for(let n=0;n<2;n++){
            spec.push(y,height,rows,finishStyle)
            paint.push(color.r,color.g,color.b)
            token.push(id)
          }
        }
        contours.push(contour)
      }
      if(!roof)return
      if(rings.length===1&&rings[0].length===8){
        indices.push(start+1,start+3,start+5,start+1,start+5,start+7)
      }else{
        const triangles=T.ShapeUtils.triangulateShape(contours[0],contours.slice(1))
        for(const tri of triangles)indices.push(...tri.map(i=>start+i*2+1))
      }
    }
    // Curved crown, tapered spire and exterior elevator wings are not
    // described by the municipal ground footprints.
    if(b.name==='Salesforce Tower'){
      const outline=(t:number)=>{
        const r=7.89-1.88*Math.pow(t,2.67),ring:number[]=[]
        for(let a=0;a<32;a++){
          const theta=Math.PI*a/16
          ring.push(b.x+Math.cos(theta)*r,b.z+Math.sin(theta)*r)
        }
        return {r,ring}
      }
      for(let j=0;j<68;j++){
        const shape=outline(j/68),next=outline((j+1)/68)
        const level=base+h*j/68
        color.setHex(j<61?0x74939f:0x9abfca)
        // The thin cladding bands don't need roofs through the occupied floors.
        shell([shape.ring],level,h/68,level-.01,j<61?1:0,next.r/shape.r,1,false)
        color.setHex(0xc3cdd1)
        shell([next.ring],level+h/68-.088,.095,level+h/68-.104,0,1.018,1,j===67)
      }
      continue
    }
    if(b.name==='555 California Street'){
      const shrink=(r:number)=>b.rings.map(ring=>ring.map((v,i)=>{
        const center=i%2?b.z:b.x
        return center+(v-center)*r
      }))
      shell(b.rings,base,h*.886,base-.7,6,1,46)
      for(let j=0;j<3;j++)shell(shrink(.947-j*.082),base+h*(.886+.038*j),h*.038,base+h*(.886+.038*j)-.025,6,1,2)
      continue
    }
    if(b.name==='181 Fremont'){
      shell(b.rings,base,h*.915,base-.6,7,.824)
      const top=b.rings.map(ring=>ring.map((v,i)=>i%2?b.z+(v-b.z)*.821:b.x+(v-b.x)*.821))
      color.setHex(0xa0afb4)
      shell(top,base+h*.914,h*.037,base+h*.914,0,.581)
      const a=b.x+2.13,z=b.z-1.425
      shell([[a-.097,z-.1,a+.097,z-.1,a+.097,z+.1,a-.097,z+.1]],base+h*.95,h*.05,base+h*.92,0)
      continue
    }
    if(b.name==='Transamerica Pyramid'){
      const corners=(edge:number)=>[-1,-1,1,-1,1,1,-1,1].map((a,i,all)=>{
        const u=i%2?all[i-1]:a,v=i%2?a:all[i+1]
        return i%2?b.z+(v*.981-u*.192)*edge:b.x+(u*.981+v*.192)*edge
      })
      color.setHex(0xeee7d6)
      shell([corners(7.5)],base,50.7,base-.32,2,.278,48)
      shell([corners(2.1)],base+50.7,h-50.7,base+50.67,0,.009)
      for(const k of [-1,1]){
        const ring=corners(1.63).map((a,i)=>a+(i%2?-.86:4.32)*k)
        shell([ring],base+26.6,17.8,base+26.6,0)
      }
      continue
    }
    shell(b.rings,base,h,base-Math.min(4,.37+Math.max(b.width,b.depth)*.13))
    if(b.height<3.9||b.width<3||b.depth<2.3||b.rings.length>1)continue
    const c=Math.cos(b.yaw),s=Math.sin(b.yaw)
    function penthouse(u:number,v:number,w:number,d:number,rise:number,shade:number){
      const ring:number[]=[]
      for(let n=0;n<4;n++){
        const x=u+([-1,1,1,-1][n])*w*.5,z=v+(n<2?-1:1)*d*.5
        ring.push(b.cx+c*x+s*z,b.cz-s*x+c*z)
      }
      color.setHex(shade)
      shell([ring],base+h,rise,base+h-.032,0)
    }
    // Model roof-edge flashings as narrow, separate upright walls.
    // Work along the measured perimeter to retain recesses in the crown.
    if(h>6.5){
      const r=b.rings[0],top=base+h
      color.setHex(style===1?0x8c9da2:0xd7d2c7)
      for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){
        const x=r[j],z=r[j+1],dx=r[i]-x,dz=r[i+1]-z
        const d=Math.max(.01,Math.hypot(dx,dz))
        if(d<.52)continue
        const a=.082*dz/d,k=-.082*dx/d
        shell([[x,z,x+dx,z+dz,x+dx+a,z+dz+k,x+a,z+k]],top,.228,top-.03,0)
      }
    }
    const large=h>9
    const bias=Math.sin(id)*.11
    penthouse(b.width*bias,b.depth*bias,b.width*.31,b.depth*.23,large?.78:.33,0x898887)
    if(large){
      penthouse(b.width*bias,b.depth*bias,b.width*.313,b.depth*.237,.833,0xbbb7ae)
      for(let j=-1;j<2;j++)penthouse(j*.74,-b.depth*.23,.456,.781,.498,0x596368)
    }
    if(large)for(let i=-1;i<2;i++)penthouse(i*.97,b.depth*.224,.77,.83,.38,0x676962)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('plane',new T.Int16BufferAttribute(planes,3,true))
  g.setAttribute('spec',new T.Float32BufferAttribute(spec,4))
  g.setAttribute('paint',new T.Float32BufferAttribute(paint,3))
  g.setAttribute('token',new T.Float32BufferAttribute(token,1))
  g.setIndex(indices)
  g.computeBoundingSphere()
  return new T.Mesh(g,material)
}

export function cityMeshes(root:T.Group,light:CityLight,excluded:(b:BuildingInfo)=>boolean){
  const height=Math.ceil(buildingCount/512)
  const gone=new Float32Array(height*512)
  const removed=new T.DataTexture(gone,512,height,T.RedFormat,T.FloatType)
  removed.needsUpdate=true
  const uniforms={...light.uniforms,...aerialUniforms(),removed:{value:removed},weatherField:{value:weatherTexture()}}
  const shader=(approx:boolean)=>new T.ShaderMaterial({uniforms,defines:approx?{APPROX:1}:{},side:approx?T.FrontSide:T.DoubleSide,
    vertexShader:vertex,fragmentShader:fragment})
  const detailed=shader(false),simple=shader(true),cube=new T.BoxGeometry()
  // Compile the impact and interior shaders during idle time. Retain the
  // programs across resets and temporary camera cutaways.
  const fractureProgram={defines:{FRACTURE:1},side:T.DoubleSide,vertexShader:vertex,fragmentShader:fragment} as const
  for(const program of [fractureProgram,interiorProgram(false),interiorProgram(true)]){
    const warmup=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial(program))
    warmup.visible=false
    root.add(warmup)
  }
  const tiles=new Map<number,Tile>(),skip=new Uint8Array(buildingCount)
  let count=0
  for(let i=0;i<buildingCount;i++){
    const b=buildingInfo(i)
    if(excluded(b)||b.height<.43||b.width<.21||b.depth<.2){skip[i]=1;continue}
    count++
    const a=Math.floor(b.x/tileSize),c=Math.floor(b.z/tileSize)
    const high=b.height>6.25,number=128*a+c+(high?16384:0)
    let tile=tiles.get(number)
    if(!tile){
      tile={x:(a+.5)*tileSize,z:(c+.5)*tileSize,high,ids:[],last:0}
      tiles.set(number,tile)
    }
    if(b.height>24||b.name)tile.landmark=true
    tile.ids.push(i)
  }
  let frame=0
  const m=new T.Matrix4(),frustum=new T.Frustum(),bounds=new T.Sphere(new T.Vector3(),147)
  const clockTime={value:0}
  function stream(camera:T.Camera,time:number){
    clockTime.value=time
    frame++
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const x=camera.position.x,z=camera.position.z
    // Draw inexpensive instances first. Spread contour triangulation over
    // successive frames instead of rebuilding every visible block on a turn.
    const deadline=performance.now()+(frame===1?8:2.2)
    const queue:Tile[]=[]
    for(const t of tiles.values()){
      const d2=(t.x-x)**2+(t.z-z)**2
      bounds.center.set(t.x,42,t.z)
      const visible=d2<(t.landmark?3400:t.high?1750:850)**2&&frustum.intersectsSphere(bounds)
      const reach=t.landmark?1380:t.high?488:236
      const detail=d2<(reach+(t.near?72:0))**2
      if(t.near)t.near.visible=visible&&detail
      if(t.far)t.far.visible=visible&&(!detail||!t.near)
      if(visible){
        t.last=frame
        if(detail&&!t.near)queue.push(t)
        if(!t.far&&(!t.near||!detail)){
          t.far=farMesh(t,simple,cube)
          root.add(t.far)
        }
      }else if(t.near&&frame-t.last>300&&d2>(reach+140)**2){
        root.remove(t.near);t.near.geometry.dispose();t.near=undefined
      }
    }
    queue.sort((a,b)=>Number(b.landmark??false)-Number(a.landmark??false)||(a.x-x)**2+(a.z-z)**2-((b.x-x)**2+(b.z-z)**2))
    for(const tile of queue){
      tile.near=nearMesh(tile,detailed)
      root.add(tile.near)
      if(tile.far)tile.far.visible=false
      if(performance.now()>=deadline)break
    }
  }
  // Promote only the struck facade from the streamed tile. Both pieces
  // share the original geometry, textures, glass and window coordinates.
  function expose(f:Frame){
    const {b,nx,ny,nz,base}=f
    gone[b.id]=-1;removed.needsUpdate=true
    const broken=new T.DataTexture(f.cells,nx,nz*ny,T.RedFormat)
    const impact=new T.Vector4(0,0,0,0)
    const make=(lo:number,hi:number)=>new T.ShaderMaterial({
      ...fractureProgram,
      uniforms:{...uniforms,clockTime,impact:{value:impact},broken:{value:broken},basePoint:{value:new T.Vector3(b.x,base,b.z)},
        basis:{value:new T.Vector2(f.c,f.s)},grid:{value:new T.Vector3(nx,ny,nz)},
        cellSize:{value:new T.Vector3(f.dx,f.dy,f.dz)},limits:{value:new T.Vector2(lo,hi)},crushLine:{value:-5000}}
    })
    const bottom=make(-5000,5000),cap=make(-5000,5000)
    const lower=nearMesh({x:b.x,z:b.z,ids:[b.id],high:true,last:0},bottom)
    const panels=surfaceOf(f,lower.geometry)
    const {geometry,bend}=deformable(f,lower.geometry)
    lower.geometry.dispose()
    lower.geometry=geometry
    const upper=new T.Mesh(geometry,cap)
    upper.matrixAutoUpdate=false;upper.visible=false
    const plan=floorPlan(f)
    const rooms=interiorMesh(f,plan,bottom.uniforms),fallingRooms=interiorMesh(f,plan,cap.uniforms)
    lower.add(rooms);upper.add(fallingRooms)
    root.add(lower,upper)
    function move(split:number,plane:number,matrix:T.Matrix4){
      upper.visible=true
      upper.matrix.copy(matrix);upper.matrixWorldNeedsUpdate=true
      cap.uniforms.limits.value.x=base+split*f.dy
      cap.uniforms.crushLine.value=plane
      bottom.uniforms.limits.value.y=plane
      lower.visible=plane>base
    }
    function sync(hit?:T.Vector3,r=0){
      if(hit)impact.set(hit.x,hit.y,hit.z,r)
      broken.needsUpdate=true
      upper.visible=false
      lower.visible=f.top>0
      bottom.uniforms.limits.value.y=f.top===ny?5000:base+f.top*f.dy
    }
    function dispose(){
      root.remove(lower,upper)
      plan.dispose();rooms.material.dispose();fallingRooms.material.dispose()
      lower.geometry.dispose();broken.dispose();bottom.dispose();cap.dispose()
    }
    sync()
    return {sync,move,dispose,panels,bend,plan}
  }
  function reset(){
    gone.fill(0);removed.needsUpdate=true
  }
  return {stream,count,skip,reset,expose}
}
