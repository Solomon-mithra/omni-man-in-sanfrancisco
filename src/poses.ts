import * as T from 'three'
import type {Hero} from './hero'

// Fist relative to its shoulder in metres, then finger extension and wrist roll.
type Arm=[out:number,up:number,forward:number,open?:number,roll?:number]
type Legs=[frontHip:number,knee:number,toe:number,backHip:number,kneeBack:number,toeBack:number,width:number]
type Spine=[pitch:number,twist:number,roll:number,look:number]
type Contact=[side:number,dx:number,dy:number,dz?:number]
const down:Arm=[.112,-.626,.075,0,-.48],loose:Arm=[.112,-.626,.163,0,-.21],back:Arm=[.18,-.47,-.31]
const guard:Arm=[-.096,-.033,.438],ready:Arm=[.077,-.252,.17],punch:Arm=[-.03,-.035,.688]
const lift:Arm=[.079,.613,.265],spread:Arm=[.647,.167,-.135,1,.24],clap:Arm=[-.265,.134,.608,1]
const rest:Legs=[-.053,.235,.89,-.515,1.137,.42,.043],split:Legs=[.23,.27,-.48,-.91,.94,-.055,.22]
const tuck:Legs=[.11,.63,.41,-1.39,1.49,.31,.162],bent:Legs=[-.53,1.82,-.18,-1.56,1.76,-.21,.29]
const air:Legs=[.082,.19,1.14,-.12,.42,1.12,.075]
function key(body:Spine,r:Arm,l:Arm,legs:Legs,cape:number,contact?:Contact){
  return {body,r,l,legs,cape,contact}
}
const torso:Spine=[-.054,-.002,0,.139]
const poses={
  idle:key(torso,down,loose,rest,0),
  guard:key([.04,-.28,0,.065],ready,guard,rest,.08),
  cock:key([.105,-.65,-.08,.01],[.22,.018,-.208],guard,split,.33),
  jab:key([.198,-.32,.067,-.025],ready,punch,split,.24,[1,-.093,.57]),
  cross:key([.285,.42,.095,-.04],punch,ready,split,.32,[-1,-.091,.53]),
  hook:key([.15,.77,.16,-.04],[-.28,.004,.572],back,tuck,.42,[-1,-.08,.49]),
  open:key([.065,-.49,-.08,.07],[.57,.21,-.22,1,-.31],guard,split,.19),
  slice:key([.31,.57,.12,-.135],[-.244,-.054,.53,1,-.94],back,split,.51,[-1,-.137,.38]),
  curl:key([.25,-.41,-.055,-.08],[.073,-.4,.093],[-.125,-.132,.396],bent,.55),
  low:key([.53,.22,0,-.27],[-.04,-.12,.658],ready,bent,.43,[-1,-.092,.04]),
  arc:key([-.207,-.72,-.103,.291],[.3,.32,-.17],guard,tuck,.31),
  fall:key([.204,-.32,.086,.18],[.17,.472,.39],[.07,-.51,.314],tuck,.51),
  impact:key([.457,.455,.08,-.057],[-.065,-.128,.634],[.15,-.08,-.31],tuck,.522,[-1,-.169,.447,.015]),
  smash:key([.563,.341,.088,-.016],[-.038,-.228,.61],back,tuck,.464,[-1,-.132,.457,.013]),
  slam:key([1.013,.357,.23,-.351],[.024,-.281,.593],[.224,.153,-.19],[.174,1.487,-1.36,-1.412,1.85,-.39,.25],1.08,[-1,-.58,.092,.063]),
  kneel:key([.59,.227,.055,-.16],[.071,-.498,.409],[.154,-.197,-.34],[.072,1.45,-1.32,-1.412,1.791,-.36,.238],.75),
  spread:key([-.13,0,0,.16],spread,spread,split,.19),
  clap:key([.313,0,0,-.2],clap,clap,split,.49),
  release:key([.259,-.03,0,-.171],[.018,-.32,.54,.67],[.05,-.32,.54,.67],split,.46),
  rise:key([-.066,.54,.14,-.16],lift,ready,[.166,.22,.74,-.72,.97,.53,.13],.035,[-1,-.109,.731]),
  high:key([-.117,.61,.15,-.245],[.1,.593,.26],ready,tuck,.014),
  apex:key([.038,.09,-.135,.237],[.475,.068,.39],[.324,-.287,-.224],tuck,.115),
  rush:key([1.46,-.1,0,-.297],[.29,-.587,-.12],[.21,-.626,-.11],air,.052),
  dash:key([1.33,.16,-.05,-.27],[.081,.657,.019],[.28,-.572,-.09],air,.08,[-1,-.115,.236]),
  reach:key([.246,.25,.018,-.081],[.008,-.054,.667,.58],back,split,.5,[-1,-.015,.613]),
  grab:key([-.031,-.613,.074,.122],[.32,.248,-.124,.673,1.96],[.189,-.307,.155],rest,.118),
  carry:key([1.433,.22,-.04,-.287],[.163,-.621,-.134],[-.012,.666,.051,.47],air,.074,[1,.461,.396,.01]),
  raise:key([-.079,.42,.129,-.26],[.026,.644,.14,.45],ready,tuck,.18,[-1,0,-.74]),
  drag:key([.634,.23,.06,-.185],[.005,-.481,.404,.39],back,split,.82,[-1,-.821,.171,.134]),
  fling:key([.485,.666,.18,-.254],[-.021,.032,.665,1],back,split,.41),
  crash:key([2.902,0,0,-.27],[.083,.65,.14],[.043,.655,.121],air,.085),
  dive:key([2.32,0,0,-.274],[-.217,.602,.218],[-.215,.603,.222],air,.09),
  armsUp:key([-.041,0,0,-.24],[.18,.623,.097,1],[.18,.623,.097,1],rest,.104),
  hurl:key([.618,0,0,-.26],[-.041,-.122,.641,1],[-.042,-.121,.642,1],split,.82),
  butt:key([1.096,0,0,-.025],[.303,-.485,-.294],[.309,-.49,-.284],tuck,.23),
  recoil:key([-.265,-.124,0,.21],[.315,-.443,-.244],back,tuck,.16),
  airjab:key([.125,-.23,.06,.073],ready,punch,tuck,.18,[1,-.097,.41]),
  airslice:key([.34,.44,.043,-.156],[-.185,-.197,.551,1,-.92],back,tuck,.254,[-1,-.11,.243]),
}
export type Pose=keyof typeof poses
const mix=T.MathUtils.lerp
const vec=(a:number,b:number,c:number)=>new T.Vector3(a,b,c)
const axis=new T.Matrix4()
const downAxis=vec(0,-1,0)
const rollAxis=vec(0,1,0)

