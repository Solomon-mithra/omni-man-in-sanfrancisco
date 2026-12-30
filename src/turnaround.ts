import * as T from 'three'
import type {Hero} from './hero'
import type {makeCape} from './cape'

const views=['Front','Right','Back','Left','Top','Bottom']
const directions=[[0,0,1],[-1,0,0],[0,0,-1],[1,0,0],[0,1,0],[0,-1,0]]
export function inspectionPose(h:Hero){
  h.root.position.setScalar(0);h.root.rotation.set(0,0,0)
  h.chest.rotation.set(0,0,0);h.chest.scale.setScalar(1)
  h.head.rotation.set(0,0,0);h.neck.rotation.set(0,0,0)
  h.neck.position.set(0,.606,.014)
  for(const {upper,bend,hand,s,open} of h.arms){
    open(0);upper.scale.setScalar(1)
    upper.rotation.set(.155,-.07*s,.199*s,'ZXY')
    bend(-.49,.228)
    hand.rotation.set(.047,-s*.14,s*.026)
  }
  for(const {hip,shin,ankle,s} of h.legs){
    hip.rotation.set(-.026,-.068*s,.068*s)
    shin.rotation.set(.043,0,0);ankle.rotation.set(-.017,0,0)
  }
}

export function turnaround(renderer:T.WebGLRenderer,scene:T.Scene,h:Hero,cape:ReturnType<typeof makeCape>){
  const camera=new T.OrthographicCamera(-1,1,1,-1,.02,30)
  const wrap=document.getElementById('angles')!
  const buttons=document.getElementById('sides')!
  const cloth=document.getElementById('drape')!
  const tags=document.createElement('div')
  tags.id='angleNames'
  for(const name of views){
    const tag=document.createElement('span')
    tag.textContent=name;tags.append(tag)
  }
  document.body.append(tags)
  const panels=h.chest.children.filter(o=>['Cape','Lining','Hem','Shoulder hem'].includes(o.name))
  let active=false,showCape=false,selected=-1,dirty=true
  const labels=views.map((label,i)=>{
    const tag=document.createElement('button')
    tag.textContent=label
    tag.onclick=()=>pick(i)
    buttons.append(tag)
    return tag
  })
  const all=document.getElementById('entire')!
  function pick(index:number){
    selected=index;dirty=true
    all.setAttribute('aria-pressed',String(index===-1))
    labels.forEach((tag,i)=>tag.setAttribute('aria-pressed',String(index===i)))
  }
  all.onclick=()=>pick(-1)
  cloth.onclick=()=>{
    showCape=!showCape
    cloth.setAttribute('aria-pressed',String(showCape))
    cloth.textContent=showCape?'Hide cape':'Show cape'
    for(const p of panels)p.visible=showCape
    dirty=true
  }
  function setup(visible:boolean){
    active=visible
    wrap.hidden=!visible;tags.hidden=!visible
    for(const p of panels)p.visible=!visible||showCape
    if(!visible)return
    pick(-1)
    inspectionPose(h)
    for(let n=0;n<70;n++)cape(1.34,1/60,0,0,0)
  }
  function render(){
    if(!active||!dirty)return
    dirty=false
    const top=document.querySelector('header')!.getBoundingClientRect().bottom+8
    const bottom=innerHeight-wrap.getBoundingClientRect().top+8
    const columns=selected>=0?1:innerWidth/innerHeight<.69?2:3
    const rows=selected>=0?1:6/columns
    const width=innerWidth/columns,height=(innerHeight-top-bottom)/rows
    tags.hidden=selected!==-1
    tags.style.top=top+'px';tags.style.bottom=bottom+'px'
    tags.style.gridTemplateColumns='repeat('+columns+',1fr)'
    renderer.autoClear=false
    renderer.clear()
    renderer.setScissorTest(true)
    for(let i=0;i<6;i++){
      if(selected!==-1&&i!==selected)continue
      const k=selected<0?i:0
      const x=width*(k%columns),y=bottom+height*(rows-1-Math.floor(k/columns))
      renderer.setViewport(x,y,width,height)
      renderer.setScissor(x,y,width,height)
      const depth=i>=4
      const neededWidth=showCape?2.25:1.18
      const size=Math.max(depth?(showCape?1.36:.72):2.159,neededWidth*height/width)
      camera.top=size/2;camera.bottom=-camera.top
      camera.right=camera.top*width/height;camera.left=-camera.right
      const aim=new T.Vector3(0,-.072,depth&&showCape?-.23:0)
      camera.position.set(...directions[i] as [number,number,number]).multiplyScalar(9).add(aim)
      camera.up.set(0,depth?0:1,i===4?-1:i===5?1:0)
      camera.lookAt(aim);camera.updateProjectionMatrix()
      renderer.render(scene,camera)
    }
    renderer.setScissorTest(false)
    renderer.setViewport(0,0,innerWidth,innerHeight)
    renderer.autoClear=true
  }
  addEventListener('resize',()=>dirty=true)
  return {setup,render,pick}
}
