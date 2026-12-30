import * as T from 'three'
import {section} from './buildingContacts'
import type {Building} from './sfBuildings'

const {clamp}=T.MathUtils
// Cell coordinates follow the building axes. The same array backs the
// facade's cutout texture, collision tests and each floor's support area.
export function frameAxes(b:Building,base:number,stories:number){
  const yaw=b.name==='Transamerica Pyramid'?.1933:b.yaw
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const w=b.name==='Transamerica Pyramid'?15:b.name==='Salesforce Tower'?15.78:b.width
  const d=b.name==='Transamerica Pyramid'?15:b.name==='Salesforce Tower'?15.78:b.depth
  const nx=clamp(Math.ceil(w/.74),4,24),nz=clamp(Math.ceil(d/.74),4,24),ny=clamp(stories,1,80)
  return {b,base,yaw,c,s,w,d,nx,ny,nz,dx:w/nx,dz:d/nz,dy:b.height/ny,n:nx*nz}
}
export type FrameAxes=ReturnType<typeof frameAxes>

export function frameFor(b:Building,base:number,stories:number){
  const axes=frameAxes(b,base,stories)
  const {c,s,w,d,nx,ny,nz,dx,dy,dz,n}=axes
  // 0 outside footprint, 1 intact, 2 fractured
  const cells=new Uint8Array(n*ny),area=new Uint16Array(ny)
  const center=new T.Vector3()
  function position(index:number,p:T.Vector3){
    const u=((index%nx)+.5)*dx-w/2,v=(Math.floor(index/nx)%nz+.5)*dz-d/2
    return p.set(b.x+c*u+s*v,base+(Math.floor(index/n)+.5)*dy,b.z+c*v-s*u)
  }
  const taper=['Transamerica Pyramid','Salesforce Tower','555 California Street','181 Fremont'].includes(b.name??'')
  for(let k=0;k<ny;k++){
    if(!taper&&k){cells.copyWithin(k*n,0,n);area[k]=area[0];continue}
    for(let i=k*n;i<(k+1)*n;i++){
      const p=position(i,center)
      if(!section(b,p.x,p.z,p.y-base,Math.hypot(dx,dz)*.47))continue
      cells[i]=1;area[k]++
    }
  }
  const remaining=area.slice()
  let top=ny
  function indexAt(p:T.Vector3){
    const x=p.x-b.x,z=p.z-b.z
    const i=clamp(Math.floor((c*x-s*z+w*.5)/dx),0,nx-1)
    const j=clamp(Math.floor((s*x+c*z+d*.5)/dz),0,nz-1)
    return i+j*nx+n*clamp(Math.floor((p.y-base)/dy),0,top-1)
  }
  function solid(p:T.Vector3){return top>0&&p.y>=base&&p.y<=base+dy*top+.00001&&cells[indexAt(p)]!==2}

  // A direct collision needs physical contact before any wider damage can
  // spread. The shockwave uses its full radius for both tests.
  function cut(p:T.Vector3,touch:number,r:number,travel?:T.Vector3){
    const x=p.x-b.x,z=p.z-b.z
    const u=c*x-s*z+w*.5,v=s*x+c*z+d*.5,y=p.y-base
    // Limit penetration along the direction of travel. This lets the
    // pressure front spread sideways without blowing out the far wall
    // before the pilot has crossed the intervening floors.
    const ax=travel?c*travel.x-s*travel.z:0
    const az=travel?s*travel.x+c*travel.z:0,ayDir=travel?.y??0
    const reach=.34+.5*(Math.abs(ax)*dx+Math.abs(az)*dz+Math.abs(ayDir)*dy)
    const out:number[]=[]
    let near=Infinity
    const first=Math.max(0,Math.floor((y-r)/dy)),last=Math.min(top-1,Math.floor((y+r)/dy))
    for(let k=first;k<=last;k++){
      const ay=Math.max(0,Math.abs(y-(k+.5)*dy)-dy*.5)**2
      for(let j=Math.max(0,Math.floor((v-r)/dz));j<nz&&j*dz<=v+r;j++){
        const az=ay+Math.max(0,Math.abs(v-(j+.5)*dz)-dz*.5)**2
        for(let i=Math.max(0,Math.floor((u-r)/dx));i<nx&&i*dx<=u+r;i++){
          const id=i+j*nx+k*n
          if(cells[id]!==1)continue
          const dist=az+Math.max(0,Math.abs(u-(i+.5)*dx)-dx*.5)**2
          near=Math.min(near,dist)
          if(travel&&((i+.5)*dx-u)*ax+((j+.5)*dz-v)*az+((k+.5)*dy-y)*ayDir>reach)continue
          const toughness=.83+((id*1949+37)%101)*.0033
          if(dist<=touch*touch||dist<=r*r*toughness)out.push(id)
        }
      }
    }
    if(near>touch*touch)return []
    for(const id of out){cells[id]=2;remaining[Math.floor(id/n)]--}
    return out
  }

  // Assess consecutive floors as a pair. A broad intact floor transfers
  // some load sideways, but one-sided losses leave a large bending moment.
  function failure(){
    let split=-1,worst=0
    for(let k=0;k<top;k++){
      if(!area[k]||remaining[k]===area[k])continue
      let bearing=0,mx=0,mz=0
      for(let i=k*n;i<(k+1)*n;i++){
        if(cells[i]!==1)continue
        const weight=k&&cells[i-n]===2?.34:1
        bearing+=weight
        mx+=weight*((i%nx+.5)/nx-.5)
        mz+=weight*((Math.floor(i/nx)%nz+.5)/nz-.5)
      }
      const strength=(bearing-.58*Math.hypot(mx,mz))/area[k]
      const load=.24+.33*(top-k)/top
      const overload=load-strength
      if(overload>worst){worst=overload;split=k}
    }
    return split
  }
  function trim(level:number){
    for(let i=level*n;i<top*n;i++)if(cells[i])cells[i]=2
    remaining.fill(0,level)
    top=level
  }
  return {...axes,cells,remaining,area,position,cut,solid,failure,trim,get top(){return top}}
}
export type Frame=ReturnType<typeof frameFor>

