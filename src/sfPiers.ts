import {buildingCount,buildingInfo} from './sfBuildings'
import {ground} from './sfMap'
import type {BridgePart} from './sfBridges'

type Build=(parts:BridgePart[],label?:string)=>void
type Kind='shed'|'solar'|'deck'|'rust'|'timber'|'shops'|'cruise'|'park'|'float'|'wide'|'passenger'|'gate'
type Plan=[name:string,x:number,z:number,endX:number,endZ:number,width:number,kind:Kind]
const {sin,cos,hypot,atan2,ceil,PI}=Math
const side=[-1,1]
const timber=0x795d47,concrete=0x96938b,curb=0xc2c0b4,iron=0x39474b,black=0x292f31
const red=0xb15a43,ivory=0xdcd5be,steel=0x79888c,glass=0x38718a,white=0xe3e5de

// Each pair of endpoints follows the deck's long axis, usually shore to bay.
// The coordinates come from georeferenced NAIP measurements. See tools/PIERS.md.
const plans:Plan[]=[
  ['Fort Mason, Pier 1',341,-1078,334.4,-1124.5,8.6,'rust'],
  ['Fort Mason, Pier 2',365,-1083,357.6,-1140.9,11.2,'rust'],
  ['Fort Mason, Pier 3',392.9,-1089.7,383.9,-1144.3,11.2,'rust'],
  ['Fort Mason wharf',331.8,-1085.8,395.1,-1094.8,8.2,'deck'],
  ['Hyde Street Pier',607.4,-1121.1,562.6,-1172.4,5.4,'timber'],
  ['Hyde Street Harbor',655.2,-1114,652.5,-1144,5.2,'deck'],
  ['Fisherman’s Wharf',624.1,-1140.5,678.7,-1137.5,7.7,'deck'],
  ['Pier 45 west',711,-1134.5,614.6,-1210.2,12.7,'shed'],
  ['Pier 45 east',738,-1139,642.2,-1217.5,15.2,'shed'],
  ['Pier 45 apron',719,-1136,632,-1209,15.3,'deck'],
  ['Fisherman’s Wharf market',697,-1125,725,-1123,14.8,'passenger'],
  ['Pier 43',730,-1139,775,-1137,8.3,'deck'],
  ['Pier 41',817.8,-1138.5,791.9,-1185.5,3.5,'timber'],
  ['Pier 41 breakwater',791.9,-1185.5,821.6,-1204.5,1.3,'float'],
  ['Pier 39',861,-1127.1,833.2,-1204.5,17.4,'shops'],
  ['Pier 39 overlook',841.3,-1182.3,831.9,-1205.8,28.4,'deck'],
  ['Marina breakwater',849.4,-1212.3,891.3,-1205.8,2.9,'float'],
  ['Marina breakwater',891.3,-1205.8,912.5,-1133,1.1,'float'],
  ['Wharf promenade',768,-1131,873.2,-1132.6,8.6,'deck'],
  ['Pier 35',941.9,-1089.2,938.1,-1169,15.8,'shed'],
  ['Pier 33',968.8,-1075.8,991.1,-1134.3,11.7,'shed'],
  ['Pier 31',994.2,-1059.3,1029,-1108.5,12.7,'shed'],
  ['Embarcadero bulkhead',990.8,-1060.6,1024.8,-1034.2,12,'deck'],
  ['Pier 29',1013.5,-1039.3,1065.4,-1089.5,13.4,'shed'],
  ['Pier 27 Cruise Terminal',1058.9,-993.9,1068.2,-1089.9,12.1,'cruise'],
  ['Pier 27 plaza',1033,-1025,1059,-1054,29.3,'park'],
  ['Pier 23',1073,-964.3,1126,-1006.3,12.4,'shed'],
  ['Pier 19',1084,-947.1,1142.2,-983.9,12.4,'shed'],
  ['Pier 19½',1078,-969,1095,-949,17,'deck'],
  ['Pier 17',1106.7,-923.7,1155.2,-959.1,14.8,'shed'],
  ['Pier 15 · Exploratorium',1116.4,-906.8,1171.1,-939.9,15.1,'solar'],
  ['Exploratorium promenade',1108.8,-923.7,1117.4,-903.4,9.7,'deck'],
  ['Exploratorium walkway',1153.9,-961.2,1171.8,-939.2,3.8,'deck'],
  ['Pier 9',1134.7,-878.4,1188.9,-915.5,11.2,'solar'],
  ['Pier 7',1164.6,-838.7,1217.7,-878.7,2.3,'timber'],
  ['Pier 3',1184,-806.8,1236.1,-843,11.8,'passenger'],
  ['Pier 1 bulkhead',1186,-810,1204.4,-783,10.6,'deck'],
  ['Pier 1',1200.3,-788.5,1250.5,-821.7,11.8,'solar'],
  ['Ferry Building wharf',1218.3,-774.8,1262.4,-715.7,17.7,'deck'],
  ['Ferry Plaza',1254.1,-735,1285.8,-758.1,21.5,'deck'],
  ['Ferry Terminal south',1248.6,-732.2,1284.4,-686,11.3,'deck'],
  ['Ferry Terminal landing',1263,-728,1282,-712,6.6,'deck'],
  ['Ferry gate B',1225.8,-766.4,1247.9,-785.6,2.3,'gate'],
  ['Ferry gate E',1257,-716.6,1285.4,-739.8,2.9,'gate'],
  ['Ferry gate F',1266,-703.7,1294.6,-727.8,2.9,'gate'],
  ['Ferry gate G',1277,-695.5,1302,-717.4,2.9,'gate'],
  ['Pier 14',1281.2,-682.9,1326.8,-717,1.43,'timber'],
  ['Fireboat pier',1347.2,-586.3,1375.7,-597.3,9.1,'passenger'],
  ['Fireboat landing',1354.4,-577.7,1372.6,-570.1,12.1,'deck'],
  ['Pier 24',1367,-551.6,1430.2,-572.2,14.5,'shed'],
  ['Pier 26',1374.6,-525.4,1430.2,-534.9,12.2,'shed'],
  ['Piers 30–32',1370,-478.2,1448.4,-485,50.2,'wide'],
  ['Pier 38',1367.2,-366.8,1442.7,-372.2,11.1,'shed'],
  ['South Beach bulkhead',1369.4,-366.2,1371.1,-339.2,5.2,'deck'],
  ['Pier 40',1367.4,-340,1422.9,-344.5,10,'shed'],
  ['South Beach Harbor',1375.2,-338,1379.4,-244.5,2.9,'float'],
  ['South Beach breakwater',1446.8,-351.3,1452.6,-263.2,2.3,'float'],
  ['South Beach breakwater',1452.6,-263.2,1430.8,-239.8,2.3,'float'],
  ['Pier 48',1380.3,-166.1,1435.5,-171.6,31,'shed'],
  ['Pier 54',1412,-19,1474.2,12.5,12.9,'passenger'],
  ['Pier 68',1466.7,227,1461.8,176.5,30.6,'rust'],
  ['Pier 70',1520.4,227,1518.8,146.9,17.2,'rust'],
  ['Shipyard wharf',1411.8,230.8,1526.9,222.2,7,'deck']
]

