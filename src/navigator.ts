import {paintMap,ground} from './sfMap'
import type {Vector3} from 'three'

// East of the second suspension tower, looking west toward downtown.
export const bayBridge={name:'Bay Bridge',x:1595,z:-755,y:32,yaw:-1.872,pitch:-.076}
export const locations=[
  {name:'Golden Gate',x:-820,z:-1107,y:49,yaw:.523,pitch:-.088},
  {name:'Downtown',x:776,z:-759,y:64,yaw:1.705,pitch:-.142},
  bayBridge,
  {name:'Waterfront',x:1329,z:-696,y:18,yaw:-.935,pitch:-.069},
  {name:'Alcatraz',x:614,z:-1554,y:36,yaw:-.51,pitch:-.217},
  {name:'Twin Peaks',x:-173,z:319,y:132,yaw:.931,pitch:-.168},
  {name:'Golden Gate Park',x:-1166,z:.5,y:47,yaw:1.602,pitch:-.227},
  {name:'Mission',x:730,z:151,y:51,yaw:.136,pitch:-.22},
  {name:'Pier 39',x:900,z:-1240,y:18,yaw:-2.41,pitch:-.147},
  {name:'Oracle Park',x:1424,z:-196,y:32,yaw:-1.031,pitch:-.238},
]
export function navigator(jump:(x:number,z:number,y:number,yaw:number,pitch:number)=>void){
  const modal=document.querySelector<HTMLDialogElement>('#atlas')!
  const map=document.querySelector<HTMLCanvasElement>('#chart')!
  const atlas=map.getContext('2d')!
  const radar=document.querySelector<HTMLCanvasElement>('#radar')!.getContext('2d')!
  map.width=map.height=1512
  paintMap(atlas)
  const north=(n:number)=>map.width*(.5+n/4320)
  atlas.strokeStyle='#fff0cf';atlas.lineWidth=4
  for(const [x,z,a,b] of [[-699,-1092,-763,-1814],[1315,-487,1901,-1176]]){
    atlas.beginPath();atlas.moveTo(north(x),north(z));atlas.lineTo(north(a),north(b));atlas.stroke()
  }
  const place=document.getElementById('place')!
  const pin=document.getElementById('position')!
  function visit(i:number){
    const l=locations[i]
    if(!l)return
    jump(l.x,l.z,l.y,l.yaw,l.pitch);modal.close()
  }
  const hotspots=document.getElementById('pins')!,destinations=document.getElementById('sites')!
  locations.forEach((l,i)=>{
    const marker=document.createElement('button'),entry=document.createElement('button')
    marker.textContent=String((i+1)%10)
    marker.title=l.name
    marker.style.left=(50+l.x/43.2+(i===2?1.9:i===3?-1.5:0))+'%'
    marker.style.top=(50+l.z/43.2)+'%'
    const k=document.createElement('kbd');k.textContent=String((i+1)%10)
    entry.append(k,l.name)
    entry.onclick=marker.onclick=()=>visit(i)
    hotspots.append(marker);destinations.append(entry)
  })
  map.onclick=e=>{
    const rect=map.getBoundingClientRect()
    const x=((e.clientX-rect.x)/rect.width-.5)*4320,z=((e.clientY-rect.y)/rect.height-.5)*4320
    const a=Math.max(-2070,Math.min(2070,x)),b=Math.max(-2070,Math.min(2070,z))
    jump(a,b,ground(a,b)+98,Math.atan2(1020-a,b+676),-.37);modal.close()
  }
  function toggle(){
    if(modal.open)modal.close()
    else modal.showModal()
  }
  document.getElementById('openMap')!.onclick=toggle
  let prev=0,lastX=Infinity,lastZ=Infinity,lastYaw=Infinity
  function update(p:Vector3,yaw:number,dt:number){
    prev-=dt
    if(prev>0)return
    prev=.075
    if(p.x===lastX&&p.z===lastZ&&yaw===lastYaw)return
    lastX=p.x;lastZ=p.z;lastYaw=yaw
    const x=north(p.x),z=north(p.z)
    const w=radar.canvas.width
    radar.fillStyle='#1b4461';radar.fillRect(0,0,w,w)
    radar.drawImage(map,x-139,z-139,278,278,0,0,w,w)
    radar.save();radar.translate(w/2,w/2);radar.rotate(yaw)
    radar.beginPath();radar.moveTo(0,-22);radar.lineTo(15,17);radar.lineTo(0,10);radar.lineTo(-15,17)
    radar.closePath();radar.lineWidth=6;radar.strokeStyle='#112037';radar.stroke()
    radar.fillStyle='#ffc349';radar.fill();radar.restore()
    pin.style.left=50+p.x/43.2+'%';pin.style.top=50+p.z/43.2+'%'
    let closest='San Francisco',dist=405
    for(const l of locations){
      const d=Math.hypot(l.x-p.x,l.z-p.z)
      if(d<dist){closest=l.name;dist=d}
    }
    if(Math.abs(p.x+727)<85&&p.z< -1092&&p.z> -1814)closest='Golden Gate'
    if(place.textContent!==closest)place.textContent=closest
  }
  return {update,visit,toggle,get open(){return modal.open}}
}
