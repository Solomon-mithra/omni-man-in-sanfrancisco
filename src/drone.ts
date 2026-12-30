import {deckClearance} from './ground'
import * as T from 'three'
import {group,oval,section,pen} from './ink'
import type {Parent,Tone,Point} from './ink'

// Articulated sparring dummy. All impact and recovery states share its joints.
export function makeDrone(scene:Parent){
  const root=group(scene,'Sparring unit')
  const spine=group(root,'Spine')
  section(root,'armor',[[-.14,.113,.073],[-.084,.17,.121],[.032,.159,.111],[.092,.132,.098]],.003,12)
  section(spine,'joint',[[0,.132,.107],[.285,.166,.124],[.4,.226,.119]],.0025,12)
  for(let i=0;i<3;i++){
    const y=.063+i*.064
    section(spine,'alloy',[[y,.139+i*.009,.109],[y+.034,.144+i*.009,.124],[y+.058,.14+i*.009,.1]],.0012,12)
  }
  section(spine,'armor',[[.235,.168,.13],[.38,.239,.154],[.448,.251,.148],[.519,.205,.101],[.55,.124,.092]],.003,14)
  section(spine,'brass',[[.31,.203,.151],[.416,.252,.17],[.467,.247,.155],[.517,.202,.119],[.537,.134,.103]],.003,14)
  const core=group(spine,'Core',0,.41,.163)
  const lens=(r:number,z:number,t:Tone)=>oval(core,t,[0,0,z],[r,r,.018],.0018)
  lens(.094,0,'joint');lens(.069,.012,'alloy');lens(.05,.028,'beacon')
  section(spine,'joint',[[.513,.083,.076],[.658,.074,.065]],.002,12)
  const head=group(spine,'Helm',0,.578,.016)
  section(head,'armor',[[-.012,.06,.078,.027],[.058,.093,.099,.013],[.128,.104,.111],[.181,.101,.098],[.216,.061,.067]],.003,12)
  section(head,'brass',[[.138,.105,.115],[.186,.103,.108],[.222,.069,.079],[.23,.046,.04]],.002,12)
  section(head,'joint',[[.073,.083,.074,.046],[.113,.105,.083,.051],[.14,.107,.079,.051]],.0016,12)
  pen(head,'beacon',[[-.081,.121,.105],[0,.108,.137],[.081,.121,.105]],.009)
  const arms:{s:number,upper:T.Group,lower:T.Group}[]=[],legs:{s:number,hip:T.Group,knee:T.Group,foot:T.Group}[]=[]
  const plate=(node:Parent,t:Tone,p:Point,r:Point)=>oval(node,t,p,r,.002)
  for(const s of [-1,1]){
    plate(head,'alloy',[s*.098,.102,-.008],[.026,.047,.044])
    plate(head,'beacon',[s*.121,.102,-.008],[.009,.022,.018])
    const upper=group(spine,'Shoulder',s*.255,.46)
    plate(upper,'joint',[0,-.119,0],[.065,.179,.069])
    section(upper,'alloy',[[-.12,.072,.077],[-.048,.11,.114],[.043,.105,.099],[.081,.056,.064]],.002,12)
    section(upper,'brass',[[-.064,.106,.113],[-.034,.115,.118],[.008,.112,.112]],.002,12)
    const lower=group(upper,'Elbow',0,-.288)
    plate(lower,'joint',[0,0,0],[.071,.066,.067])
    section(lower,'armor',[[-.268,.053,.051],[-.169,.075,.073],[-.055,.09,.095],[-.01,.058,.063]],.002,12)
    section(lower,'brass',[[-.238,.069,.071],[-.19,.078,.078],[-.183,.072,.074]],.002,12)
    section(lower,'alloy',[[-.36,.042,.064],[-.319,.065,.076],[-.251,.051,.054]],.002,10)
    for(let i=0;i<4;i++)plate(lower,'joint',[0,-.351,i*.034-.051],[.046,.028,.019])
    arms.push({s,upper,lower})
    const hip=group(root,'Hip',s*.097,-.087)
    section(hip,'armor',[[-.408,.055,.065],[-.263,.081,.099],[-.122,.099,.119],[0,.094,.088],[.055,.05,.059]],.0026,14)
    section(hip,'alloy',[[-.308,.082,.096],[-.175,.103,.124],[-.087,.107,.123]],.002,12)
    const knee=group(hip,'Knee',0,-.414)
    plate(knee,'joint',[0,0,0],[.072,.073,.073])
    plate(knee,'brass',[0,-.008,.058],[.065,.086,.036])
    section(knee,'armor',[[-.411,.051,.058],[-.282,.062,.079],[-.119,.087,.095],[-.045,.07,.076]],.002,12)
    section(knee,'alloy',[[-.239,.073,.086],[-.117,.093,.101],[-.09,.085,.096]],.002,12)
    section(knee,'beacon',[[-.35,.059,.071],[-.331,.061,.071]],0,12)
    const foot=group(knee,'Sole',0,-.4)
    section(foot,'joint',[[-.097,.067,.128,.056,0,3],[-.021,.067,.127,.056,0,3],[.043,.052,.071]],.002,14)
    section(foot,'brass',[[-.071,.072,.075,.125,0,3],[-.021,.072,.072,.127,0,3],[.009,.064,.062,.117]],.002,12)
    legs.push({s,hip,knee,foot})
  }
  const clear=deckClearance(root,[root])
  function pose(t:number,x:number,y:number,spin:number,fold:number,z=0){
    const f=Math.min(1,Math.abs(fold)),float=(1-f)*.027*Math.cos(t*2.48)
    const laid=T.MathUtils.smoothstep(Math.abs(Math.sin(spin)),.63,.98)*(1-T.MathUtils.smoothstep(y,.45,1.16))
    const flying=T.MathUtils.smoothstep(Math.abs(Math.sin(spin)),.64,.945)*T.MathUtils.smoothstep(y,1.25,2.092)
    root.position.set(x,y+float*(1-laid),z)
    root.rotation.set(0,-1.21-.22*f,spin,'ZYX')
    spine.rotation.set(.105+.46*fold,.085-.49*fold,0)
    head.rotation.set(-.09-.35*fold,-.29+.1*fold,0)
    for(const {s,upper,lower} of arms){
      upper.rotation.set(-.67+s*.22+f*(.59+s*.94),s*.18,s*(.28+.62*f+.08*Math.sin(t*2)),'ZXY')
      lower.rotation.x=-1.71+f*1.32+.09*Math.sin(t*2.6+s)
      upper.rotation.x=T.MathUtils.lerp(upper.rotation.x,.11,laid)
      upper.rotation.z=T.MathUtils.lerp(upper.rotation.z,s*.66,laid)
      lower.rotation.x=T.MathUtils.lerp(lower.rotation.x,-.32,laid)
      upper.rotation.x+=flying*.44
    }
    for(const {s,hip,knee,foot} of legs){
      hip.rotation.set(-.29+s*.27+float-f*(.32-s*.54),.06*s,s*(.13+.14*f))
      knee.rotation.x=.46-s*.24+.12*f+float
      hip.rotation.x=T.MathUtils.lerp(hip.rotation.x,.096-s*.062,laid)
      knee.rotation.x=T.MathUtils.lerp(knee.rotation.x,.106,laid)
      foot.rotation.x=T.MathUtils.lerp(.65+.19*f,.913,laid)
    }
    if(root.position.y<1.175){
      clear()
    }
  }
  return {root,pose,head}
}