// Two-bone inverse kinematics. The elbow pole points behind the rib cage,
// while the wrist counter-rotates to keep the thumb on the inside.
function solve(arm:Hero['arms'][0],end:T.Vector3,openness:number,roll:number){
  const {upper,lower,hand,s}=arm
  arm.open(openness)
  const length=end.length()
  // Targets describe the knuckles. Use the same joint spacing as the mesh.
  const a=lower.position.length(),b=hand.position.length()+.116*hand.scale.y
  const extension=T.MathUtils.clamp(length/(a+b-.001),1,1.115)
  upper.scale.setScalar(extension)
  const dist=T.MathUtils.clamp(length/extension,.135,a+b-.003)
  const along=(a*a+dist*dist-b*b)/(2*dist)
  const side=Math.sqrt(Math.max(0,a*a-along*along))
  const dir=end.normalize()
  const pole=vec(s*(.39+.84*Math.max(0,dir.y)), -.57+Math.max(0,-dir.y)*.41, -1.08)
  pole.addScaledVector(dir,-pole.dot(dir)).normalize()
  const toward=dir.clone().multiplyScalar(along).addScaledVector(pole,side).normalize()
  const x=dir.clone().cross(toward).normalize(),y=toward.clone().negate(),z=x.clone().cross(y)
  upper.quaternion.setFromRotationMatrix(axis.makeBasis(x,y,z))
  arm.bend(-Math.acos((dist*dist-a*a-b*b)/(2*a*b)))
  const total=upper.quaternion.clone().multiply(lower.quaternion)
  const forearm=downAxis.clone().applyQuaternion(total)
  const out=vec(1,0,0).applyQuaternion(total)
  const desired=vec(1,0,0).applyQuaternion(new T.Quaternion().setFromUnitVectors(downAxis,forearm))
  const twist=Math.atan2(out.clone().cross(desired).dot(forearm),out.dot(desired))
  hand.quaternion.setFromAxisAngle(rollAxis,-twist+s*roll)
}

