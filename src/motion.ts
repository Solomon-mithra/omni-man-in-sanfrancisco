import type {Hero} from './hero'
import {makeCape} from './cape'
import { MathUtils } from 'three'

const {lerp,clamp,smoothstep}=MathUtils
const {sin,exp}=Math
export const controls=()=>({fly:false,boost:false,brake:false,turn:0,lift:0,punch:false})
export type Input=ReturnType<typeof controls>

export function demo(t:number):Input{
  const f=t%13.5
  return {fly:f>2.15&&f<10.75,boost:f>5.8&&f<9.1,brake:f>=10.75&&f<11.6,
    lift:f>3.1&&f<4.45?.69:f>8.4&&f<9.55?-.62:0,
    turn:f>4.2&&f<5.4?.85:f>7.4&&f<8.45?-.68:0,punch:f>6.55&&f<9.1}
}
export function rig(h:Hero,cape=makeCape(h)){
  let time=0,speed=0,bank=0,drive=0,lift=0,launch=2,brake=2,punch=0,going=false,phase=0
  const damp=(a:number,b:number,k:number,dt:number)=>lerp(a,b,1-exp(-k*dt))
  function move(dt:number,input:Input) {
    time+=dt
    const go=(input.fly||input.boost||input.punch)&&!input.brake
    if(go&&!going){launch=0;brake=2}
    if(!go&&going){brake=0;launch=2}
    going=go
    launch+=dt;brake+=dt
    const brace=sin(Math.PI*clamp(launch/.275,0,1))
    const stop=Math.pow(sin(Math.PI*clamp(brake/.64,0,1)),2)
    const target=go?(input.boost?1:.51):0
    speed=damp(speed,launch>.12?target:0,input.brake?11:5.6,dt)
    drive=damp(drive,go?smoothstep(launch,.09,.31):0,go?14:8,dt)
    lift=damp(lift,input.lift,5.6,dt)
    bank=damp(bank,input.turn,6.8,dt)
    punch=damp(punch,input.punch&&go?1:0,11,dt)
    const idle=sin(time*1.76), float=1-drive
    phase+=dt*(3.45+speed*6.3)
    const dive=(1.37+.18*speed)*drive-.55*lift*drive
    h.root.position.set(0,0,0)
    h.root.position.y=.041*idle*float+.015*sin(time*3.4)*drive-.055*brace+.031*stop
    h.root.rotation.set(dive-.28*stop+.066*brace,bank*drive*.83,-bank*float*.34,'XYZ')
    h.chest.rotation.set(-.058+.08*brace-.10*drive-.08*stop,-.055-.173*punch,.012*idle)
    h.chest.scale.set(1+.009*idle,1+.007*idle,1+.016*idle)
    h.neck.rotation.x=-drive*.86+.06*stop
    h.neck.position.set(0,.606+.044*drive,.014+.023*drive)
    h.head.rotation.set(.108*float-.405*drive+.016*idle-.28*lift*float,.27*float+.39*bank+.029*sin(time*.94),.012*float)
    for(const {upper,bend,hand,s,open} of h.arms){
      open(0);upper.scale.setScalar(1)
      const near=s<0
      const reach=near?punch:0
      const trail=.19+speed*.1+s*.06
      const up=lerp(near?.332:.138,trail,drive)-.48*stop+.33*brace
      const elbow=lerp(near?-.68:-.45,-.36+speed*.21,drive)-.62*brace-.28*stop
      // Open the elbows at rest, then draw them in as the body accelerates.
      const spread=lerp(.246,.27,drive)+.018*idle+.59*stop+bank*s*.17
      upper.rotation.set(lerp(up,-2.99,reach),-.16*s*(1-reach),s*(spread-.175*reach),'ZXY')
      // Keep the relaxed wrists near the hips. Unwind the inward angle on takeoff.
      bend(lerp(elbow,-.14,reach),.158*float)
      hand.rotation.set(-.033-.018*drive,-s*(.21+.09*drive),-s*.042)
    }
    for(const {hip,shin,ankle,s} of h.legs) {
      const near=s<0
      hip.rotation.set(lerp(near?-.07:-.31,near?-.028:-.138,drive)-.38*stop-.24*brace+idle*.026,-s*.047,s*(.043+.026*drive+.16*stop))
      shin.rotation.x=lerp(near?.325:.947,near?.115:.296,drive)+.35*brace+.3*stop+idle*.042
      ankle.rotation.x=lerp(near?.87:.56,1.19,drive)-.57*stop
    }
    cape(phase/3.45,dt,drive,bank,stop)
    return {time,drive,speed,bank,lift,stop,punch}
  }
  move.reset=()=>{
    time=speed=bank=drive=lift=punch=phase=0
    launch=brake=2;going=false
  }
  return move
}
