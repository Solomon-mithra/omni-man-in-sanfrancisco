import * as T from 'three'
import {turnaround} from './turnaround'
import {makeHero} from './hero'
import {makeCape} from './cape'
import {locations} from './navigator'
import {cityFlight} from './flightCity'
import {gameAudio} from './gameAudio'
import {rig,demo,controls} from './motion'
import './style.css'
import './start.css'

const $=<E extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<E>(selector)!
const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'})
const scene=new T.Scene()
const camera=new T.PerspectiveCamera(33,1,.03,720)
const hero=makeHero(),cape=makeCape(hero),move=rig(hero,cape)
scene.add(hero.root)
const sound=gameAudio()
const flight=cityFlight(scene,hero,move,camera,sound)
const sheet=turnaround(renderer,scene,hero,cape)
const canvas=renderer.domElement
document.body.append(canvas)
renderer.setClearColor(0xdfe8ef)
const url=new URLSearchParams(location.search)
const nav=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-view]'))
const help=$<HTMLDialogElement>('#controls')
let yaw=0,tilt=0,zoom=1,view='city',drag=false,hide=url.has('clean'),elapsed=0
const menu=$<HTMLDialogElement>('#gameMenu')
const start=$<HTMLButtonElement>('#startGame')
let opening=false
for(const event of ['keydown','pointerdown','pointerup','click']){
  addEventListener(event,()=>{if(view==='city')sound.unlock()},true)
}
function syncAudio(){
  sound.setPaused(document.hidden||menu.open||flight.map.open||opening||view!=='city')
}
document.addEventListener('visibilitychange',syncAudio)
const keys=new Set<string>()
// Keep text at native resolution. Limit only the WebGL drawing buffer,
// then adapt to sustained frame time with a longer recovery interval.
let quality=1,frameTime=0,samples=0,goodWindows=0
function setResolution(){
  const cap=view==='city'?Math.min(1.20,Math.sqrt(1150000/(innerWidth*innerHeight))):1.75
  renderer.setPixelRatio(Math.min(devicePixelRatio,cap)*(view==='city'?quality:1))
}
function tuneFrameTime(ms:number){
  if(ms>120||ms<=0||view!=='city'||flight.map.open)return
  frameTime+=ms;samples++
  if(frameTime<950)return
  const mean=frameTime/samples
  frameTime=samples=0
  goodWindows=mean<17.7?goodWindows+1:0
  const next=mean>21?Math.max(.7,quality-.1):goodWindows>=5?Math.min(1,quality+.05):quality
  if(Math.abs(next-quality)<.001)return
  quality=next;goodWindows=0
  setResolution()
}
function resize(){
  frameTime=samples=goodWindows=0
  setResolution()
  renderer.setSize(innerWidth,innerHeight)
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
  if(menu.open||flight.map.open)renderer.render(scene,camera)
}