export function poseHero(h:Hero,from:Pose,to:Pose,f:number,clock:number,yaw:number,enemy:T.Vector3){
  const a=poses[from],b=poses[to]
  const blend=(l:number[],r:number[],k:number)=>mix(l[k]??0,r[k]??0,f)
  const p=(k:number)=>blend(a.body,b.body,k)
  const leg=(k:number)=>blend(a.legs,b.legs,k)
  const idle=(from==='idle'?1-f:0)+(to==='idle'?f:0)
  const cycle=idle*Math.sin(clock*1.88)
  h.root.rotation.set(0,yaw,0)
  h.root.position.y+=.032*cycle
  // Pitch the whole skeleton in flight. Only the upper spine bends for a strike.
  const pitch=p(0),flying=T.MathUtils.smoothstep(pitch,.84,1.41)
  const tilt=pitch*flying
  h.root.rotation.x=tilt
  h.root.rotation.order='YXZ'
  h.chest.rotation.set(pitch-tilt-.068*flying,p(1),p(2)+.008*cycle,'YXZ')
  h.chest.scale.set(1+.008*cycle,1+.006*cycle,1+.011*cycle)
  h.neck.position.set(0,.606+.048*flying,.014+.024*flying)
  h.neck.rotation.x=-.851*flying-.186*Math.max(0,pitch-tilt)
  const turns=(from==='grab'?1-f:0)+(to==='grab'?f:0)
  const boulder=(from==='armsUp'?1-f:0)+(to==='armsUp'?f:0)
  const direction=Math.sign(Math.sin(yaw))||1
  const face=T.MathUtils.clamp(direction*Math.PI*.5-yaw-p(1),-.64,.64)+turns*.348-boulder*.379
  h.head.rotation.set(p(3)+.012*cycle+boulder*.525,face*(.665-.51*flying+.242*turns),-p(2)*.4)
  h.chest.updateWorldMatrix(true,false)
  for(const arm of h.arms){
    const {s,upper}=arm
    const l=s<0?a.r:a.l,r=s<0?b.r:b.l
    const ref=(j:number)=>mix(l[j]??0,r[j]??0,f)
    const end=vec(s*ref(0),ref(1)+cycle*.005,ref(2))
    function pin(contact:Contact|undefined,weight:number){
      if(!contact||s!==contact[0]||weight<=0)return
      const [,x,y,z=0]=contact
      const target=h.chest.worldToLocal(enemy.clone().add(vec(x*Math.sign(Math.sin(yaw)),y,z))).sub(upper.position)
      if(target.length()>.94)weight*=1-T.MathUtils.smoothstep(target.length(),.94,1.26)
      end.lerp(target,weight)
    }
    if(from===to)pin(a.contact,1)
    else {pin(a.contact,1-f);pin(b.contact,f)}
    solve(arm,end,ref(3),ref(4))
  }
  for(const {s,hip,shin,ankle} of h.legs){
    const k=s<0?0:3
    const lift=leg(k)+.019*cycle,fold=leg(k+1)
    const toe=leg(k+2)
    hip.rotation.set(lift,-s*.067,leg(6)*s)
    shin.rotation.x=fold
    ankle.rotation.x=toe
    if(h.root.position.y<1.165&&flying<.4){
      // Shorten a planted leg to keep both heel and toe on the deck.
      const reach=.07+.449*Math.cos(lift)+.421*Math.cos(lift+fold)
      const space=h.root.position.y-.111
      if(reach>space){
        const corrected=Math.acos(T.MathUtils.clamp((space-.07-.449*Math.cos(lift))/.421,-1,1))
        shin.rotation.x=corrected-lift
        ankle.rotation.x=-corrected
      }
    }
  }
  return {flying,drape:mix(a.cape,b.cape,f)}
}
