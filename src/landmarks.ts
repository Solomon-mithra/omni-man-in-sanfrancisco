import {ground} from './sfMap'
import type {BuildingInfo} from './sfBuildings'
import type {BridgePart} from './sfBridges'

export const geo=(lon:number,lat:number):[number,number]=>[(lon+122.447)*88000/3.8,(37.77-lat)*111000/3.8]
const coit=geo(-122.40582,37.80239)
const ferry=[1240.16,-745.53] as [number,number],civic=geo(-122.41927,37.77926),rock=geo(-122.423,37.82666)
export function replaced(b:BuildingInfo){
  return b.name==='Ferry Building'||b.name==='San Francisco City Hall'||
    Math.hypot(b.x-coit[0],b.z-coit[1])<4.2||Math.hypot(b.x-rock[0],b.z-rock[1])<18
}
export function architecture(build:(parts:BridgePart[],label?:string)=>void){
  // Layers share the destruction code with the rest of the skyline.
  function landmark(at:[number,number],name:string,draw:(add:(y:number,w:number,h:number,d:number,color:number,style?:number,x?:number,z?:number,yaw?:number,roll?:number)=>void)=>void){
    const [x,z]=at,level=ground(x,z)
    const parts:BridgePart[]=[]
    draw((y,w,h,d,color,style=0,dx=0,dz=0,yaw=.194,roll=0)=>parts.push([x+dx,level+y,z+dz,w,h,d,color,style,yaw,0,roll]))
    build(parts,name)
  }
  landmark(coit,'Coit Tower',add=>{
    for(const a of [0,.7854]){
      add(7.6,3.33,15.5,3.33,0xffedc8,0,0,0,a)
      add(16,4.14,2.72,4.14,0xffeacb,2,0,0,a)
      add(17.43,4.34,.42,4.34,0xf6e2c1,0,0,0,a)
    }
  })
  landmark(ferry,'Ferry Building',add=>{
    const yaw=.642,c=Math.cos(yaw),s=Math.sin(yaw)
    const stone=0xd8c3a5,ivory=0xf4e3ca,slate=0x52696b,brass=0xad935a
    const box=(u:number,y:number,v:number,w:number,h:number,d:number,color:number,style=0,angle=0)=>
      add(y,w,h,d,color,style,c*u+s*v,c*v-s*u,yaw+angle)
    box(0,2.41,0,10.2,4.71,69,stone,2)
    for(const [y,w,h,color] of [[.55,10.6,.55,0x9b998f],[2.46,10.61,.21,ivory],[4.72,10.71,.23,ivory],[4.94,10.95,.19,slate],[5.09,10.66,.16,slate],[5.24,9.4,.14,slate],[5.38,7.57,.16,slate],[5.52,4.64,.18,slate],[5.68,2.28,.21,0xa6b9bd]]){
      box(0,y,0,w,h,69,color)
    }
    for(let i=-15;i<=15;i++){
      const v=i*2.214
      for(const k of [-1,1]){
        box(k*5.11,2.56,v,.38,4.32,.225,ivory)
        box(k*5.14,3.97,v,.417,.222,.476,ivory)
        if(i===15)continue
        box(k*5.123,1.47,v+1.108,.063,1.668,1.806,0x28363d)
        for(let j=-5;j<=5;j++){
          const theta=j*.268
          box(k*5.15,3.297+.856*Math.cos(theta),v+1.107+.868*Math.sin(theta),.263,.231,.219,ivory)
        }
      }
    }
    box(0,7.78,0,3.83,9.99,3.83,stone,2)
    for(const u of [-1,1])for(const v of [-1,1]){
      box(u*1.88,8.78,v*1.88,.375,8.67,.375,ivory)
      box(u*1.938,13.67,v*1.938,.37,2.32,.37,stone)
      box(u*1.938,14.92,v*1.938,.45,.211,.45,ivory)
      box(u*1.938,15.29,v*1.938,.176,.699,.176,brass)
    }
    box(0,11.88,0,4.137,1.03,4.137,ivory)
    box(0,13.64,0,4.2,2.8,4.2,stone,9)
    for(const y of [5.91,8.74,11.47,12.16,15.07,15.41])box(0,y,0,4.47,.211,4.47,ivory)
    box(0,15.24,0,4.31,.24,4.31,slate)
    for(let i=0;i<22;i++){
      const d=4.14*(1-i/22)**1.26
      box(0,15.626+i*.139,0,d,.16,d,slate)
    }
    box(0,19.014,0,.107,1.253,.107,brass)
  })
  landmark(civic,'City Hall',add=>{
    add(4,27,9.24,38,0xffe9c6,2)
    add(9,28,1,39,0x9b9782)
    for(let i=0;i<11;i++)for(const a of [0,.785]){
      const d=13.1*Math.cos(i*.143)
      add(10.3+i*1.165,d,1.26,d,i<4?0xfff5d2:0x496776,i<4?2:0,0,0,a)
    }
    add(23,1.541,2.55,1.541,0xffbc54)
  })
  landmark(rock,'Alcatraz',add=>{
    add(2,36,7.2,14,0xe3cfaf,2,0,0,.44)
    add(6,36.16,.83,14.16,0x827862,0,0,0,.44)
    add(5,2.2,12.2,2.2,0xfff0d4,0,8,10)
    add(11.44,2.67,1.58,2.67,0x314158,0,8,10)
  })
}
