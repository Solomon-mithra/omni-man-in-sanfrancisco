import type {BridgePart} from './sfBridges'
import {ground} from './sfMap'

type Build=(parts:BridgePart[],label?:string)=>void
type Point=[number,number,number]
const {PI,sin,cos,atan2,hypot}=Math
const ft=.3048/3.8

// Replace the outdated base masses beneath the new landmark assemblies.
// The arena site was vacant in the footprint survey.
export function replacedByDetails(x:number,z:number,width:number,height:number){
  if(hypot(x+133.3,z-430)<12&&height>35)return true
  if(hypot(x-1331.38,z+240.64)<2&&width>65)return true
  const u=(x-1159.9)*Math.SQRT1_2,v=(z+558.8)*Math.SQRT1_2
  return Math.abs(u-v)<59.5&&Math.abs(u+v)<7.75
}

// A local east/south frame for a destructible assembly. A beam's local Z
// follows its endpoints, including the pitch of diagonal lattice members.
function site(x0:number,z0:number,angle=0){
  const y0=ground(x0,z0),c=cos(angle),s=sin(angle),parts:BridgePart[]=[]
  function box(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,yaw=0,rx=0,style=0){
    parts.push([x0+x*c+z*s,y0+y,z0+z*c-x*s,w,h,d,tint,style,angle+yaw,rx])
  }
  function beam(a:Point,b:Point,w:number,h:number,tint:number){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    box(a[0]+dx/2,a[1]+dy/2,a[2]+dz/2,w,h,hypot(dx,dy,dz)+.015,tint,atan2(dx,dz),-atan2(dy,hypot(dx,dz)))
  }
  return {parts,box,beam}
}

function chase(build:Build){
  const {parts,box}=site(1382.7,62.1,.068)
  const radius=20.5,roof=135*ft,glass=0x385465,white=0xe4e5e3
  const slices=44
  // Concentric aluminium ribbons, open glass atria on the southeast and west.
  for(let i=0;i<slices;i++){
    const a=2*PI*i/slices
    const atrium=cos(a-.94)>.924||cos(a+PI/2)>.932
    function band(r:number,y:number,h:number,d:number,color:number){
      box(r*sin(a),y,r*cos(a),2*(r+d*.5)*Math.tan(PI/slices)+.014,h,d,color,a)
    }
    band(radius-.95,roof*.48,roof,1.53,atrium?glass:0x939ca3)
    band(radius-.28,1.57,3.3,.22,glass)
    band(radius-.17,3.18,.24,.31,0x536b77)
    const wave=sin(a*2-.82)*.69
    for(let k=0;k<4;k++){
      const y=3.81+k*1.86+wave*(1-k*.24)
      if(!atrium||k===3)band(radius+k*.055,y,1.73,.47,k===3?0xf6f5eb:white)
    }
    if(atrium)band(radius-.04,4.32,8.45,.15,0xd1e2e6)
    band(radius+.15,roof-.29,.6,.57,0xe9e8e4)
    band(radius-1.23,roof-.29,.25,2.48,0xc3ced4)
  }
  // Chord strips make the arena roof continuous without a square cap.
  for(let i=-17;i<=17;i++){
    const r=radius-1.48,z=i*2*r/35
    box(0,roof-.54,z,2*Math.sqrt(r*r-z*z),.38,2*r/35+.008,0xd0d5d5)
  }
  for(let i=0;i<9;i++)box(-16.5,.31+i*.123,0,15+i*.87,.57,13-.14*i,0xc0bdb0)
  box(-22.9,.1,0,18,.43,47,0xbdbcb4)
  for(const sign of [-1,1]){
    // The west plaza sits between a pair of stepped offices.
    const z=sign<0?-21.3:14.84,x=sign<0?-20.15:-25.36
    box(x,1.335,z,17.7,3.1,11.55,0x9caaaa,0,0,1)
    box(x,3.01,z,17.85,.26,11.71,0xdce0d7)
    box(x,3.23,z-sign*3.4,16.35,.29,3.21,0x698c56)
    box(x,7.7,z+sign*1.4,13.67,10.04,7.34,0x76939b,0,0,1)
    for(let j=0;j<10;j++)box(x,3.72+j*.986,z+sign*1.4,13.85,.103,7.53,0xc7d4d5)
    box(x,12.87,z+sign*1.4,14,.39,7.66,white)
    box(x,13.32,z+sign*1.4,8.8,.57,4.48,0x9ca4a9)
    for(let j=0;j<6;j++)box(x-6.22+j*2.41,3.85,z-sign*3.4,1.29,1.63,1.31,0x457553,j*.37)
  }
  box(-20.64,5.34,0,.42,4.77,10.54,0x283b56)
  box(-20.88,5.34,0,.11,4.44,10.13,0x316aa6)
  build(parts,'Chase Center')
}

