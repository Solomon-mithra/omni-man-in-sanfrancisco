import * as T from 'three'
import {section} from './buildingContacts'
import type {Frame} from './fracture'

// Inside the building the impulse is mostly forward. At the breach the
// pieces fan out, lose speed to the air and resume ordinary ballistic motion.
export type Wake={f:Frame,dir:T.Vector3,spread:T.Vector3,releaseSpeed:number,blocked:number}

export function entrain(f:Frame,p:T.Vector3,hit:T.Vector3,dir:T.Vector3,speed:number,
  velocity:T.Vector3,rand:()=>number,light=false):Wake{
  const spread=p.clone().sub(hit)
  spread.addScaledVector(dir,-spread.dot(dir))
  if(spread.lengthSq()<.001)spread.set(rand()-.5,rand()-.5,rand()-.5)
  spread.normalize().multiplyScalar(1.4+rand()*2.55)
  spread.y+=.48+rand()*1.28
  const forward=speed*(.74+.23*rand())
  velocity.copy(dir).multiplyScalar(forward).addScaledVector(spread,.105)
  velocity.y+=.51+rand()*.61
  return {f,dir:dir.clone(),spread,releaseSpeed:Math.min(forward,(light?6.1:3.9)+rand()*4.7),blocked:0}
}

const next=new T.Vector3()
export function advance(wake:Wake,p:T.Vector3,velocity:T.Vector3,dt:number){
  const {f,dir,spread,releaseSpeed}=wake
  // A boosted crossing can cover several cells per tick. A piece must not
  // skip over the next intact wall if the player changes direction or stops.
  const steps=Math.max(1,Math.ceil(velocity.length()*dt/.2)),t=dt/steps
  for(let i=0;i<steps;i++){
    next.copy(p).addScaledVector(velocity,t)
    const h=next.y-f.base
    if(h<0||h>f.top*f.dy||!section(f.b,next.x,next.z,h)){
      velocity.addScaledVector(dir,releaseSpeed-velocity.dot(dir)).add(spread)
      p.addScaledVector(velocity,(steps-i)*t)
      return false
    }
    if(f.solid(next)){
      // Slide past a torn edge if there is still an open path straight ahead.
      const along=velocity.dot(dir)
      next.copy(p).addScaledVector(dir,along*t)
      if(f.solid(next)){
        // Leading fragments can reach a wall just before the next impact.
        // Hold them against it briefly, then rebound if it stays intact.
        wake.blocked+=t*(steps-i)
        if(wake.blocked<.046)return true
        velocity.multiplyScalar(-.1)
        return false
      }
      velocity.copy(dir).multiplyScalar(along)
    }
    wake.blocked=0;p.copy(next)
  }
  return true
}