function sync(){
  document.body.classList.toggle('sheet',view==='sides')
  document.body.classList.toggle('model',view==='body')
  document.body.classList.toggle('clean',hide)
  document.body.classList.toggle('city',view==='city')
  for(const b of nav)b.setAttribute('aria-pressed',String(b.dataset.view===(view==='sides'?'body':view)))
}
function resetOrbit(){
  zoom=1
  yaw=view==='hand'?-.74:view==='face'?-.205:-.76
  tilt=view==='hand'?-.385:-.125
}
function showTitle(){
  keys.clear();hide=false
  if(flight.map.open)flight.map.toggle()
  opening=true
  document.body.classList.add('opening')
  flight.titleScreen(matchMedia('(prefers-reduced-motion: reduce)').matches)
  sync()
}
function beginGame(){
  if(!opening)return
  opening=false;keys.clear()
  document.body.classList.remove('opening')
  syncAudio()
  flight.begin()
  start.blur()
}
function pauseGame(){
  if(opening||view!=='city'||flight.map.open||help.open)return
  keys.clear();touch.clear();drag=false
  menu.showModal()
}
function select(next:string){
  view=next;flight.activate(view==='city');elapsed=0;keys.clear()
  resetOrbit();sync();resize();sheet.setup(view==='sides')
}
function openView(next:string){
  url.delete('view');url.delete('demo')
  if(next!=='city')url.set('view',next)
  if(location.protocol!=='file:')history.replaceState(null,'',location.pathname+(url.size?'?'+url:''))
  select(next)
  if(next==='city')showTitle()
}
nav.forEach(b=>b.onclick=()=>openView(b.dataset.view!))
$('#turntable').onclick=()=>openView('sides')
$('#orbit').onclick=()=>openView('body')
document.querySelectorAll<HTMLButtonElement>('[data-ram]').forEach(b=>b.onclick=()=>flight.attack(b.dataset.ram as 'building'|'bridge'|'transit'))
$('#wave').onclick=()=>flight.shock()
$('#restart').onclick=()=>flight.restart()
document.querySelectorAll<HTMLButtonElement>('[data-hold]').forEach(b=>{
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(b.dataset.hold!)}
  b.onlostpointercapture=()=>keys.delete(b.dataset.hold!)
})
$('#help').onclick=()=>{keys.clear();help.showModal()}
start.onclick=beginGame
$('#pauseGame').onclick=pauseGame
$('#resume').onclick=()=>menu.close()
$('#toTitle').onclick=()=>{
  menu.close()
  url.delete('place');url.delete('view');url.delete('clean')
  if(location.protocol!=='file:')history.replaceState(null,'',location.pathname)
  showTitle()
}
addEventListener('keydown',e=>{
  if(menu.open||help.open||e.altKey||e.metaKey||e.ctrlKey)return
  const k=e.code
  if(opening){
    if(!e.repeat&&(k==='Enter'||k==='Space'||k==='NumpadEnter')){e.preventDefault();beginGame()}
    return
  }
  if(['Space','ArrowRight','ArrowLeft','ArrowDown','ArrowUp'].includes(k))e.preventDefault()
  if(e.repeat&&!['ArrowLeft','ArrowRight'].includes(k))return
  if(view==='sides'){
    if(k==='Escape')openView('body')
    if(/^Digit[0-6]$/.test(k))sheet.pick(Number(k.slice(5))-1)
    return
  }
  if(k==='KeyH'){hide=!hide;sync();return}
  if(view==='city'){
    if(k==='KeyM'){keys.clear();flight.map.toggle();return}
    if(/^Digit[0-9]$/.test(k)){keys.clear();flight.map.visit((Number(k.slice(5))+9)%10);return}
    if(flight.map.open)return
    if(k==='Escape'){e.preventDefault();pauseGame();return}
    if(k==='KeyS')flight.release()
    if(k==='KeyE')flight.shock()
    if(k==='KeyB')flight.attack('building')
    if(k==='KeyV')flight.attack('bridge')
    if(k==='KeyT')flight.attack('transit')
    if(k==='KeyR')flight.restart()
    keys.add(k);return
  }
  if(k==='Escape'){openView('city');return}
  if(k==='KeyP'){openView(view==='demo'?'body':'demo');return}
  if(k==='KeyR'){resetOrbit();return}
  if(['KeyW','KeyS','KeyC','KeyA','KeyD','KeyF'].includes(k)&&view!=='body')select('body')
  keys.add(k)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>keys.clear())
const touch=new Map<number,T.Vector2>()
let distance=0
canvas.onpointerdown=e=>{distance=touch.size?100:0;canvas.setPointerCapture(e.pointerId);drag=true;touch.set(e.pointerId,new T.Vector2(e.clientX,e.clientY))}
canvas.onpointerup=e=>{if(!opening&&!menu.open&&view==='city'&&distance<6&&touch.size===1)flight.click(e.clientX,e.clientY)}
canvas.onlostpointercapture=e=>{touch.delete(e.pointerId);drag=touch.size>0}
canvas.onpointermove=e=>{
  if(!drag||!touch.has(e.pointerId))return
  const prev=touch.get(e.pointerId)!,now=new T.Vector2(e.clientX,e.clientY)
  distance+=now.distanceTo(prev)
  if(touch.size===2){
    const other=Array.from(touch.values()).find(p=>p!==prev)!
    const ratio=prev.distanceTo(other)/Math.max(1,now.distanceTo(other))
    if(view==='city')flight.scroll(ratio)
    else zoom=T.MathUtils.clamp(zoom*ratio,.32,2.5)
  }else{
    if(view==='city'){flight.rotate(now.x-prev.x,now.y-prev.y);touch.set(e.pointerId,now);return}
    yaw-=(now.x-prev.x)*.008;tilt=T.MathUtils.clamp(tilt+(now.y-prev.y)*.007,-1.38,1.38)
  }
  touch.set(e.pointerId,now)
}
canvas.onwheel=e=>{if(view==='city'){flight.scroll(Math.exp(e.deltaY*.001));return}zoom=T.MathUtils.clamp(zoom*Math.exp(.001*e.deltaY),.32,2.5)}
canvas.ondblclick=resetOrbit
const key=(k:string)=>keys.has(k)
const look=new T.Vector3()
function study(dt:number){
  camera.clearViewOffset()
  const input=controls()
  input.fly=key('KeyW');input.brake=key('KeyS')
  input.boost=key('ShiftLeft')||key('ShiftRight')
  input.turn=+key('KeyD')-+key('KeyA')
  input.lift=+key('Space')-+key('KeyC')
  input.punch=key('KeyF')
  elapsed+=dt
  const state=move(dt,view==='demo'?demo(elapsed):input)
  const {drive,punch}=state
  let a=yaw-drive*.61,b=tilt+.105*drive
  const aspect=camera.aspect
  let r=(4.14+drive*.12+punch*.56)*Math.max(1,(.64+drive*.48)/aspect)
  look.set(0,-.063*(1-drive)+.017*(1-drive)*Math.sin(state.time*1.76),punch*.20)
  if(view==='face'){
    hero.head.localToWorld(look.set(0,.094,.018));r=.775*Math.max(1,.67/aspect);b=tilt+.195;a=yaw
  }
  if(view==='hand'){
    hero.arms[1].hand.localToWorld(look.set(0,-.038,.012));r=.637*Math.max(1,.58/aspect);b=tilt;a=yaw
  }
  if(!hide)r/=1-Math.min(.29,112/canvas.clientHeight)
  camera.position.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)).multiplyScalar(r*zoom).add(look)
  camera.lookAt(look)
}
let last=0
function frame(now:number){
  const interval=now-last
  const dt=Math.min(.06,interval/1000);last=now
  syncAudio()
  if(document.hidden||menu.open||flight.map.open){requestAnimationFrame(frame);return}
  tuneFrameTime(interval)
  if(view==='sides'){sheet.render();requestAnimationFrame(frame);return}
  if(view==='city'){
    flight.step(dt,keys)
  }else study(dt)
  renderer.render(scene,camera)
  requestAnimationFrame(frame)
}
// Developer inspection links stay separate from the playable city.
const requested=url.has('demo')?'demo':url.get('view')??''
select(['body','face','hand','sides','demo'].includes(requested)?requested:'city')
if(view==='city'){
  const place=locations.findIndex(l=>l.name.toLowerCase().replaceAll(' ','-')===url.get('place'))
  if(place>=0)flight.map.visit(place)
  else if(!hide&&requested!=='city')showTitle()
}
if(url.has('angle'))yaw=Number(url.get('angle'))
start.disabled=false
document.body.classList.remove('loading')
addEventListener('resize',resize)
requestAnimationFrame(frame)
// Prepare the inactive debris, panel and speed-line materials during idle
// time, before the first impact needs them on the critical rendering path.
if('requestIdleCallback' in window){
  requestIdleCallback(()=>{if(!document.hidden)void renderer.compileAsync(scene,camera)},{timeout:2400})
}