function frame([label,x,z,ex,ez,w,kind]:Plan){
  const length=hypot(ex-x,ez-z)
  const angle=atan2(z-ez,ex-x)
  const c=cos(angle),s=sin(angle)
  const level=kind==='float'?.32:kind==='gate'?1.04:kind==='deck'?1.31:1.36
  return {label,x,z,w,kind,length,angle,c,s,level}
}
type Frame=ReturnType<typeof frame>
const docks=plans.map(frame)
function onDock(x:number,z:number){
  for(const d of docks){
    if(d.kind==='float')continue
    const dx=x-d.x,dz=z-d.z
    const u=dx*d.c-dz*d.s
    if(u>=-1.35&&u<=d.length+1.35&&Math.abs(dx*d.s+dz*d.c)<d.w*.5+.71)return true
  }
  return false
}

// Some historic survey polygons wrap two neighboring sheds. The rectangle's
// center then falls in their channel. Preserve the open water between them.
function spansChannel(x:number,z:number,width:number){
  if(width<43)return false
  return hypot(x-1020.63,z+1073.02)<2 || hypot(x-1107.23,z+974.34)<2 ||
    hypot(x-1139.19,z+928.69)<2 || hypot(x-1197.36,z+800.61)<2 ||
    hypot(x-1404.89,z+361.67)<2 || hypot(x-834.8,z+1126.19)<2
}