function oracle(build:Build){
  const {parts,box,beam}=site(1331,-242)
  const brick=0xac6245,steel=0x2f5159,seat=0x31594e,sand=0xc4936c
  // The diagram uses positions measured on a 380-m square orthophoto.
  const coord=(n:number)=>(n-325)/6.5
  const point=(x:number,z:number,y:number):Point=>[coord(x),y,coord(z)]
  const field=[[242,290],[382,174],[458,252],[467,352],[383,402],[328,391],[242,329]]
  for(let j=0;j<42;j++){
    const step=228/42,z=174+(j+.5)*step
    const crossings:number[]=[]
    field.forEach(([ax,az],i)=>{
      const [bx,bz]=field[(i+1)%field.length]
      if((az>z)!==(bz>z))crossings.push(coord(ax+(z-az)*(bx-ax)/(bz-az)))
    })
    const left=Math.min(...crossings),right=Math.max(...crossings)
    box((left+right)/2,-.109,coord(z),right-left+.52,.65,step/6.5+.016,j%4<2?0x54894a:0x64934a)
  }
  const green=0x578b50
  const home=point(266,309,.263)
  // A 90-ft diamond and dirt arc, plus the foul lines out to the bay.
  const base=90*ft
  for(let i=-9;i<=9;i++){
    const z=i*.784
    box(home[0]+5.18,.23,home[2]+z,Math.sqrt(7.7**2-z*z)+1.43,.045,.795,sand)
  }
  box(home[0]+base*Math.SQRT1_2,.244,home[2],base+.71,.042,base+.71,sand,PI/4)
  box(home[0]+base*Math.SQRT1_2,.268,home[2],base-.92,.038,base-.92,green,PI/4)
  box(home[0]+4.78,.305,home[2],1.23,.11,1.23,sand,PI/4)
  for(let j=0;j<4;j++){
    const a=j*PI/2,rad=base*Math.SQRT1_2
    box(home[0]+rad*(1-cos(a)),.314,home[2]+rad*sin(a),.283,.058,.283,0xfff3d5,PI/4)
  }
  for(const p of [[382,174],[383,402]]){
    beam(home,point(p[0],p[1],.293),.115,.063,0xf9f3de)
    box(coord(p[0]),3.43,coord(p[1]),.14,6.86,.14,0xf0b636)
  }
  // Each segment has its own rake between the field edge and outer arcade.
  const rows=[
    [333,391,320,460],[288,367,219,400],[247,335,169,364],
    [234,312,144,306],[244,283,163,238],[279,252,227,177],
    [331,211,307,118],[382,174,384,61],[427,219,478,155],
    [458,252,530,211],[467,352,542,332],[383,402,393,427],[333,391,320,460]
  ]
  for(let j=0;j<rows.length-1;j++){
    const [x,z,u,v]=rows[j],[X,Z,U,V]=rows[j+1]
    const upper=j<7,bleacher=j<9
    const h=upper?8.4:bleacher?4.4:2.1
    const interp=(a:number,b:number,t:number)=>a+(b-a)*t
    function segment(t:number,y:number,w:number,depth:number,tint:number){
      beam(point(interp(x,u,t),interp(z,v,t),y),point(interp(X,U,t),interp(Z,V,t),y),w,depth,tint)
    }
    segment(0,.49,.92,.64,sand)
    segment(.043,.74,.27,1.74,steel)
    if(!bleacher){
      segment(.24,h/2,1.75,h,brick)
      segment(.21,h+.15,2.02,.18,0xadb4ab)
      continue
    }
    segment(.9,h*.5,1.65,h,brick)
    segment(.94,h-.58,1.63,.33,0xd1b09a)
    const n=upper?13:7
    for(let i=0;i<n;i++){
      const t=(i+.5)/n
      segment(.085+.792*t,1+t*(h-1),upper?1.69:2.02,upper?.77:.68,
        i===4||i===9?0xc1b9a0:i%2===0?seat:steel)
    }
    if(upper){
      segment(.819,h+.37,3.3,.24,0x355059)
      segment(.819,h+.56,3.15,.16,0x9da9a9)
      beam(point(x,z,1),point(u,v,h+.42),.27,.24,0xd3c9ae)
      box(coord(u),h*.51,coord(v),2.5,h+1,2.5,brick,PI/4)
      box(coord(u),h+1.11,coord(v),2.7,.25,2.7,steel,PI/4)
    }
  }
  // Center field scoreboard, arcade walk and lighting towers.
  box(coord(538),5.35,coord(283),1.1,7.8,15.66,0x24373c,.04)
  box(coord(534),5.39,coord(283),.15,6.74,14.64,0x30537d,.04)
  for(const [x,z] of [[205,380],[202,205],[367,93],[479,175],[529,331]]){
    const h=(x===367?178:163)*ft
    box(coord(x),h*.5,coord(z),.27,h,.27,0x344c51)
    const a=atan2(325-x,320-z)
    box(coord(x),h,coord(z),4.05,1.53,.35,0x384d51,a)
    for(let k=-3;k<=3;k++)box(coord(x)+.516*k*cos(a)+.199*sin(a),h,
      coord(z)-.516*k*sin(a)+.199*cos(a),.35,1.07,.12,0xfff4cf,a,0,-1)
  }
  build(parts,'Oracle Park')
}

