// Check the actual articulated model, including the deforming cloth, at 60 Hz.
import assert from 'node:assert/strict'
import * as T from 'three'
import {createServer} from 'vite'

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
try{
  const load=name=>server.ssrLoadModule('/src/'+name+'.ts')
  const {makeHero}=await load('hero'),{makeCape}=await load('cape')
  const {inspectionPose}=await load('turnaround')
  const {makeFight}=await load('fight'),{rig,controls}=await load('motion')
  const {normals,specials}=await load('moves')
  const h=makeHero(),scene=new T.Scene(),cape=makeCape(h)
  scene.add(h.root)
  const camera=new T.PerspectiveCamera(33,1,.018,360)
  const move=rig(h,cape),fight=makeFight(scene,h,cape)
  function surfaces(group){
    const result=[]
    group.traverse(o=>{if(o.isMesh&&o.name!=='contour')result.push(o)})
    return result
  }
  const arm=h.arms[0],torso=h.chest.getObjectByName('Torso')
  function width(mesh){return new T.Box3().setFromObject(mesh,true).getSize(new T.Vector3()).x}
  h.root.updateMatrixWorld(true)
  const chest=width(torso)
  const upper=width(arm.upper.getObjectByName('Upper arm'))
  const lower=width(arm.lower.getObjectByName('Forearm'))
  console.log('Neutral widths', {chest,upper,lower})
  assert(chest>.5&&chest<.55&&upper<.226&&lower<.14)
  const glove=h.arms.map(arm=>arm.hand.getObjectByName('Clenched glove'))
  assert(Math.abs(width(glove[0])-width(glove[1]))<.00001)
  assert(glove[0].scale.x*glove[1].scale.x<0)
  // The two sleeve ends must meet after both flexion and inward rotation.
  for(const a of h.arms){
    const upperArm=a.upper.getObjectByName('Upper arm').geometry.attributes.position
    const forearm=a.lower.getObjectByName('Forearm').geometry.attributes.position
    const ring=(pos,y)=>Array.from({length:pos.count},(_,i)=>i).filter(i=>Math.abs(pos.getY(i)-y)<1e-6)
    const end=ring(upperArm,a.lower.position.y),start=ring(forearm,0)
    assert(end.length>12&&end.length===start.length)
    for(const [flex,inward] of [[-.49,.228],[-1.4,0],[-2.51,0],[0,0]]){
      a.bend(flex,inward)
      a.lower.updateMatrix()
      end.forEach((j,i)=>{
        const p=new T.Vector3().fromBufferAttribute(upperArm,j)
        const q=new T.Vector3().fromBufferAttribute(forearm,start[i]).applyMatrix4(a.lower.matrix)
        assert(p.distanceTo(q)<1e-6,'sleeve gap at '+flex)
      })
    }
  }
  // Check the same neutral silhouette seen in the six-view inspector.
  inspectionPose(h)
  h.root.updateMatrixWorld(true)
  const head=new T.Box3().setFromObject(h.head,true)
  const ankle=new T.Box3().setFromObject(h.legs[0].ankle,true)
  const height=head.max.y-ankle.min.y
  const depth=joint=>(head.max.y-joint.getWorldPosition(new T.Vector3()).y)/height
  const sleeve=arm.upper.getObjectByName('Upper arm')
  const socket=arm.upper.getWorldPosition(new T.Vector3())
  let span=0
  for(let i=0;i<sleeve.geometry.attributes.position.count;i++){
    const p=new T.Vector3().fromBufferAttribute(sleeve.geometry.attributes.position,i).applyMatrix4(sleeve.matrixWorld)
    if(p.y>=socket.y)span=Math.max(span,2*p.x/height)
  }
  const wrist=depth(arm.hand),elbow=depth(arm.lower)
  const headHeight=(head.max.y-head.min.y)/height
  const moustache=width(h.head.getObjectByName('Moustache'))/(head.max.y-head.min.y)
  console.log('Front proportions',{headHeight,moustache,span,elbow,wrist})
  assert(headHeight>.127&&headHeight<.141&&moustache>.26&&moustache<.3)
  assert(span>.315&&span<.35&&elbow>.33&&elbow<.36&&wrist>.46&&wrist<.50)
  assert(arm.hand.getWorldPosition(new T.Vector3()).x<arm.lower.getWorldPosition(new T.Vector3()).x)
  const boots=h.legs.flatMap(leg=>surfaces(leg.ankle))
  const hands=h.arms.flatMap(arm=>surfaces(arm.hand))
  const cloth=h.chest.getObjectByName('Cape')
  const check=[...boots,...hands,cloth]
  let lowest=Infinity,poses=0
  const axes=new T.Vector3()
  for(const action of [...specials,...normals]){
    for(let i=0;i<=action.keys.at(-1).t*60;i++){
      fight.present(action,i/60,i/60,1/60,camera,0,0,1,1185,985,63,174)
      h.root.updateMatrixWorld(true)
      assert(camera.position.toArray().every(Number.isFinite))
      for(const mesh of check){
        if(!mesh.parent.visible||!mesh.visible)continue
        const pos=mesh.geometry.attributes.position.array,m=mesh.matrixWorld.elements
        for(let k=0;k<pos.length;k+=3){
          lowest=Math.min(lowest,pos[k]*m[1]+pos[k+1]*m[5]+pos[k+2]*m[9]+m[13])
        }
      }
      assert(lowest>=0,action.name+' hit the floor at '+i/60)
      poses++
    }
  }
  for(let i=0;i<480;i++){
    move(1/60,{...controls(),fly:i<300,boost:i>120&&i<290,punch:i>156&&i<262,turn:Math.sin(.02*i),brake:i>=300&&i<370})
    h.root.updateMatrixWorld(true)
    for(const a of h.arms){
      a.hand.getWorldPosition(axes)
      assert(axes.toArray().every(Number.isFinite)&&axes.length()<1.55)
      assert(a.hand.getObjectByName('Clenched glove').visible)
    }
  }
  console.log({poses,lowest,flightSteps:480})
}finally{await server.close()}
