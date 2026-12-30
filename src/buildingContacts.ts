import type {Ray,Vector3} from 'three'
import {building,type Building} from './sfBuildings'

// Crossing parity handles concave lots and interior courtyards. A horizontal
// sphere section can touch the walls even if its center is outside the lot.
export function covers(rings:number[][],x:number,z:number,radius=0){
  let inside=false
  for(const ring of rings)for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
    const a=ring[j],b=ring[j+1],dx=ring[i]-a,dz=ring[i+1]-b
    if((b>z)!==(ring[i+1]>z)&&x<a+(z-b)*dx/dz)inside=!inside
    if(radius>0){
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/Math.max(1e-10,dx*dx+dz*dz)))
      if((x-a-t*dx)**2+(z-b-t*dz)**2<=radius*radius)return true
    }
  }
  return inside
}
// Shared by contact tests and the floor plates inside the tapered towers.
export function sectionScale(b:Building,y:number){
  const t=Math.max(0,Math.min(1,y/b.height))
  if(b.name==='Salesforce Tower')return 1-1.88/7.89*t**2.67
  if(b.name==='Transamerica Pyramid')return y<50.7?1-.722*(y+.32)/51.02:2.1/7.5*(1-.991*(y-50.67)/(b.height-50.67))
  if(b.name==='555 California Street'&&t>=.886)return .947-Math.min(2,Math.floor((t-.886)/.038))*.082
  if(b.name==='181 Fremont')return t<.915?1-.176*t/.915:.821*(1-.419*(t-.914)/.037)
  return 1
}
export function section(b:Building,x:number,z:number,y:number,r=0){
  const dx=x-b.x,dz=z-b.z,size=sectionScale(b,y)
  if(b.name==='Salesforce Tower')return dx*dx+dz*dz<=(7.89*size+r)**2
  if(b.name==='Transamerica Pyramid'){
    const u=Math.abs(.981*dx-.192*dz),w=Math.abs(.192*dx+.981*dz)
    return Math.max(u,w)<=7.5*size+r||(y+r>=26.6&&y-r<=44.4&&Math.max(Math.abs(u-4.405),w)<=1.63+r)
  }
  if(b.name==='181 Fremont'&&y/b.height>.951)return Math.max(Math.abs(dx-2.13),Math.abs(dz+1.425))<=.1+r
  return size===1?covers(b.rings,x,z,r):covers(b.rings,b.x+dx/size,b.z+dz/size,r/size)
}

export function contacts(i:number,point:Vector3,r:number,y:number,h:number){
  const dy=Math.max(0,Math.abs(y-point.y)-h)
  return dy<=r&&section(building(i),point.x,point.z,Math.max(0,point.y-y+h),Math.sqrt(r*r-dy*dy))
}
export function surfaceHit(id:number,ray:Ray,bottom:number,top:number,solid?:(point:Vector3)=>boolean){
  const {origin:p,direction:d}=ray,b=building(id),{rings}=b
  if(solid||['Transamerica Pyramid','Salesforce Tower','555 California Street','181 Fremont'].includes(b.name??'')){
    // Intersect the broad phase first. Refine the first occupied section,
    // passing through previously punched windows and open courtyards.
    let start=0,end=Infinity
    const reach=Math.hypot(b.width,b.depth)*.5+.3
    for(const [a,v,lo,hi] of [[p.x,d.x,b.x-reach,b.x+reach],[p.z,d.z,b.z-reach,b.z+reach],[p.y,d.y,bottom,top]]){
      if(Math.abs(v)<1e-9){if(a<lo||a>hi)return Infinity;continue}
      const t1=(lo-a)/v,t2=(hi-a)/v
      start=Math.max(start,Math.min(t1,t2));end=Math.min(end,Math.max(t1,t2))
    }
    const q=p.clone()
    function inside(t:number){
      ray.at(t,q)
      return section(b,q.x,q.z,q.y-bottom)&&(!solid||solid(q))
    }
    if(start>end)return Infinity
    if(inside(start))return start
    for(let t=start;t<end;t+=.09){
      let lo=t,hi=Math.min(t+.09,end)
      if(!inside(hi))continue
      for(let k=0;k<9;k++){
        const mid=(lo+hi)/2
        if(inside(mid))hi=mid
        else lo=mid
      }
      return hi
    }
    return Infinity
  }
  let best=Infinity
  if(d.y<0){
    const t=(top-p.y)/d.y
    if(t>=0&&covers(rings,p.x+t*d.x,p.z+t*d.z))best=t
  }
  for(const ring of rings)for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
    const a=ring[j],b=ring[j+1],dx=ring[i]-a,dz=ring[i+1]-b
    const det=d.x*dz-d.z*dx
    if(Math.abs(det)<1e-8)continue
    const t=((a-p.x)*dz-(b-p.z)*dx)/det
    if(t<0||t>=best||p.y+t*d.y<bottom||p.y+t*d.y>top)continue
    const u=((a-p.x)*d.z-(b-p.z)*d.x)/det
    if(u>=0&&u<=1)best=t
  }
  return best
}
