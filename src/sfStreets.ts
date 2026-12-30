import * as T from 'three'
import {streetFixtures} from './sfStreetFixtures'
import type {CityLight} from './cityLight'

export interface Segment {x:number,z:number,dx:number,dz:number,length:number,width:number,id:number}
export type Junction={a:Segment,b:Segment,x:number,z:number}
const cross=(a:number,b:number,c:number,d:number)=>a*d-b*c
const cell=64

function intersections(local:Segment[]){
  const found:Junction[]=[],marked=new Set<number>()
  for(let i=0;i<local.length;i++){
    const a=local[i]
    for(let j=0;j<i;j++){
      const b=local[j]
      if(a.id===b.id)continue
      const det=cross(a.dx,a.dz,b.dx,b.dz)
      if(Math.abs(det)<.745*a.length*b.length)continue
      const t=cross(b.x-a.x,b.z-a.z,b.dx,b.dz)/det
      const r=cross(b.x-a.x,b.z-a.z,a.dx,a.dz)/det
      if(t<-.003||t>1.003||r<-.003||r>1.003)continue
      const x=a.x+a.dx*t,z=a.z+a.dz*t
      const key=Math.round(x*.25)+Math.round(z*.25)*2000
      if(!marked.has(key)){found.push({a,b,x,z});marked.add(key)}
    }
  }
  return found
}

// Two moving road layers keep the paint legible at both street level and
// mid-flight. Each redraw is limited to the centerlines in nearby grid cells.
function layer(cells:Map<number,Segment[]>,streetcar:number[],close:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=close?768:1280
  const ctx=canvas.getContext('2d')!
  const texture=new T.CanvasTexture(canvas)
  texture.flipY=false;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
  const anchor=new T.Vector2(10000,10000)
  const span=close?112:560,interval=close?24:86
  const edge=span/2+9,range=Math.ceil(edge/cell)
  const scale=canvas.width/span
  function refresh(position:T.Vector3){
    if(Math.max(Math.abs(anchor.x-position.x),Math.abs(anchor.y-position.z))<interval)return
    anchor.set(Math.round(position.x/interval)*interval,Math.round(position.z/interval)*interval)
    const u=Math.floor(anchor.x/cell),v=Math.floor(anchor.y/cell)
    const nearby=new Set<Segment>()
    for(let a=u-range;a<=u+range;a++)for(let b=v-range;b<=v+range;b++)
      cells.get(a+128*b)?.forEach(s=>{
        if(Math.abs(s.x+s.dx*.5-anchor.x)<edge+Math.abs(s.dx)*.5&&
           Math.abs(s.z+s.dz*.5-anchor.y)<edge+Math.abs(s.dz)*.5)nearby.add(s)
      })
    const local=Array.from(nearby),junctions=intersections(local)
    ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.setTransform(scale,0,0,scale,scale*(span/2-anchor.x),scale*(span/2-anchor.y))
    ctx.lineJoin='round';ctx.lineCap='round'
    const roadColor='#34383d'
    const base=(extra:number,tint:string)=>{
      for(const width of [3.66,5.32,6.65]){
        ctx.beginPath()
        for(const line of local)if(line.width===width){
          ctx.moveTo(line.x,line.z);ctx.lineTo(line.x+line.dx,line.z+line.dz)
        }
        ctx.lineWidth=width+extra;ctx.strokeStyle=tint;ctx.stroke()
      }
    }
    base(1.91,'#787775')
    base(1.68,'#b8b5ac')
    base(.44,'#dbd9cf')
    base(.25,'#25272c')
    base(0,roadColor)
    if(!close){
      // The long dashed centerlines form a single stroke at flight altitude.
      ctx.beginPath();ctx.lineCap='butt';ctx.setLineDash([2.04,2.96])
      ctx.lineWidth=.245;ctx.strokeStyle='#f5c45e'
      for(const a of local)if(a.width<5){
        ctx.moveTo(a.x,a.z);ctx.lineTo(a.x+a.dx,a.z+a.dz)
      }
      ctx.stroke();ctx.setLineDash([]);ctx.lineCap='round'
    }
    for(const a of local){
      ctx.save()
      ctx.translate(a.x,a.z);ctx.rotate(Math.atan2(a.dz,a.dx))
      const strip=(offset:number,thickness:number,color:string,length=a.length,start=0)=>{
        ctx.fillStyle=color;ctx.fillRect(start,offset-thickness/2,length,thickness)
      }
      const t0=Math.max(0,Math.min(a.length,
        ((anchor.x-a.x)*a.dx+(anchor.y-a.z)*a.dz)/a.length))
      const first=Math.max(0,t0-span*.76),last=Math.min(a.length,t0+span*.76)
      for(const side of [-1,1]){
        if(close){
          strip(side*a.width*.294,a.width*.268,'#3f4347')
          strip(side*a.width*.31,.28,'#3a3d41')
        }
        strip(side*(a.width*.5-.178),close?.086:.185,'#ede8d8')
        if(a.width>=5){
          strip(side*.113,close?.092:.145,'#ffbc3f')
          for(let t=1+Math.floor(first/4)*4;t<last;t+=4)
            strip(side*a.width*.238,close?.097:.22,'#f1f1e9',Math.min(a.length-t,1.47),t)
        }
      }
      if(close&&a.width<5)for(let t=1+Math.floor(first/5)*5;t<last;t+=5)
        strip(0,.126,'#f5c45e',Math.min(a.length-t,2.04),t)
      ctx.restore()
    }
    for(const {a,b,x,z} of junctions){
      for(const [main,other] of [[a,b],[b,a]]){
        ctx.save()
        ctx.translate(x,z);ctx.rotate(Math.atan2(main.dz,main.dx))
        const edge=other.width*.5
        ctx.fillStyle=roadColor;ctx.fillRect(-edge-.2,-main.width*.5,other.width+.4,main.width)
        for(const sign of [-1,1]){
          const start=sign*(edge+.69)
          ctx.fillStyle=roadColor;ctx.fillRect(start-.628,-main.width*.46,1.256,main.width*.92)
          ctx.fillStyle='#f3f0e7'
          ctx.fillRect(start+sign*.63,-main.width*.457,close?.085:.183,main.width*.914)
          if(a.width>=5||b.width>=5){
            for(let s=-main.width*.413;s<main.width*.41;s+=.497)
              ctx.fillRect(start-.444,s,.888,.224)
          }else{
            ctx.fillRect(start-sign*.35,-main.width*.45,close?.084:.152,main.width*.9)
          }
        }
        ctx.restore()
      }
    }
    ctx.beginPath()
    ctx.moveTo(streetcar[1],streetcar[2])
    for(let i=3;i<streetcar.length;i+=2)ctx.lineTo(streetcar[i],streetcar[i+1])
    for(const [width,color] of [[1.15,'#4e4745'],[.91,'#b7b5a9'],[.69,'#7f5149']] as const){
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
    }
    texture.needsUpdate=true
    return {local,junctions}
  }
  return {texture,anchor,span,refresh}
}