function transit(build:Build){
  const {parts,box,beam}=site(1159.9,-558.8,PI/4)
  const roof=70*ft,halfWidth=175*ft/2,halfLength=57
  const ivory=0xe6e3d6,aluminum=0xb5b7ad
  const bays=32,step=halfLength*2/bays
  for(let j=0;j<bays;j++){
    const x=-halfLength+(j+.5)*step
    const r=halfWidth-Math.max(0,Math.abs(x)-52)*.24
    // The bus deck clears cross streets. A scalloped white screen wraps it.
    box(x,2.81,0,step+.02,.375,2*r-1.87,0x566367)
    box(x,roof-.47,0,step+.015,.54,r*2-.26,0xa4aa9e)
    box(x,roof-.128,0,step+.02,.258,r*2-.56,j%3?0x76a453:0x83a85c)
    for(const side of [-1,1]){
      const p=r-.16+.162*cos(x*.4)
      const z=side*p
      box(x,roof-.07,z,step+.08,.326,.322,ivory)
      box(x,4.01,z*.92,step+.014,2.25,.42,0x8a9da2,0,0,1)
      beam([x-step*.5,2.9,z*.845],[x+step*.5,roof-.36,z],.195,.18,ivory)
      beam([x+step*.5,2.9,z*.845],[x-step*.5,roof-.36,z],.195,.18,ivory)
      box(x,3.053,z*.859,step+.05,.372,.384,aluminum)
      box(x,5.018,z*.97,step+.02,.32,.51,ivory)
      if(j%2===0){
        beam([x,-.805,side*3.49],[x,2.84,side*4.15],.56,.63,aluminum)
        beam([x,1.07,side*3.71],[x,2.79,side*(r-.84)],.264,.38,ivory)
      }
      const walk=(u:number):Point=>[u,roof+.048,side*(3.62+.591*cos(u*.231+side))]
      beam(walk(x-step/2),walk(x+step/2),1.14,.08,0xd7be93)
      // Irregularly spaced planters leave both perimeter paths walkable.
      const offset=x+.42*sin(j*57.21+side)
      const size=.66+.25*sin(j*21.05+side)
      const tint=[0x517c49,0x4f753e,0x789647,0x417764][(j+side+1)%4]
      const planter=side*(r-1.03)
      box(offset,roof+.53,planter,.15,1.06,.15,0x81593c)
      box(offset,roof+1.02,planter,1.64*size,1.85*size,1.72*size,tint,j*.73)
      if(j%3===0)box(x,roof+.274,side*2.07,2.12,.58,1.6,tint,.27)
    }
  }
  // Three elliptical glass light wells and the western amphitheatre.
  for(const x of [-25,15,35]){
    for(let j=-5;j<=5;j++){
      const r=Math.sqrt(1-(j/5.5)**2)
      box(x+.61*j,roof+.315*r,0,.626,.65*r,4.03*r,0x8cc7cd)
      if(j%2===0)box(x+.61*j,roof+.63*r,0,.095,.095,4.005*r,ivory)
    }
  }
  for(let i=0;i<6;i++)box(-49.22+i*.64,roof+.154*(6-i),0,.66,.317,4.3+i*.18,0xd8caae)
  for(const x of [-36,2,42]){
    box(x,1.46,0,5.7,4.02,6.8,0x6a8884,0,0,1)
    box(x,roof+.63,0,4.65,1.32,2.67,ivory)
    box(x,roof+1.35,0,4.96,.16,2.96,0x92958a)
  }
  build(parts,'Salesforce Transit Center')
}

