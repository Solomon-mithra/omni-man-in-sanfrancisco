import * as T from 'three'
import {Batch,randomSequence,uploadPrefix,v} from './cityArt'
import type {CityLight} from './cityLight'
import type {Frame} from './fracture'
import {ground} from './sfMap'
import {section} from './buildingContacts'

type Piece={p:T.Vector3,vel:T.Vector3,dim:T.Vector3,tint:number,kind:number,yaw:number,spin:number,turn:number,bounces:number,age:number}
type Plume={p:T.Vector3,vel:T.Vector3,age:number,life:number,size:number,seed:number}

// Only loose concrete, beams and rebar use this shared effects budget.
// Each building owns its structural floors and rooms independently.
export function breachEdges(f:Frame,batch:Batch,ceiling:number){
  const p=v()
  const {nx,n,top,cells,dx,dy,dz,yaw,base,c,s}=f
  const row=Math.min(top,Math.ceil((ceiling-base)/dy))
  const dirs=[-1,1,-nx,nx]
  let rand=randomSequence(9127+f.b.id)
  function part(u:number,h:number,z:number,w:number,height:number,depth:number,tint:number,rx=0,rz=0,ry=0){
    batch.put(p.x+c*u+s*z,h,p.z+c*z-s*u,w,height,depth,tint,-4,yaw+ry,rx,rz)
  }
  for(let k=0;k<row;k++){
    const cap=k===row-1&&ceiling<base+f.b.height-.01
    if(!cap&&f.remaining[k]===f.area[k])continue
    const bottom=base+k*dy,line=cap?ceiling:bottom+dy
    for(let i=k*n;i<(k+1)*n;i++){
      if(cells[i]!==1)continue
      const sides=dirs.filter(off=>{
        if(off===-1&&i%nx===0||off===1&&i%nx===nx-1||off===-nx&&i%n<nx||off===nx&&i%n>=n-nx)return false
        return cells[i+off]===2
      })
      if(!cap&&!sides.length)continue
      if(batch.count+124>batch.mesh.instanceMatrix.count)return false
      rand=randomSequence((i+1)*997+f.b.id)
      f.position(i,p)
      if(!section(f.b,p.x,p.z,p.y-base))continue
      if(cap&&rand()<.63){
        const len=.18+rand()*.42
        part(0,line+len*.38,0,.026,len,.028,0x48372d,rand()-.5,rand()-.5)
        part(.12,line+.08,0,dx*.86,.16+rand()*.22,dz*.64,0x786e62,.33*rand(),.4-rand()*.69,rand())
      }
      for(const off of sides){
        const across=Math.abs(off)===nx,sign=Math.sign(off)
        const depth=across?dz:dx,width=across?dx:dz
        const partOnFace=(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,rx=0,rz=0)=>{
          const u=across?x:z*sign,v=across?z*sign:x
          part(u,y,v,across?w:d,h,across?d:w,tint,across?rx*sign:-rz,across?rz:-rx*sign)
        }
        const sill=depth*.44
        // Expose the thickness of the slab between its ceiling and carpet.
        partOnFace(0,line-.011*dy,sill,width*1.01,.113*dy,.131,0x675f56)
        partOnFace(0,line-.113,sill,width*1.04,.106,.125,0x534e49)
        if(rand()<.51)partOnFace(-width*.4,(bottom+line)*.5,sill,.098,line-bottom,.105,0x706a5f)
        if(rand()<.6){
          // Connected, kinked flanges on the torn end of a steel lintel.
          let x=-width*.48,h=line-.16
          const length=width*(.66+.33*rand())/4,load=.5+rand()
          for(let segment=0;segment<4;segment++){
            const angle=-load*(segment/4)**2+.06*rand()
            const ex=length*Math.cos(angle),ey=length*Math.sin(angle)
            partOnFace(x+ex*.5,h+ey*.5,sill+.06,length+.022,.058,.082,0x54443c,0,angle)
            partOnFace(x+ex*.5,h+ey*.5+.029,sill+.06,length+.022,.015,.14,0x857366,0,angle)
            x+=ex;h+=ey
          }
        }
        for(let j=0;j<3;j++){
          const x=width*((j+.5)/3-.5),reach=.04+rand()*.22
          partOnFace(x,line-.049,sill+reach*.41,width*(.33+rand()*.11),.12+rand()*.099,reach+.14,
            rand()<.5?0x937f6d:0x575354,rand()-.5,rand()-.5)
          if(rand()<.45){
            const curve=.36+rand()*.98,length=.087+rand()*.091
            let z=sill,h=line-.026
            for(let m=0;m<4;m++){
              const theta=m*curve/3-.12
              const ez=length*Math.cos(theta),ey=-length*Math.sin(theta)
              partOnFace(x,h+.5*ey,z+.5*ez,.015,.018,length+.014,0x654938,theta)
              z+=ez;h+=ey
            }
          }
        }
      }
    }
  }
  return true
}

