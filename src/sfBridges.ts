// Distances are converted from metres into the same local grid as the land.
export type BridgePart=[x:number,y:number,z:number,w:number,h:number,d:number,
  color:number,style?:number,ry?:number,rx?:number,rz?:number]
type Point=[number,number]
export type Bridge={name:string,start:Point,end:Point,height:number,spans:BridgePart[][]}
const project=(x:number,y:number):Point=>[(x+122.447)*88000/3.8,(37.77-y)*111000/3.8]

function build(golden:boolean):Bridge{
  const name=golden?'Golden Gate Bridge':'Bay Bridge'
  const start=golden?project(-122.4772,37.8074):project(-122.3902,37.78666)
  const end=golden?project(-122.47994,37.8321):project(-122.3649,37.81027)
  const count=golden?36:44,spans:BridgePart[][]=Array.from({length:count},()=>[])
  const dx=end[0]-start[0],dz=end[1]-start[1],angle=Math.atan2(dx,dz)
  const c=Math.cos(angle),s=Math.sin(angle),step=Math.hypot(dx,dz)/count
  const height=golden?75/3.8:19,lower=height-(golden?2.06:2.48)
  const half=golden?3.56:3.37,road=golden?2.5:2.626
  const metal=golden?0xc34728:0x778795,lit=golden?0xd45332:0xb9bec1,dark=golden?0x91301e:0x505e6a
  const grey=0xb6ae9f,tar=0x585a59,paint=0xf2eee1
  const both=[-1,1]
  function box(x:number,y:number,t:number,w:number,h:number,d:number,tint:number,rx=0,rz=0,style=0){
    spans[Math.max(0,Math.min(count-1,Math.floor(t)))].push([start[0]+x*c+dx*t/count,y,start[1]-x*s+dz*t/count,w,h,d,tint,style,angle,rx,rz])
  }
  function beam(x:number,a:number,b:number,y:number,z:number,w:number,h:number,col:number){
    const length=(b-a)*step
    box(x,(y+z)*.5,(a+b)*.5,w,h,Math.hypot(length,z-y)+.012,col,-Math.atan2(z-y,length))
  }
  function brace(t:number,a:number,y:number,b:number,z:number,w:number,d:number,col:number){
    box((a+b)/2,(y+z)/2,t,Math.hypot(b-a,z-y),w,d,col,0,Math.atan2(z-y,b-a))
  }
  function roadbed(t:number,y:number){
    box(0,y-.108,t,half*2,.216,step+.012,tar,0,0,-2)
    box(0,y-.258,t,half*2,.115,step,metal)
    if(golden){
      box(0,y+.109,t,.068,.216,step,0x969084)
      for(const a of both)box(a*.068,y+.023,t,.036,.018,step,0xf2b539)
    }
    for(const a of both){
      box(a*road,y+.009,t,.045,.017,step,paint)
      box(a*(half+road)*.5,y+.022,t,half-road,.105,step,grey)
      box(a*(road+.04),y+.174,t,.079,.29,step,dark)
      for(const line of golden?[.84,1.666]:[.526,1.578]){
        for(let j=0;j<6;j++)box(a*line,y+.012,t+(j-2.5)/6,.036,.022,1.06,paint)
      }
      for(let k=0;k<12;k++){
        const at=t+(k-5.5)/12
        box(a*(half-.041),y+.222,at,.039,.333,.057,dark)
      }
      for(const v of [.179,.366])box(a*(half-.041),y+v,t,.058,.045,step,metal)
    }
  }
  for(let i=0;i<count;i++){
    const t=i+.5
    roadbed(t,height)
    if(!golden)roadbed(t,lower+.17)
    box(0,lower,t,2*half,.19,.26,dark)
    for(const a of both){
      const x=a*(half-.056)
      box(x,height-.315,t,.161,.288,step,metal)
      box(x,lower,t,.21,.221,step,metal)
      for(let k=0;k<10;k++){
        const u=i+k/10,up=height-.34,bottom=lower+.038
        box(x,(up+bottom)/2,u,.092,up-bottom,.093,dark)
        beam(x,u,u+.1,k%2?bottom:up,k%2?up:bottom,.091,.119,metal)
      }
      for(let k=0;k<2;k++){
        const time=i+.25+k*.5
        box(a*(road+.112),height+.98,time,.046,1.92,.049,dark)
        box(a*(road-.112),height+1.96,time,.52,.039,.046,lit)
        box(a*(road-.34),height+1.93,time,.218,.051,.115,0xf5ecd2,0,0,-1)
      }
    }
  }
  const crown=golden?227/3.8:48.4
  const towers=golden?[6.5,6.5+1280/3.8/step]:[5.5,15.5,27.5,37.5]
  for(const t of towers){
    for(const [y,w,h,d,tint] of [[.768,14.13,2.43,7.23,0x6a716f],[1.99,13.48,.73,6.95,grey],[2.48,12.9,.34,6.23,0x858680]]){
      box(0,y,t,w,h,d,tint)
    }
    const r=(y:number)=>4.09-.0097*y
    for(const sign of both){
      const a=r(2.46)*sign,b=r(crown)*sign
      box(a,2.95,t,2.96,.71,4.68,grey)
      brace(t,a,3.18,b,crown-.82,1.56,2.156,dark)
      for(const face of both){
        const at=t+face*1.084/step
        brace(at,a,3.18,b,crown-.84,1.632,.131,metal)
        for(const u of [-.736,-.517,.517,.736])
          brace(at+face*.084/step,a+u,3.18,b+u,crown-.87,.075,.082,lit)
        brace(t,a+face*.781,3.18,b+face*.781,crown-1.02,.067,1.43,metal)
      }
      box(b,crown-1.09,t,1.77,.61,2.62,metal)
      box(b,crown-.58,t,1.318,.427,2.04,lit)
      box(b,crown-.184,t,.927,.368,1.67,metal)
      box(b,crown+.095,t,.18,.153,.178,0xff3824,0,0,-1)
    }
    box(0,lower-.13,t,8.46,.61,2.04,metal)
    for(const sign of both)brace(t,sign*3.99,3.42,-sign*3.94,lower-.54,.417,.81,metal)
    const levels=golden?[30.12,37.58,44.72,51.508,crown-2.04]:[26.45,33.02,39.44,crown-1.781]
    for(let k=0;k<levels.length;k++){
      const y=levels[k],R=r(y)
      box(0,y-.211,t,R*2,.841,1.85,dark)
      box(0,y,t,R*2,.942,2,metal)
      box(0,y+.46,t,R*2+.147,.128,2.1,lit)
      for(const a of both){
        if(golden)brace(t,a*(R-.68),y-1.76,a*(R-1.878),y-.415,.428,1.649,metal)
        else if(k)brace(t,R*a,y,-r(levels[k-1])*a,levels[k-1],.53,.73,metal)
      }
    }
  }
  const anchors=golden?[.5,29.5]:[.5,21.5,42.5]
  const stations=[...towers,...anchors].sort((a,b)=>a-b)
  const cable=golden?3.51:3.52
  for(let i=0;i<stations.length-1;i++){
    const from=stations[i],to=stations[i+1]
    const n=Math.round((to-from)*step/4.01)
    const anchor0=anchors.includes(from),anchor1=anchors.includes(to)
    function line(u:number){
      const k=anchor0?u:1-u
      const sag=anchor0||anchor1?k*(.631+.369*k):(2*u-1)**2
      return height+2.8+(crown-3.35-height)*sag
    }
    for(let j=0;j<n;j++){
      const a=from+(to-from)*j/n,b=from+(to-from)*(j+1)/n
      const y=line(j/n),z=line((j+1)/n)
      for(const k of both){
        beam(k*cable,a,b,y,z,.244,.245,metal)
        beam(k*cable,a,b,y+.115,z+.115,.147,.052,lit)
        if(j>0){
          box(k*cable,(y+height-.1)/2,a,.051,y-height+.188,.051,metal)
          box(k*cable,y,a,.306,.32,.113,dark)
        }
      }
    }
  }
  for(const t of anchors){
    // Anchorage plinth, stepped shoulders, cable housings and expansion joints.
    const cement=0xb0a99a
    box(0,(lower-1)/2,t,10.81,lower+1,7.14,cement)
    box(0,lower-.63,t,11.31,.539,7.79,0x938b7f)
    for(const k of both){
      box(0,lower*.47,t+k*3.59/step,10.81,lower*.912,.15,0x847b6d)
      for(let j=-4;j<=4;j++)box(j*1.22,lower*.48,t+k*3.686/step,.41,lower*.93,.224,cement)
      for(const s of both){
        box(k*5.41,lower*.47,t+s*2.86/step,.56,lower*.928,.94,0xa49d8d)
        box(k*4.41,height*.55,t+s*2.86/step,1.55,height*1.137,1.63,cement)
      }
      for(let j=-3;j<=3;j++)box(k*5.42,lower*.434,t+j*.78/step,.109,lower*.85,.435,0x958d7f)
      box(k*4.41,lower+1.39,t,1.54,3.211,5.82,0xbeb9a9)
      box(k*4.41,lower+3.13,t,1.69,.279,6.871,0xd1c9b5)
      box(k*4.41,lower+3.64,t,1.371,.884,4.95,grey)
      box(k*4.04,height+2.347,t,1.583,1.594,2.263,dark)
      box(k*4.04,height+3.188,t,1.67,.14,2.413,lit)
      box(k*4.04,height+3.343,t,1.448,.177,2.173,metal)
    }
  }
  if(golden)for(const t of [31.5,33.5,35.5])box(0,lower/2,t,6.64,lower,1.714,grey)
  for(const [at,endAt,floor] of [[0,golden?-2:-4,golden?13:4.5],[count,count+1.6,golden?16:12]]){
    const a=Math.min(at,endAt),b=Math.max(at,endAt)
    const y=(t:number)=>height+(floor-height)*(t-at)/(endAt-at)
    beam(0,a,b,y(a)-.16,y(b)-.16,half*2,.32,tar)
    for(const k of both){
      beam(k*road,a,b,y(a)+.12,y(b)+.12,.084,.45,metal)
      box(k*2.57,(y((a+b)/2)-.32)/2,(a+b)/2,.815,y((a+b)/2)-.32,.963,grey)
    }
  }
  return {name,start,end,height,spans}
}
export function bridges():Bridge[]{return [build(true),build(false)]}