function sutro(build:Build){
  const {parts,box,beam}=site(-133.3,430)
  const red=0xef482c,white=0xf2efe6,platform=762*ft
  const waist=390*ft,r0=150*ft/Math.sqrt(3),r1=60*ft/Math.sqrt(3)
  const levels=[0,132,261,390,482,575,668,762].map(n=>n*ft)
  function leg(i:number,y:number):Point{
    const a=i*PI*2/3-PI/2
    const r=r1+(r0-r1)*(y<waist?(waist-y)/waist:(y-waist)/(platform-waist))
    return [r*cos(a),y,r*sin(a)]
  }
  for(let i=0;i<3;i++){
    const [x,,z]=leg(i,0)
    box(x,-.56,z,1.64,2.69,1.64,0xc2bdad)
    // Clad lower legs lean inward, then flare out to the antenna platform.
    const bands=[0,90,180,270,360,390,450,540,630,720,762]
    for(let j=0;j<bands.length-1;j++){
      const y=bands[j]*ft,h=bands[j+1]*ft
      const w=y<waist?.715:.583
      beam(leg(i,y),leg(i,h),w,w,Math.floor(bands[j]/90)%2?white:red)
    }
    for(let j=1;j<levels.length;j++){
      const y=levels[j],prev=levels[j-1],next=(i+1)%3
      const color=j===1||j===3||j===5||j===7?red:white
      const top=leg(i,y),other=leg(next,y)
      const lower=leg(i,y-.61),far=leg(next,y-.61)
      // Tension cables and horizontal trusses remain distinct at close range.
      beam(leg(i,prev),far,.089,.089,0x65686c)
      beam(leg(next,prev),lower,.089,.089,0x65686c)
      beam(top,other,.282,.217,color)
      beam(lower,far,.185,.157,color)
      const at=(t:number,h:number):Point=>[top[0]+(other[0]-top[0])*t,h,top[2]+(other[2]-top[2])*t]
      for(let k=0;k<8;k++)beam(at(k/8,y-(k%2?.61:0)),at((k+1)/8,y-(k%2?0:.61)),.091,.086,color)
      if(j>1&&j<7){
        const p=leg(i,y+.58)
        box(p[0]*1.092,p[1],p[2]*1.092,.39,1.66,.52,white,i*.63)
      }
    }
    const [mx,,mz]=leg(i,platform)
    box(mx,platform+.27,mz,1.51,.54,1.51,red)
    const mast=[0,48,91,139,178,215]
    for(let j=0;j<mast.length-1;j++){
      const w=.571-j*.096
      box(mx,platform+(mast[j]+mast[j+1])*ft/2,mz,w,(mast[j+1]-mast[j])*ft,w,j%2?red:white)
    }
    box(mx,977*ft,mz,.194,.192,.194,0xff3321,0,0,-1)
    for(const h of [205,325,525,680]){
      const p=leg(i,ft*h)
      box(p[0]*1.102,p[1],p[2]*1.102,.345,.764,.451,0xe1e1dc,i*PI/3)
    }
  }
  build(parts,'Sutro Tower')
}

export function details(build:Build):void{
  chase(build)
  oracle(build)
  transit(build)
  sutro(build)
}