// Displace duplicate positions identically so the flat-shaded faces of a
// thrown chunk still meet, even when the object tumbles past the camera.
function fragmentShape(slab=false){
  const geometry=slab?new T.BoxGeometry().toNonIndexed():new T.DodecahedronGeometry(.59)
  const p=geometry.getAttribute('position')
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const noise=Math.sin(x*18.43+y*43.9+z*25.77)
    const r=slab?1:1+.36*noise
    p.setXYZ(i,x*r+.14*z+.089*noise,y*r,z*r-.11*x)
  }
  geometry.computeVertexNormals()
  return geometry
}

type Landing=(p:T.Vector3,previousBottom:number,half:number,speed:number)=>{height:number,roof:number}
export function destructionFx(root:T.Group,light:CityLight,landing:Landing){
  const rand=randomSequence(35173)
  const capacity=1650
  const shards=new Batch(root,light,capacity,false,new T.TetrahedronGeometry(.78))
  const stone=new Batch(root,light,capacity,false,fragmentShape())
  const slabs=new Batch(root,light,capacity,false,fragmentShape(true))
  const heaps=new Batch(root,light,7200,false,fragmentShape())
  const active:Piece[]=[],clouds:Plume[]=[]
  const maxClouds=230
  const plumeGeo=new T.PlaneGeometry(2,2)
  const factors=new T.InstancedBufferAttribute(new Float32Array(maxClouds*2),2)
  plumeGeo.setAttribute('factors',factors)
  const haze=new T.InstancedMesh(plumeGeo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec2 factors;
      varying vec2 phase,st;
      void main(){
        phase=factors;st=position.xy;
        vec4 center=viewMatrix*instanceMatrix[3];
        center.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      varying vec2 phase,st;
      float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
      float noise(vec2 p){
        vec2 i=floor(p),a=fract(p);
        a=a*a*(3.-2.*a);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),a.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+1.),a.x),a.y);
      }
      void main(){
        float age=phase.x;
        vec2 p=st*3.+vec2(phase.y,-age*1.5);
        float n=.58*noise(p)+.28*noise(2.6*p)+.14*noise(6.4*p);
        float d=length(st)+.62*(.52-n);
        float alpha=(1.-smoothstep(.11,1.,d))*(1.-smoothstep(.13,1.,age));
        vec3 tint=mix(vec3(.27,.26,.26),vec3(.93,.9,.84),clamp(n+.28*st.y+.19*age,.02,1.));
        gl_FragColor=vec4(tint,.69*alpha);
      }`
  }),maxClouds)
  haze.count=0;haze.frustumCulled=false;root.add(haze)
  const concrete=[0xaaa396,0x6f6e6b,0xbcb7af,0x554f4a,0x7e7d7d]
  const glass=[0x98cadf,0xd3f5ff,0x547389,0x375164,0xf2fdff]
  const pick=(colors:number[])=>colors[Math.floor(rand()*colors.length)]
  function plume(p:T.Vector3,dir:T.Vector3,size:number){
    if(clouds.length>=maxClouds)clouds.shift()
    const vel=dir.clone().multiplyScalar(.8+rand()*1.7)
    vel.y=Math.max(-.48,Math.min(1.4,vel.y))+.46+rand()*.61
    clouds.push({p:p.clone(),vel,age:0,life:1.76+rand()*1.74,size,seed:rand()*100})
  }
  let head=0,changed=false
  const parents=new Int32Array(7200).fill(-1)
  function clearRoof(id:number){
    for(let i=0;i<heaps.count;i++)if(parents[i]===id){
      parents[i]=-1;heaps.remove(i);changed=true
    }
  }
  function deposit(p:T.Vector3,w:number,h:number,d:number,tint:number,parent=-1){
    parents[head]=parent
    const used=heaps.count
    heaps.count=head
    heaps.put(p.x,p.y,p.z,w,h,d,tint,-4,rand()*6,.55*rand(),.51*rand()-.24)
    head=heaps.count%7200
    heaps.count=Math.max(used,heaps.count)
    changed=true
  }
  function burst(p:T.Vector3,dir:T.Vector3,power:number,count:number,tint:number,glazed:boolean,scale=1){
    for(let j=0;j<count;j++){
      if(active.length>=capacity)active.shift()
      const kind=rand()<(glazed?.51:.19)?0:rand()<.57?1:2
      const s=(.12+rand()*.37)*(kind===0?.73:1)*scale
      const dim=kind===0?v(s,.041,s*1.47):kind===1?v(s*1.34,s,s*.89):
        rand()>.32?v(s*2.63,s*.39,s*1.23):v(s*.36,s*.32,s*3.35)
      const color=kind===0?pick(glass):kind===2&&dim.z>dim.x?0x3b3b3d:rand()<.32?tint:pick(concrete)
      const vel=v(rand()-.5,rand()-.31,rand()-.5).addScaledVector(dir,j%5?rand()*.93:-.72)
      vel.multiplyScalar(Math.min(10,power*(kind===0?.77:.49))*(.35+.59*rand()))
      const start=p.clone().addScaledVector(vel,.048)
      active.push({p:start,vel,dim,tint:color,kind,spin:rand()*6,yaw:rand()*6,turn:(rand()-.5)*13,bounces:0,age:0})
    }
  }
  function impact(f:Frame,cut:number[],p:T.Vector3,dir:T.Vector3,power:number,tint:number,glazed:boolean,wall:boolean,flying:boolean){
    const groups=Math.min(wall?7:4,Math.ceil(Math.sqrt(cut.length)))
    const spot=v()
    // The moving walls and furniture supply the large pieces during a pass.
    // Keep the secondary spray small enough to see past it in chase view.
    const scale=flying?.36:1
    if(wall)burst(p,dir,power,5,tint,glazed,scale)
    for(let i=0;i<groups;i++){
      f.position(cut[Math.floor(rand()*cut.length)],spot)
      burst(spot,dir,power,wall?2:3,tint,wall&&glazed,scale)
      if(i%3===0)plume(spot,dir,(wall?.62:.39)+rand()*.59)
    }
    if(wall)plume(p,dir.clone().negate(),.61+rand()*.54)
  }
  function crush(f:Frame,row:number,height:number,tint:number,end:boolean){
    const {b,w,d,c,s,dx,dz,n,nx,area,cells}=f
    const count=Math.min(end?36:12,Math.ceil(Math.sqrt(area[row]))+3)
    const p=v(),dir=v()
    for(let i=0;i<count;i++){
      const theta=i*2.4+row,a=Math.cos(theta),l=Math.sin(theta)
      const edge=Math.max(Math.abs(a),Math.abs(l))
      // Find the actual perimeter of this floor, even partway up a spire.
      let u=0,z=0
      for(let t=.98;t>0;t-=.08){
        u=a*w*.5*t/edge;z=l*d*.5*t/edge
        if(cells[row*n+Math.floor((u+w*.5)/dx)+nx*Math.floor((z+d*.5)/dz)])break
      }
      dir.set(c*a+s*l,rand()*.37-.16,c*l-s*a)
      p.set(b.x+c*u+s*z,height,b.z+c*z-s*u)
      burst(p,dir,9+rand()*3,end?6:3,tint,false)
      plume(p,dir,(end?2.3:1.24)+rand()*1.93)
    }
    if(!end)return
    for(let j=0;j<n;j++){
      if(!f.cells[row*n+j])continue
      f.position(j,p)
      const floor=row===0?ground(p.x,p.z):height
      if(floor<.01)continue
      const dist=Math.hypot((p.x-b.x)/w,(p.z-b.z)/d)
      const size=(.36+rand()*.79)*(1.2-dist)*Math.min(2.4,Math.sqrt(f.ny)*.48)
      p.y=floor+.19*size
      deposit(p,dx*(1.18+rand()),size,dz*(1.18+rand()),rand()<.33?tint:pick(concrete),row===0?-1:b.id)
    }
  }
  const matrix=new T.Matrix4()
  function tick(dt:number){
    shards.count=stone.count=slabs.count=haze.count=0
    for(let i=active.length-1;i>=0;i--){
      const piece=active[i],{vel,p,dim,kind,tint}=piece
      piece.age+=dt
      vel.y-=4.36*dt
      if(!kind)vel.multiplyScalar(Math.exp(-.6*dt))
      p.addScaledVector(vel,dt)
      piece.spin+=piece.turn*dt
      const half=dim.y*.45
      const hit=vel.y<0?landing(p,p.y-half-vel.y*dt,half,kind&&dim.lengthSq()>.23?-vel.y:0):null
      if(hit&&p.y<=hit.height+half){
        const floor=hit.height
        p.y=floor+half
        if(floor<.01||!kind||++piece.bounces>1||vel.y> -1.8){
          if(kind&&floor>.01)deposit(p,dim.x,dim.y,dim.z,tint,hit.roof)
          active.splice(i,1);continue
        }
        if(vel.y< -5&&rand()<.14)plume(p,vel.clone().normalize(),rand()+.57)
        vel.multiplyScalar(.56);vel.y*=-.34;piece.turn*=.34
      }
      const opacity=kind?1:Math.min(1,3.9-piece.age)
      if(opacity<=0||piece.age>12){active.splice(i,1);continue}
      const batch=kind===0?shards:kind===1?stone:slabs
      batch.put(p.x,p.y,p.z,dim.x*opacity,dim.y*opacity,dim.z*opacity,tint,kind===0?5:-4,piece.yaw,piece.spin,.41*piece.spin)
    }
    for(let i=clouds.length-1;i>=0;i--){
      const puff=clouds[i],age=(puff.age+=dt)/puff.life
      if(age>=1){clouds.splice(i,1);continue}
      puff.p.addScaledVector(puff.vel,dt)
      puff.vel.multiplyScalar(Math.exp(-1.14*dt));puff.vel.y+=dt*.52
      const r=puff.size*(.23+1.36*Math.sqrt(age))
      matrix.makeScale(r,r*.86,1).setPosition(puff.p)
      factors.setXY(haze.count,age,puff.seed)
      haze.setMatrixAt(haze.count++,matrix)
    }
    uploadPrefix(factors,haze.count);uploadPrefix(haze.instanceMatrix,haze.count)
    shards.finish();stone.finish();slabs.finish()
    if(changed){heaps.finish();changed=false}
  }
  function reset(){
    active.length=clouds.length=heaps.count=head=0
    changed=true;tick(0)
  }
  return {impact,crush,tick,reset,clearRoof,burst,plume,deposit}
}