export function replacedByPiers(x:number,z:number,width:number,height:number){
  if(height>7||width<.2)return false
  if(ground(x,z)<.21)return true
  if(z>-1000&&x<947||x>1530||z>253||x<301)return false
  return spansChannel(x,z,width)||onDock(x,z)
}

function wharf(frame:Frame,build:Build){
  const {label,x,z,w,kind,length:L,angle,c,s,level:y}=frame
  const parts:BridgePart[]=[]
  function box(u:number,v:number,y0:number,a:number,b:number,h:number,tint:number,ry=0,rx=0,style=0){
    parts.push([x+c*u+s*v,y0,z-s*u+c*v,a,h,b,tint,style,angle+ry,rx])
  }
  const floating=kind==='float',walk=kind==='timber',wood=walk||kind==='shops'
  const sections=Math.ceil(L/(floating?13:10))
  const step=L/sections,slab=floating?.48:.46
  for(let i=0;i<sections;i++){
    const u=(i+.5)*step
    box(u,0,y-slab*.5,step+.007,w,slab,wood?0xa78762:floating?0x7a817f:i%2?0x9d9891:concrete)
    if(floating)continue
    // Pair each slab with its own pile bent. The cap intersects the deck and
    // both piles penetrate the water even where the terrain grid is coarse.
    box(u,0,y-slab-.107,.475,w*.976,.276,0x565355)
    for(const side of [-1,1]){
      box(u,side*w*.402,(y-slab-.36)*.5,walk?.237:.411,walk?.234:.403,y-slab+.36,wood?timber:0x615d57)
      if(i%2===0&&!walk){
        box(u,side*(w*.5+.02),y-.186,.226,.23,.781,black)
        box(u,side*(w*.5-.23),y+.084,.274,.182,.19,0x433e36)
      }
    }
  }
  if(!floating)for(const k of side){
    box(L/2,k*(w/2-.067),y-.015,L,.157,.161,wood?0x755339:curb)
    if(walk){
      box(L/2,k*(w/2-.113),y+.33,L,.073,.052,iron)
      for(let i=0;i<=sections;i++)box(i*step,k*(w/2-.113),y+.16,.091,.084,.38,iron)
    }
  }
  function shed(u:number,v:number,len:number,width:number,h:number,rust=false,solar=false){
    const roof=rust?red:0xb3b5b2,face=rust?0xd9bd92:ivory
    const a=width/2,base=y+h
    box(u,v,y+h*.5,len,width,h,face,0,0,2)
    const slope=.126
    for(const k of side){
      box(u,v+k*a*.5,base+.17,len+.24,a+.177,.159,roof,0,k*slope)
      box(u,v+k*(a+.039),base-.23,len+.051,.092,.274,white)
      if(solar)for(let q=-2;q<=2;q++)
        box(u+q*len*.186,v+k*a*.51,base+.287,len*.178,a*.84,.067,0x38566f,0,k*slope)
      if(len>18){
        const row=ceil(len/8)
        for(let j=0;j<row;j++){
          const at=u-len*.5+(j+.5)*len/row
          box(at,v+k*(a+.041),y+.853,1.22,.11,1.713,0x56676c)
        }
      }
    }
    box(u,v,base+.169+a*.067,len+.23,.432,.232,steel)
    box(u-len/2-.064,v,y+h*.42,.154,width*.41,h*.86,iron)
    box(u-len/2-.18,v,base-.24,.29,width*.68,.568,face)
  }
  if(['shed','solar','rust'].includes(kind)){
    const trim=label==='Pier 45 east'?L*.465:0
    const len=L-5.2-trim,mid=2.65+len/2
    const paired=w>=24
    if(paired)for(const k of side)shed(mid,w*k*.23,len,w*.423,2.95,kind==='rust')
    else shed(mid,0,len,w*.785,Math.min(3.73,1.58+w*.105),kind==='rust',kind==='solar')
  }else if(kind==='shops'){
    for(const k of side)for(let i=0;i<10;i++){
      const len=6.8+.75*sin(i*7.4),u=i*7.48+5.44
      const tint=[0xa64c3a,0xd5ae76,0x65808b,0x798e7c,0xa55e42][(i+1+k)%5]
      const h=1.7+.51*(1+sin(7.45*i+k))
      const v=k*(5.23+.24*sin(i))
      box(u,v,y+h*.5,len,5.17,h,tint,0,0,2)
      for(const j of side)box(u,v+1.37*j,y+h+.27,len+.23,2.92,.154,i%3?steel:0x765742,0,.237*j)
      box(u,v-2.96*k,y+1.01,len*.778,.84,.21,i%2?0xe28349:white)
    }
    // Painted carousel canopy and the boardwalk's small side stalls.
    for(let i=0;i<10;i++){
      const a=i*2*PI/10
      box(L-12+1.22*sin(a),1.22*cos(a),y+.63,.102,.102,1.27,0xffd08b)
      box(L-12+.88*sin(a),.88*cos(a),y+1.393,.942,1.88,.182,i%2?red:white,a,.2)
    }
    for(let i=0;i<5;i++)box(10+i*12.17,0,y+.39,2.04,1.76,.78,0xc69963)
  }else if(kind==='cruise'){
    box(.59*L,0,y+1.94,.696*L,w*.8,3.91,0x7e9298,0,0,1)
    box(.59*L,0,y+4.03,.716*L,w*.91,.29,white)
    box(.59*L,-w*.44,y+2.49,.726*L,1.22,.126,steel)
    for(let i=0;i<18;i++){
      const u=(.26+i*.038)*L
      box(u,-w*.443,y+1.245,.149,.155,2.49,ivory)
      box(u,w*.41,y+2.036,.107,.117,3.933,ivory)
    }
    for(const t of [.42,.66,.82])box(t*L,w*.44,y+1.99,2.46,w*.28,1.69,0xb4c1c4,0,0,1)
  }else if(kind==='passenger'||kind==='gate'){
    const pos=kind==='gate'?.789:.45,len=kind==='gate'?L*.338:L*.42
    const h=kind==='gate'?1.11:2.28
    box(L*pos,0,y+h*.51,len,w*.66,h,glass,0,0,1)
    box(L*pos,0,y+h+.082,len+.197,w*.802,.142,white)
    for(let j=0;j<=6;j++)box(L*pos-len*.5+len*j/6,0,y+.5*h,.109,w*.713,h,white)
  }else if(walk){
    for(let i=1;i<sections;i++){
      const v=i%2?.8:-.8
      box(i*step,v*w*.5,y+.611,.077,.077,1.245,iron)
      box(i*step,v*w*.5,y+1.283,.182,.19,.237,0xffdea2,0,0,-1)
    }
  }else if(kind==='park'){
    box(L*.5,0,y+.052,L*.84,w*.846,.116,0x729554)
    for(const k of side)for(let i=0;i<8;i++){
      const u=L*(.1+i*.115)
      box(u,k*w*.426,y+.64,.173,.144,1.37,timber)
      box(u,k*w*.426,y+1.55,1.52,1.56,1.67,i%2?0x456e47:0x6d8a4e,i*.72)
    }
  }else if(kind==='wide'){
    for(let i=0;i<12;i++)box(L/2,w*(i/12-.46),y+.031,L*.84,.107,.048,0xe0dac9)
    for(const k of side)for(let i=0;i<7;i++)box(L*(.12+i*.12),k*w*.477,y+.561,.231,.23,1.18,steel)
  }
  build(parts,label)
}

