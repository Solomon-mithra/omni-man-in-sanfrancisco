import {deckClearance} from './ground'
import * as T from 'three'
import type {Hero} from './hero'
import type {makeCape} from './cape'
import {poseHero} from './poses'
import {makeDrone} from './drone'
import {arena} from './arena'
import {impacts} from './impacts'
import {home,restShot} from './moves'
import type {Key,Action,Shot} from './moves'
const {lerp,smoothstep,clamp}=T.MathUtils
const still:Action={name:'Hover',events:[],keys:[home(0),home(1)]}
const easing=(u:number)=>u*u*(3-2*u)
function compose(k:Key):Shot{
  if(k.shot)return k.shot
  const low=Math.max(.001,Math.min(k.y,k.ty)-1.147),high=Math.max(2.24,Math.max(k.y,k.ty)+1.075)
  const x=(k.x+k.tx)/2,h=Math.max(2.974,high-low+.274)
  return [x*.89,(low+high)/2+.024,h,0,.064]
}
export function makeFight(scene:T.Scene,h:Hero,cape:ReturnType<typeof makeCape>){
  const clear=deckClearance(h.root,h.legs.map(l=>l.shin))
  const world=arena(scene)
  const bot=makeDrone(world.level)
  const fx=impacts(world.level)
  const aim=new T.Vector3(),cam=new T.Vector3(),facing=new T.Vector3()
  function present(action:Action|undefined,time:number,clock:number,dt:number,camera:T.PerspectiveCamera,orbit:number,pitch:number,zoom:number,
    width:number,height:number,top:number,bottom:number){
    const active=action??still
    const keys=active.keys,t=action?time:0
    let i=1
    while(i<keys.length-1&&keys[i].t<t)i++
    const a=keys[i-1],b=keys[i]
    const u=clamp((t-a.t)/(b.t-a.t),0,1),f=easing(u)
    const x=lerp(a.x,b.x,f),y=lerp(a.y,b.y,f),yaw=lerp(a.yaw,b.yaw,f)
    bot.pose(clock,lerp(a.tx,b.tx,f),lerp(a.ty,b.ty,f),lerp(a.spin,b.spin,f),lerp(a.bend,b.bend,f))
    h.root.position.set(x,y,0)
    const {flying,drape}=poseHero(h,a.pose,b.pose,f,clock,yaw,bot.root.position)
    if(y<1.223)clear()
    const lift=smoothstep(1.045-y,0,.49)*.37
    cape(clock*1.14,dt,flying*.66,clamp((yaw-1.22)*.73,-1,1),Math.min(1.16,drape+lift),true)
    world.update(h.root.position,bot.root.position)
    const d=active.ultimate?smoothstep(t,1.21,2.09)*(1-smoothstep(t,9.35,10.38)):
      (active.name==='No Escape'||active.name==='Pinball')?.373*smoothstep(t,0,.264)*(1-smoothstep(t,.74,1.17)):0
    world.drama.value=d
    const first=a.t===0?restShot:compose(a),last=i===keys.length-1?restShot:compose(b)
    const get=(n:number)=>lerp(first[n]??0,last[n]??0,f)
    const close=lerp(Number(!!a.shot),Number(!!b.shot),f)
    const az=get(3)+orbit,el=clamp(get(4)+pitch,-.45,1.265)
    const viewHeight=Math.max(.44*height,height-top-bottom),aspect=width/viewHeight
    const span=lerp(Math.abs(bot.root.position.x-x)+1.974,get(2)*1.342,close)
    const hMeters=Math.max(get(2),span/aspect)
    const r=zoom*hMeters*height/viewHeight/(2*Math.tan(camera.fov*Math.PI/360))
    aim.set(get(0),get(1),0)
    cam.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(r)
    camera.position.copy(aim).add(cam)
    camera.lookAt(aim)
    camera.setViewOffset(width,height,0,(bottom-top)/2,width,height)
    const {shake,flash}=fx.draw(active,t,camera)
    facing.set(Math.cos(t*105)*.038,Math.sin(t*81)*.043,0).applyQuaternion(camera.quaternion).multiplyScalar(shake)
    camera.position.add(facing)
    return {flash,drama:d}
  }
  return {level:world.level,present}
}