// Integrate the detached section analytically so it has the same trajectory
// at 30 and 120 Hz. Crushing consumes both the falling mass and lower floors.
export function drop(frame:Frame,split:number,hit:T.Vector3,direction:T.Vector3){
  const {base,b,dy,top,area,remaining}=frame
  const horizontal=new T.Vector3(direction.x,0,direction.z).normalize()
  const lever=new T.Vector3(hit.x-b.x,0,hit.z-b.z)
  const bias=Math.min(1,lever.length()/Math.max(.4,Math.min(frame.w,frame.d)*.5))
  const axis=horizontal.multiplyScalar(.76).addScaledVector(lever.normalize(),.52*bias)
  if(axis.lengthSq()<.01)axis.set(.4,0,.8)
  axis.normalize()
  let weight=0,resistance=0
  for(let k=split;k<top;k++)weight+=area[k]
  let stop=split
  while(stop>0&&resistance<weight*1.6){
    stop--;resistance+=remaining[stop]
  }
  if(stop<2||stop<top*.18)stop=0
  const pivot=new T.Vector3(b.x,base+split*dy,b.z)
  const around=new T.Vector3(axis.z,0,-axis.x)
  const origin=new T.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z)
  const matrix=new T.Matrix4(),offset=new T.Vector3()
  const span=(top-stop)*dy,lower=(split-stop)*dy,upper=(top-split)*dy
  const gap=Math.min(upper*.6,dy*1.2),tilt=(.12+.23*bias)*Math.min(1,upper/5)
  function at(time:number){
    const t=Math.max(0,time-.1)
    const fall=Math.min(span,t*(.53+2.18*t))
    const crush=Math.max(0,(fall-gap)/(span-gap))
    const plane=pivot.y-lower*crush
    const angle=tilt*(1-Math.exp(-.93*t*t))
    offset.copy(pivot).addScaledVector(axis,Math.min(upper*.26,fall*.18)*Math.exp(-crush*1.7))
    offset.y-=fall
    matrix.makeRotationAxis(around,angle).setPosition(offset).multiply(origin)
    return {plane,matrix,done:fall>=span,fall,crush}
  }
  const duration=.1+(Math.sqrt(.53**2+4*2.18*span)-.53)/(2*2.18)
  return {split,stop,at,duration}
}