// A finger dock and its moored boats form a separate breakable group. These are
// representative berths, not a snapshot of the transient individual vessels.
function berths(build:Build,name:string,x:number,z:number,a:number,length:number,count:number){
  const parts:BridgePart[]=[]
  function box(u:number,v:number,y:number,w:number,d:number,h:number,color:number){
    parts.push([x+u*cos(a)+v*sin(a),y,z-u*sin(a)+v*cos(a),w,h,d,color,0,a])
  }
  box(length*.5,0,.117,length,.82,.317,0x97887a)
  for(let i=0;i<count;i++){
    const u=(i+.65)*length/(count+.55),side=i%2?1:-1
    const span=2.52+.821*(1+sin(3.74*i+x))
    box(u,side*(.743+span*.5),.148,1.05,span,.426,0xe7e9e6)
    box(u,side*(.547+span*.37),.423,.762,span*.403,.414,i%3?0xbccbd5:0x46728c)
    if(i%2)box(u,side*(.593+span*.374),2.026,.063,.057,3.68,0xb8bdc4)
    else box(u-.59,0,.285,.139,.162,.868,timber)
  }
  build(parts,name)
}

function marinas(build:Build){
  for(let i=0;i<6;i++)berths(build,'Pier 39 marina',851+i*3.37,-1198+i*10.63,-.143,38,13)
  for(let i=0;i<7;i++)berths(build,'South Beach Harbor',1375.3+i*.625,-326+i*11.54,.07,57,17)
  for(let i=0;i<3;i++)berths(build,'Hyde Street Harbor',591-i*6.46,-1158+i*6.62,-.691,28,9)
  for(let i=0;i<4;i++)berths(build,'Fort Mason marina',311,-1087.5+i*7.26,.149,27,9)
  const floats:BridgePart[]=[]
  for(let i=0;i<5;i++)for(let j=0;j<4;j++)
    floats.push([814+i*2.44+j*.41,.092,-1180+j*2.93-i*.65,1.77,.242,2.2,timber,0,.28])
  build(floats,'Sea lion docks')
}

export function piers(build:Build):void{
  for(const d of docks)wharf(d,build)
  marinas(build)
  // The coarser shoreline grid also misses small moorings outside the port.
  // Keep the survey pose and dimensions while giving each its own foundation.
  for(let i=0;i<buildingCount;i++){
    const b=buildingInfo(i)
    if(b.width<.2||b.height>7||ground(b.x,b.z)>=.21||onDock(b.x,b.z)||spansChannel(b.x,b.z,b.width))continue
    const {x,z,width:w,depth:d,height:h,yaw:a}=b
    const boat=x>1140&&x<1220&&z>-94&&z< -24
    const y=boat?.256:.75
    const parts:BridgePart[]=[
      [x,(y-.37)*.5,z,w+.646,y+.37,d+.532,boat?0x485458:timber,0,a],
      [x,y+h*.5,z,w,h,d,boat?0xe4d4be:ivory,2,a],
      [x,y+h+.072,z,w+.137,.159,d+.168,boat?0x5e7285:steel,0,a]
    ]
    build(parts,boat?'Mission Creek houseboat':'Waterfront landing')
  }
}
