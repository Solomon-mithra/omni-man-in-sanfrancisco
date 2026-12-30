import * as T from 'three'
import {Batch,randomSequence,v} from './cityArt'
import type {CityLight} from './cityLight'
import type {Frame} from './fracture'
import type {FloorPlan} from './interiors'
import {advance,entrain,type Wake} from './flightDebris'

// The floor renderer and the physics bodies share these parts. X/Z are
// relative to the piece's pivot and heights are fractions of one story.
type Part=[x:number,z:number,width:number,depth:number,lo:number,hi:number,finish:number]
type Model={pivot:number,parts:Part[]}
export type Fitting={x:number,z:number,model:Model}
const desk:Model={pivot:.164,parts:[
  [0,0,.59,.24,.215,.237,5],[-.18,0,.16,.21,.04,.215,6],[.23,0,.036,.21,.04,.215,6],
  [-.18,.106,.147,.01,.055,.126,5],[-.18,.106,.147,.01,.135,.205,5]
]}
const monitor:Model={pivot:.31,parts:[
  [0,0,.1,.065,.237,.245,6],[0,0,.036,.023,.245,.265,6],
  [0,0,.203,.023,.265,.377,6],[0,.012,.187,.003,.273,.369,7]
]}
const chair:Model={pivot:.16,parts:[
  [0,0,.18,.033,.04,.058,6],[0,0,.033,.17,.04,.058,6],[0,0,.035,.035,.058,.134,6],
  [0,0,.154,.165,.134,.16,8],[0,.075,.154,.03,.16,.294,8]
]}
const table:Model={pivot:.093,parts:[[0,0,.46,.22,.04,.145,5]]}
const sofa:Model={pivot:.145,parts:[
  [0,0,.62,.23,.04,.16,8],[0,.084,.62,.069,.16,.3,8],
  [-.275,-.04,.07,.165,.16,.219,8],[.275,-.04,.07,.165,.16,.219,8]
]}
export function furnish(x:number,z:number,lounge:boolean):Fitting[]{
  return lounge?[{x,z:z-.16,model:table},{x,z:z+.2,model:sofa}]:
    [{x,z,model:desk},{x:x+.035,z:z-.056,model:monitor},{x:x+.035,z:z+.231,model:chair}]
}

type Body={
  model:Model,p:T.Vector3,velocity:T.Vector3,scale:number,dy:number,rotation:T.Quaternion,axis:T.Vector3,
  spin:number,age:number,bounced:boolean,wake?:Wake
}
type Landing=(p:T.Vector3,previousBottom:number,half:number,speed:number)=>{height:number,roof:number}
const tints=[0xd79959,0x414450,0x5298ae,0x3c7887]
const maxParts=Math.max(...[desk,monitor,chair,table,sofa].map(m=>m.parts.length))
const {clamp,lerp}=T.MathUtils

export function looseFurniture(root:T.Group,light:CityLight,landing:Landing){
  const limit=112,active:Body[]=[]
  const batch=new Batch(root,light,limit*maxParts)
  batch.mesh.name='Flying furniture'
  const up=v(0,1,0)
  let rand=randomSequence(48313)
  function eject(f:Frame,plan:FloorPlan,cuts:number[],hit:T.Vector3,dir:T.Vector3,speed:number,power:number){
    if(!plan.fittings.length)return
    const removed=new Set(cuts),levels=new Set(cuts.map(id=>Math.floor(id/f.n)))
    const taper=plan.attributes.taper
    for(const k of levels){
      if(k>=plan.instanceCount)continue
      for(const {x,z,model} of plan.fittings){
        const scale=lerp(taper.getX(k),taper.getY(k),model.pivot)
        const u=x*scale,w=z*scale
        const i=clamp(Math.floor(u/f.dx+f.nx*.5+.0001),0,f.nx-1)
        const j=clamp(Math.floor(w/f.dz+f.nz*.5+.0001),0,f.nz-1)
        if(!removed.has(i+j*f.nx+k*f.n))continue
        const p=v(f.b.x+f.c*u+f.s*w,f.base+(k+model.pivot)*f.dy,f.b.z+f.c*w-f.s*u)
        const small=model===chair||model===monitor
        const velocity=p.clone().sub(hit).normalize().addScaledVector(dir,.55)
        velocity.y+=.58
        velocity.multiplyScalar(power*(small?.53:.31))
        const wake=speed>2?entrain(f,p,hit,dir,speed,velocity,rand,small):undefined
        const axis=v(rand()-.5,rand()-.5,rand()-.5).normalize()
        const rotation=new T.Quaternion().setFromAxisAngle(up,f.yaw)
        if(active.length>=limit)active.shift()
        active.push({model,p,scale,dy:f.dy,rotation,axis,velocity,wake,
          spin:(small?8:4)*(.65+rand()),age:0,bounced:false})
      }
    }
  }

  const delta=new T.Quaternion(),offset=v(),angles=new T.Euler(),vertical=v()
  function update(dt:number){
    if(!active.length&&!batch.count)return
    batch.count=0
    for(let i=active.length-1;i>=0;i--){
      const item=active[i],{model,p,rotation,velocity,scale,dy}=item
      item.age+=dt
      if(item.age>10){active.splice(i,1);continue}
      const previous=p.y
      velocity.y-=4.36*dt
      if(item.wake){
        if(!advance(item.wake,p,velocity,dt))item.wake=undefined
      }else{
        velocity.multiplyScalar(Math.exp(-.48*dt))
        p.addScaledVector(velocity,dt)
      }
      rotation.premultiply(delta.setFromAxisAngle(item.axis,item.spin*dt)).normalize()
      if(velocity.y<0){
        // Project all the boxes onto world up so a tumbling desk hits
        // the ground on its lowest leg, even when it lands upside down.
        vertical.copy(up).applyQuaternion(delta.copy(rotation).invert())
        let half=0
        for(const [x,z,w,d,lo,hi] of model.parts){
          const bottom=(vertical.y>0?lo:hi)-model.pivot
          half=Math.max(half,scale*((Math.abs(vertical.x)*w+Math.abs(vertical.z)*d)*.5-x*vertical.x-z*vertical.z)-dy*bottom*vertical.y)
        }
        const ground=landing(p,previous-half,half,-velocity.y)
        if(p.y<=ground.height+half){
          if(ground.height<.01||item.bounced||velocity.y> -1.1){active.splice(i,1);continue}
          p.y=ground.height+half
          item.bounced=true;item.wake=undefined;item.spin*=.43
          velocity.multiplyScalar(.54);velocity.y*=-.63
        }
      }
      angles.setFromQuaternion(rotation,'YXZ')
      for(const [x,z,w,d,lo,hi,finish] of model.parts){
        offset.set(x*scale,((lo+hi)*.5-model.pivot)*dy,z*scale).applyQuaternion(rotation).add(p)
        batch.put(offset.x,offset.y,offset.z,w*scale,(hi-lo)*dy,d*scale,tints[finish-5],
          finish===7?-1:0,angles.y,angles.x,angles.z)
      }
    }
    batch.finish()
  }
  function reset(){
    active.length=0;batch.count=0;batch.finish();rand=randomSequence(48313)
  }
  return {eject,update,reset}
}