export function roadDetail(parent:T.Group,roads:number[][],streetcar:number[],
  ground:(x:number,z:number)=>number,light?:CityLight){
  const cells=new Map<number,Segment[]>()
  for(let j=0;j<roads.length;j++){
    const row=roads[j]
    for(let i=1;i+3<row.length;i+=2){
      const x=row[i],z=row[i+1],x1=row[i+2],z1=row[i+3]
      const dx=x1-x,dz=z1-z,length=Math.hypot(dx,dz)
      if(length<.1)continue
      const seg={x,z,dx,dz,width:row[0]===5.5?3.66:row[0]===8?5.32:6.65,length,id:j}
      for(let a=Math.floor(Math.min(x,x1)/cell);a<=Math.floor(Math.max(x,x1)/cell);a++)
        for(let b=Math.floor(Math.min(z,z1)/cell);b<=Math.floor(Math.max(z,z1)/cell);b++){
          const key=a+128*b
          if(!cells.has(key))cells.set(key,[])
          cells.get(key)!.push(seg)
        }
    }
  }
  const near=layer(cells,streetcar,true),mid=layer(cells,streetcar,false)
  const fixtures=streetFixtures(parent,ground,light)
  return {uniforms:{
      nearRoad:{value:near.texture},roadOrigin:{value:near.anchor},span:{value:near.span},
      cityRoad:{value:mid.texture},cityOrigin:{value:mid.anchor},citySpan:{value:mid.span}
    },
    refresh:(eye:T.Vector3)=>{
      const field=mid.refresh(eye)
      if(field)fixtures.poles(mid.anchor,field.local,field.junctions)
      if(eye.y-ground(eye.x,eye.z)<80){
        const close=near.refresh(eye)
        if(close)fixtures.walks(near.anchor,close.local)
      }
    }}
}
