import * as T from 'three'
import {Batch,landscape,randomSequence,uploadPrefix,v} from './cityArt'
import type {Part} from './cityArt'
import {cityLight} from './cityLight'
import {group} from './ink'
import {terrain,ground,roads,streetcar} from './sfMap'
import {architecture,replaced} from './landmarks'
import {piers,replacedByPiers} from './sfPiers'
import {details,replacedByDetails} from './sfDetails'
import {cityMeshes,finish,stories} from './cityMesh'
import {buildingInfo,building,buildingCount} from './sfBuildings'
import {frameAxes,frameFor,drop,type Frame} from './fracture'
import {floorPlan,interiorMesh} from './interiors'
import {looseFurniture} from './furniture'
import {detachedPanels,roomFaces} from './panels'
import {destructionFx,breachEdges} from './destructionFx'
import {covers,contacts,surfaceHit,section} from './buildingContacts'
import {bridges,type BridgePart} from './sfBridges'
import type {FlightSound} from './gameAudio'

type Type='Building'|'Bridge span'|'Train'|'Bus'|'Truck'|'Car'|'Ferry'
type Block={batch:Batch,id:number,p:T.Vector3,size:T.Vector3,color:number,alive:boolean,box:T.Box3}
export type Obstacle={
  survey?:number,name:Type,p:T.Vector3,half:T.Vector3,bounds:T.Box3,alive:boolean,parts:Part[],label:string,
  blocks:Block[],damage:number,collapse:number,levels:number,velocity:T.Vector3,heading:number,derail:number
}
type Fragment={p:T.Vector3,s:T.Vector3,color:number,spin:number,vel:T.Vector3,age:number,max:number,turn:number}
type Lane={points:number[],dist:number[],length:number,bridge?:Obstacle[],height?:number}
type Rider={height?:number,route:Lane,o:Obstacle,start:number,offset:number,speed:number,base:number}

export function district(scene:T.Scene,sound?:Pick<FlightSound,'hit'>){
  const root=group(scene,'San Francisco')
  const light=cityLight()
  landscape(root);terrain(root,light)
  const traffic=new Batch(root,light,9600),rubble=new Batch(root,light,1850)
  const wheels=new Batch(root,light,6144,false,new T.CylinderGeometry(.5,.5,1,14).rotateZ(Math.PI/2))
  const ruins=new Batch(root,light,12288)
  const buildings:Obstacle[]=[],vehicles:Obstacle[]=[],viaduct:Obstacle[]=[],riders:Rider[]=[]
  const fx=destructionFx(root,light,landing)
  const panels=detachedPanels(root,light,landing,fx.deposit)
  const furniture=looseFurniture(root,light,landing)
  const edges=new Batch(root,light,12500)
  edges.mesh.name='Breach debris'
  const frames=new Map<Obstacle,{f:Frame,view:ReturnType<typeof fabric.expose>,tint:number,glazed:boolean}>()
  type FallingTower={motion:ReturnType<typeof drop>,front:number,lower:number}
  const drops=new Map<Obstacle,FallingTower>()
  let edgesDirty=false
  let recentCollapse:Obstacle|undefined
  const cells=new Map<number,Obstacle[]>()
  const debris:Fragment[]=[]
  const rand=randomSequence(45218)
  const stats={buildings:0,spans:0,vehicles:0,damage:0}
  const paints=[0xffbc30,0xeeeeef,0xd13242,0x25579d,0xd6dce6,0x29374d,0xb1b8bd,0x2a2d30,0xeae8df,0x303339,0xa9adb0,0x8e9399,0x315367]
  let worldTime=0,breaks=0
  const next=(a:number[])=>a[Math.floor(rand()*a.length)]
  function obstacle(name:Type,p:T.Vector3,half:T.Vector3):Obstacle{
    const bounds=new T.Box3(p.clone().sub(half),p.clone().add(half))
    return {name,p,half,bounds,alive:true,label:name,velocity:v(),heading:0,derail:-1,parts:[],blocks:[],damage:0,collapse:-1,levels:1}
  }
  const rotation=new T.Matrix4(),cube=new T.Box3(v(-.5,-.5,-.5),v(.5,.5,.5))
  // Partition destructible landmarks and bridge spans once. Each piece
  // keeps its own local slot for collision, detachment and restoration.
  const batches:Batch[]=[],currentBatch=new Map<number,Batch>()
  function add(o:Obstacle,part:BridgePart){
    const [x,y,z,w,h,d,color]=part
    const key=Math.floor(x/144)+64*Math.floor(z/144)
    let batch=currentBatch.get(key)
    if(!batch||batch.count===768){
      batch=new Batch(root,light,768,true,undefined,batches[0]?.mesh.material)
      currentBatch.set(key,batch);batches.push(batch)
      batch.mesh.boundingBox=new T.Box3()
    }
    const id=batch.put(...part)
    batch.mesh.getMatrixAt(id,rotation)
    const box=cube.clone().applyMatrix4(rotation)
    batch.mesh.boundingBox!.union(box)
    o.blocks.push({batch,id,p:v(x,y,z),size:v(w,h,d),color,alive:true,box})
    o.bounds.union(box)
  }
  function structure(parts:BridgePart[],title?:string,deck?:T.Vector3){
    const o=obstacle(deck?'Bridge span':'Building',v(),v())
    o.bounds.makeEmpty()
    // Split long walls and shafts into contiguous, independently supported
    // spans. Retain the original local axes and avoid splitting clocks.
    for(const part of parts){
      const [x,y,z,w,h,d,tint,style,ry=0,rx=0,rz=0]=part
      if(deck||style===9||Math.max(w,h,d)<=4.6){add(o,part);continue}
      const nx=Math.ceil(w/4.6),ny=Math.ceil(h/4.6),nz=Math.ceil(d/4.6)
      const angle=new T.Euler(rx,ry,rz,'YXZ')
      for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){
        const p=v(w*((i+.5)/nx-.5),h*((j+.5)/ny-.5),d*((k+.5)/nz-.5)).applyEuler(angle)
        add(o,[p.x+x,p.y+y,p.z+z,w/nx,h/ny,d/nz,tint,style,ry,rx,rz])
      }
    }
    o.bounds.getSize(o.half).multiplyScalar(.5)
    o.bounds.getCenter(o.p)
    if(deck)o.p.copy(deck)
    o.label=title??o.name
    o.levels=Math.ceil(o.half.y*2/3.4)
    const key=Math.floor(o.p.x/80)+Math.floor(o.p.z/80)*100
    if(!cells.has(key))cells.set(key,[])
    cells.get(key)!.push(o)
    ;(deck?viaduct:buildings).push(o)
    return o
  }
  architecture(structure)
  details(structure)
  piers(structure)
  const fabric=cityMeshes(root,light,b=>replaced(b)||
    replacedByDetails(b.x,b.z,b.width,b.height)||replacedByPiers(b.x,b.z,b.width,b.height))
  // Allocate the small collision proxies once. The original contours stay
  // packed until a ray, a hit or a detailed render tile requests them.
  const idle=v(),empty:Block[]=[],parked:Part[]=[]
  for(let i=0;i<buildingCount;i++){
    if(fabric.skip[i])continue
    const b=buildingInfo(i),y=ground(b.x,b.z)
    const c=Math.abs(Math.cos(b.yaw)),s=Math.abs(Math.sin(b.yaw))
    const half=v((b.width*c+b.depth*s)*.5,b.height*.5,(b.width*s+b.depth*c)*.5)
    if(b.name==='Salesforce Tower')half.x=half.z=8.02
    if(b.name==='Transamerica Pyramid')half.x=half.z=8.81
    const p=v(b.x,y+half.y,b.z)
    const bounds=new T.Box3(p.clone().sub(half),p.clone().add(half))
    const o:Obstacle={name:'Building',p,half,bounds,alive:true,label:b.name||'Building',
      survey:i,velocity:idle,heading:b.yaw,derail:-1,parts:parked,blocks:empty,damage:0,collapse:-1,levels:stories(b)}
    buildings.push(o)
    const key=Math.floor(b.x/80)+Math.floor(b.z/80)*100
    if(!cells.has(key))cells.set(key,[])
    cells.get(key)!.push(o)
  }
  function clearance(x:number,z:number){
    let roof=ground(x,z)
    nearby(x,z,95,o=>{
      if(!o.alive||o.bounds.max.y<=roof||Math.abs(o.p.x-x)>o.half.x+1.5||Math.abs(o.p.z-z)>o.half.z+1.5)return
      if(o.survey===undefined||covers(building(o.survey).rings,x,z,1.5))roof=o.bounds.max.y
    })
    return roof
  }
  function lane(points:number[]):Lane{
    let length=0
    const dist=[0]
    for(let i=3;i<points.length;i+=2){
      length+=Math.hypot(points[i]-points[i-2],points[i+1]-points[i-1])
      dist.push(length)
    }
    return {points,dist,length}
  }
  const crossings=bridges().map(b=>{
    const route=lane([12,...b.start,...b.end])
    route.height=b.height
    route.bridge=b.spans.map((parts,i)=>{
      const t=(i+.5)/b.spans.length
      return structure(parts,b.name,v(T.MathUtils.lerp(b.start[0],b.end[0],t),b.height-.34,T.MathUtils.lerp(b.start[1],b.end[1],t)))
    })
    return route
  })
  currentBatch.clear()
  for(const batch of batches){
    const bounds=batch.mesh.boundingBox!
    bounds.min.y=Math.min(bounds.min.y,0)
    batch.mesh.boundingSphere=bounds.expandByScalar(5).getBoundingSphere(new T.Sphere())
    batch.mesh.frustumCulled=true
    batch.mesh.name='Landmark structures'
    batch.finish()
  }
  function nearby(x:number,z:number,r:number,visit:(o:Obstacle)=>void){
    for(let i=Math.floor((x-r)/80);i<=Math.floor((x+r)/80);i++)
      for(let j=Math.floor((z-r)/80);j<=Math.floor((z+r)/80);j++)cells.get(i+j*100)?.forEach(visit)
  }
  // The chase camera can cut through an intact wall. Load only the plans
  // intersecting its sightline, without creating a destruction grid for them.
  const cutaways=new Map<Obstacle,ReturnType<typeof interiorMesh>>()
  const sight=new T.Ray(),center=v(),entryPoint=v(),box=new T.Box3()
  function clearInterior(o:Obstacle){
    const mesh=cutaways.get(o)
    if(!mesh)return
    root.remove(mesh)
    mesh.geometry.dispose();mesh.material.dispose()
    cutaways.delete(o)
  }
  function updateInteriors(eye:T.Vector3,player:T.Vector3){
    sight.origin.copy(eye)
    sight.direction.subVectors(player,eye)
    const reach=sight.direction.length()*1.07
    sight.direction.normalize()
    sight.at(reach*.5,center)
    for(const mesh of cutaways.values())mesh.visible=false
    // Survey rectangles have a maximum half-diagonal of 45 map units.
    nearby(center.x,center.z,46+reach*.5,o=>{
      if(!o.alive||o.survey===undefined||frames.has(o))return
      if(Math.abs(o.p.y-center.y)>o.half.y+reach*.5+.56||Math.abs(o.p.x-center.x)>o.half.x+reach*.5+.56||
          Math.abs(o.p.z-center.z)>o.half.z+reach*.5+.56)return
      box.copy(o.bounds).expandByScalar(.56)
      if(!box.containsPoint(eye)&&(!sight.intersectBox(box,entryPoint)||eye.distanceToSquared(entryPoint)>reach*reach))return
      let mesh=cutaways.get(o)
      if(!mesh){
        const axes=frameAxes(building(o.survey),o.bounds.min.y,o.levels)
        mesh=interiorMesh(axes,floorPlan(axes),light.uniforms)
        root.add(mesh);cutaways.set(o,mesh)
      }
      mesh.visible=true
    })
    for(const [o,mesh] of cutaways)if(!mesh.visible)clearInterior(o)
  }
  // A local roof index is built only under falling debris. Cache candidates,
  // then check the current standing height and the actual polygon at landing.
  const roofs=new Map<number,Obstacle[]>()
  const surface={height:0,roof:-1},atRoof=v(),down=v(0,-1,0)
  function landing(p:T.Vector3,previousBottom:number,half:number,speed:number){
    const {x,y,z}=p,ix=Math.floor(x/10),iz=Math.floor(z/10),key=ix*1024+iz
    let list=roofs.get(key)
    if(!list){
      if(roofs.size>=1024)roofs.clear()
      const candidates:Obstacle[]=[]
      nearby(ix*10+5,iz*10+5,94,o=>{
        if(o.survey!==undefined&&Math.abs(o.p.x-ix*10-5)<=o.half.x+5&&Math.abs(o.p.z-iz*10-5)<=o.half.z+5)candidates.push(o)
      })
      roofs.set(key,candidates);list=candidates
    }
    surface.height=ground(x,z);surface.roof=-1
    for(const o of list){
      const top=o.bounds.max.y
      if(!o.alive||o.collapse>=0||top<y-half||top>previousBottom+.003||top<=surface.height)continue
      if(Math.abs(x-o.p.x)>o.half.x||Math.abs(z-o.p.z)>o.half.z)continue
      const frame=frames.get(o)?.f
      if(frame&&!frame.solid(atRoof.set(x,top,z)))continue
      if(!section(frame?.b??building(o.survey!),x,z,top-o.bounds.min.y))continue
      surface.height=top;surface.roof=o.survey!
    }
    if(speed>5&&surface.roof===-1&&y<surface.height+1.48){
      for(const o of trafficNear(p)){
        if(!o.alive||Math.abs(o.p.x-x)>o.half.x+.3||Math.abs(o.p.z-z)>o.half.z+.3)continue
        if(y-half>o.bounds.max.y||previousBottom<o.bounds.min.y)continue
        wreck(o,down,Math.min(6,speed*.38));breaks++;break
      }
    }
    return surface
  }
  function pickFacade(o:Obstacle,ray:T.Ray){
    return surfaceHit(o.survey!,ray,o.bounds.min.y,o.bounds.max.y,frames.get(o)?.f.solid)
  }
  function inside(o:Obstacle,p:T.Vector3,margin=0){
    if(o.survey===undefined||p.y>o.bounds.max.y+margin||p.y<o.bounds.min.y-margin)return false
    return section(frames.get(o)?.f.b??building(o.survey),p.x,p.z,p.y-o.bounds.min.y,margin)
  }
  function damageFacade(o:Obstacle,pt:T.Vector3,touch:number,r:number,dir:T.Vector3,power:number,passing:boolean,flightSpeed:number){
    if(!contacts(o.survey!,pt,touch,o.p.y,o.half.y))return false
    let state=frames.get(o)
    if(!state){
      clearInterior(o)
      const b=building(o.survey!),f=frameFor(b,o.bounds.min.y,o.levels)
      const {tint,style}=finish(b)
      state={f,tint,glazed:style===1||b.name==='Salesforce Tower'||style===7,view:fabric.expose(f)}
      frames.set(o,state)
    }
    const {f,view,tint,glazed}=state
    const cuts=f.cut(pt,touch,r,touch<r?dir:undefined)
    if(!cuts.length)return false
    const faces=view.panels(cuts)
    sound?.hit(faces.length?'facade':'interior',power)
    const rooms=roomFaces(f,cuts,pt,view.plan)
    furniture.eject(f,view.plan,cuts,pt,dir,flightSpeed,power)
    if(rooms.length)panels.eject(rooms,pt,dir,power*.8,r,f,flightSpeed)
    panels.eject(faces,pt,dir,power,r,f,flightSpeed)
    if(faces.length)view.bend(pt,dir,r,power,worldTime)
    fx.impact(f,cuts,pt,dir,power,tint,glazed,faces.length>0,flightSpeed>2)
    view.sync(pt,r);edgesDirty=true
    o.damage+=cuts.length;stats.damage+=cuts.length*4
    if(!passing)finishPass(o,pt,dir)
    return true
  }
  function finishPass(o:Obstacle,pt:T.Vector3,dir:T.Vector3){
    const state=frames.get(o)
    if(!state||o.collapse>=0)return
    const {f}=state,split=f.failure()
    if(split>=0){
      if(!recentCollapse||recentCollapse.half.y<o.half.y)recentCollapse=o
      fx.clearRoof(f.b.id)
      drops.set(o,{motion:drop(f,split,pt,dir),front:split,lower:split})
      o.collapse=worldTime
      sound?.hit('collapse')
      dirty=true
      stats.buildings++;stats.damage+=750+(f.top-split)*105
    }
  }
  function updateCollapse(entry:FallingTower,o:Obstacle){
    const {motion}=entry
    const {f,view,tint}=frames.get(o)!
    const {plane,matrix,fall,done}=motion.at(worldTime-o.collapse)
    const {split,stop}=motion
    view.move(split,plane,matrix)
    const front=Math.min(f.top,Math.floor((plane+fall-f.base)/f.dy+.0001))
    const lower=Math.max(stop,Math.ceil((plane-f.base)/f.dy-.0001))
    if(front>entry.front||lower<entry.lower){
      const row=Math.min(f.top-1,Math.max(0,lower<entry.lower?lower:front-1))
      // Peel strips off the remaining facade as the crush front reaches
      // each story, retaining the original windows and cladding.
      if(lower<entry.lower){
        const strip:number[]=[]
        for(let i=row*f.n;i<(row+1)*f.n;i++)if(f.cells[i]===1)strip.push(i)
        if(strip.length){
          const skins=view.panels(strip,128)
          const spacing=Math.max(1,Math.floor(skins.length/9))
          const shed=skins.filter((_,i)=>i%spacing===row%spacing).slice(0,10)
          panels.eject(shed,v(f.b.x,plane,f.b.z),down,5.1,Math.max(f.w,f.d))
        }
      }
      fx.crush(f,row,plane,tint,false)
      entry.front=front;entry.lower=lower
      edgesDirty=true
    }
    if(!done)return
    fx.crush(f,stop,plane,tint,true)
    // A tower can finish falling after the player has traveled across the map.
    if(o.bounds.distanceToPoint(light.pilot)<80)sound?.hit('landing')
    f.trim(stop);view.sync()
    o.bounds.max.y=plane;o.alive=stop>0
    if(o.alive)o.collapse=-1
    else{view.dispose();frames.delete(o)}
    drops.delete(o);edgesDirty=dirty=true
  }
  function collapseView(o:Obstacle){
    const motion=drops.get(o)?.motion
    if(!motion)return
    const start=o.collapse,roof=o.bounds.max.y
    return {duration:motion.duration,centerY(){
      const {plane,fall}=motion.at(worldTime-start)
      return plane+Math.min(9,(roof-fall-plane)*.34)
    }}
  }
  let edgesFull=false
  const edgeOrigin=v()
  function updateEdges(eye:T.Vector3){
    // Quotas only affect rubble. Give the closest broken concrete priority
    // when the player leaves a heavily damaged block or returns to it.
    edgeOrigin.copy(eye);edgesFull=false
    edges.count=0
    const ordered=Array.from(frames).sort(([a],[b])=>a.bounds.distanceToPoint(eye)-b.bounds.distanceToPoint(eye))
    for(const [o,{f}] of ordered){
      const motion=drops.get(o)?.motion
      const plane=motion?motion.at(worldTime-o.collapse).plane:o.bounds.max.y
      if(!breachEdges(f,edges,plane)){edgesFull=true;break}
    }
    edges.finish();edgesDirty=false
  }
  function motor(name:Type,parts:Part[],half:T.Vector3){
    const sx=(name==='Ferry'?1.72:1)/3.8
    const sz=(name==='Ferry'?1.91:name==='Train'?1.49:name==='Bus'?1.47:1)/3.8
    half.multiply(v(sx,sx,sz))
    for(const p of parts){
      p[0]*=sx;p[1]*=sx;p[2]*=sz;p[3]*=sx;p[4]*=sx;p[5]*=sz
      if(p[6]===0x16314b||p[6]===0x173751)p[7]=5
    }
    const o=obstacle(name,v(),half)
    o.parts=parts;vehicles.push(o);return o
  }
  const glass=0x16314b,tyre=0x162031
  function car(name:'Car'|'Bus'|'Truck'){
    const bus=name==='Bus',lorry=name==='Truck'
    const w=bus?2.38:lorry?2.232:1.737,d=bus?7.68:lorry?6.641:3.887,h=bus?3.039:lorry?2.93:1.432
    const paint=bus?0xc43c37:next(paints)
    const body:Part[]=[[0,.6-h/2,0,w,.68,d,paint],[0,.525-h/2,d*.496,w*.94,.237,.172,0x8396a3]]
    if(bus){
      body.push([0,.311,0,w*.991,1.936,d*.987,0xe4e1dc],[0,.462,0,w,1.201,d,glass],[0,1.254,0,w+.02,.294,d,0xf6f5ef])
      for(let i=-3;i<=3;i++)body.push([0,.442,i*1.15,w+.043,1.211,.124,0xcacdd1])
    }else if(lorry){
      body.push([0,.36,-1.062,w,2.17,d-2.16,0xeaebe5],[0,-.125,2.13,w*.962,1.389,2.17,paint],
        [0,.54,2.187,w*.937,.79,2.02,glass],[0,.976,2.187,w,.168,2.034,paint],
        [0,.641,-1.15,w+.026,.305,4.273,paint])
    }else{
      body.push([0,.369,-.267,w*.836,.627,2.21,glass],[0,.691,-.281,w*.86,.098,1.738,paint],
        [0,.37,-.347,w*.866,.597,.121,paint],[0,-.058,d*.505,w*.52,.214,.052,tyre])
    }
    for(const s of [-1,1]){
      body.push([s*w*.359,.777-h/2,d*.5,.35,.151,.058,0xfff3c7,-1],[s*w*.346,.74-h/2,-d*.5,.377,.17,.074,0xff4031,-1])
      for(const r of [-1,1])body.push([s*w*.447,.34-h/2,r*d*.31,.306,.66,.684,tyre,7],[s*w*.532,.335-h/2,r*d*.31,.062,.374,.385,0x9bacbc,6])
    }
    if(name==='Car'){
      for(const k of [-1,1])body.push([k*w*.513,.166,.607,.16,.116,.24,paint],
        [k*w*.501,-.088,-.472,.033,.068,.22,0x98a1a3])
      body.push([0,-.101,-d*.511,.391,.194,.031,0xfdf9ec],[0,-.137,d*.52,.363,.165,.027,0xf5ebd5])
    }
    return motor(name,body,v(w/2,h/2,d/2))
  }
  function train(n:number){
    const end=n===0||n===4
    const body:Part[]=[[0,-.17,0,2.685,2.364,9.85,0xeff4f1],[0,-.568,0,2.703,.563,9.87,0xc04238],
      [0,.374,0,2.708,1.134,9.899,0x173751],[0,1.142,0,2.69,.36,9.898,0xd4d3cf],
      [0,1.36,-.183,1.574,.217,5.967,0x647786],[0,-1.174,0,1.956,.537,10.31,0x293746]]
    for(let i=-3;i<=3;i++)body.push([0,.38,i*1.286,2.73,1.154,.088,0x7ba2ab])
    for(const i of [-1,1]){
      body.push([0,.074,i*3.27,2.751,2.124,1.06,0xffb633],[0,.375,i*3.27,2.77,1.05,.72,glass])
      if(end)body.push([i*.828,-.35,n===0?4.952:-4.952,.54,.183,.117,0xfff89a,-1])
    }
    for(const i of [-1,1]){
      body.push([0,-1.25,i*3.25,2.585,.629,1.623,tyre],
        [0,-1.068,i*3.25,2.617,.091,1.767,0x919fa9],
        [0,.096,i*3.27,2.8,2.088,.045,0x814912],
        [0,.111,i*4.936,2.579,2.344,.038,0x163243])
    }
    body.push([0,-.084,0,2.744,.062,9.73,0x283b56],[0,.977,0,2.743,.064,9.763,0xbffeee])
    return motor('Train',body,v(1.37,1.55,4.97))
  }
  // Group road routes by their complete bounds. Outside the local grid,
  // distance along the route is implicit in the simulation clock. A car
  // returns to its exact position even after a teleport or a route wrap.
  const trafficBins=new Map<number,Rider[]>(),throughTraffic:Rider[]=[]
  const trafficOrigin=v(Infinity,0,Infinity)
  let localRoutes:Rider[]=[]
  const neighbors:Obstacle[]=[],neighborCenter=v(Infinity,0,Infinity)
  function focusTraffic(eye:T.Vector3){
    if(Math.abs(eye.x-trafficOrigin.x)<35&&Math.abs(eye.z-trafficOrigin.z)<35)return
    trafficOrigin.copy(eye)
    const routes=new Set(throughTraffic)
    for(let i=Math.floor((eye.x-242)/128);i<=Math.floor((eye.x+242)/128);i++)
      for(let j=Math.floor((eye.z-242)/128);j<=Math.floor((eye.z+242)/128);j++){
        const bin=trafficBins.get(i+64*j)
        if(bin)for(const r of bin)routes.add(r)
      }
    localRoutes=Array.from(routes)
  }
  function syncTraffic(){
    for(const r of riders)if(r.o.alive&&r.o.derail<0)drive(r,0)
  }
  function ride(o:Obstacle,route:Lane,offset:number,start:number,speed:number,height?:number){
    const rider={height,o,route,offset,start,speed,base:o.half.y}
    riders.push(rider)
    // Failed spans keep dropping vehicles even if the player has flown away.
    if(route.bridge||o.name==='Ferry'||o.name==='Train'){throughTraffic.push(rider);return}
    const path=route.points
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
    for(let i=1;i<path.length;i+=2){
      x0=Math.min(x0,path[i]);x1=Math.max(x1,path[i])
      z0=Math.min(z0,path[i+1]);z1=Math.max(z1,path[i+1])
    }
    for(let i=Math.floor(x0/128);i<=Math.floor(x1/128);i++)
      for(let j=Math.floor(z0/128);j<=Math.floor(z1/128);j++){
        const key=i+64*j
        if(!trafficBins.has(key))trafficBins.set(key,[])
        trafficBins.get(key)!.push(rider)
      }
  }
  for(const route of crossings){
    const golden=route===crossings[0],nCars=golden?36:38
    const lanes=golden?[.417,1.25,2.083]:[-2.104,-1.052,0,1.052,2.104]
    for(const sign of [-1,1])for(const [i,strip] of lanes.entries())for(let n=0;n<nCars;n++){
      const name=n%19===1?'Bus':n%9===2?'Truck':'Car'
      const deck=route.height!-(!golden&&sign===1?2.31:0)
      ride(car(name),route,-sign*strip,(n+rand()*.73)*route.length/nCars,sign*(7.24-i*.39),deck)
    }
  }
  for(const path of roads){
    if(path[0]<4.3||path.length<5)continue
    const route=lane(path)
    if(route.length<115)continue
    for(let i=0;i<Math.ceil(route.length/137);i++){
      const dir=rand()<.5?-1:1
      const name=path[0]<6?'Car':rand()<.32?'Bus':rand()<.3?'Truck':'Car'
      ride(car(name),route,-dir*path[0]*.244,rand()*route.length,dir*(2.47+rand()*1.69))
    }
  }
  const tramline=lane(streetcar)
  for(let i=0;i<10;i++)for(let n=0;n<3;n++)ride(train(n),tramline,0,i*tramline.length/10+n*4.08,4.31)
  for(const path of [[10,1270,-1190,1770,-596],[10,1410,-872,898,-1494],[10,1303,-1209,-557,-1386],[10,-955,-1439,-345,-1515]]){
    const route=lane(path)
    for(let i=0;i<3;i++){
      const boat=motor('Ferry',[[0,-1.85,0,6.2,2.61,18.73,0x183858],[0,-.61,0,6.27,.64,18.94,0xe95024],
        [0,.53,0,5.91,1.95,15.32,0xfef6ee],[0,.64,0,5.97,1,15.4,glass],[0,1.69,0,6.1,.43,16.27,0xf8d7ae],
        [0,2.41,2,3.64,1.14,7.64,0x36638a],[0,3.11,2,4.12,.23,8.1,0xf2f4f2],[0,4,1,.22,1.86,.22,0xf03b24]],v(3.1,2.11,9.41))
      ride(boat,route,0,i*route.length/3,5.75)
    }
  }
  const objects=[...vehicles,...viaduct,...buildings]
  // Picking and target assist use the same occupied grid as collisions.
  // Unbroken bounds stay conservative as walls are removed and roofs fall.
  const sectors=Array.from(cells.values(),items=>{
    const bounds=new T.Box3()
    let bonus=0
    for(const o of items){
      bounds.union(o.bounds)
      if(o.name==='Building')bonus=Math.max(bonus,priority(o))
    }
    return {items,bounds,bonus}
  })
  function priority(o:Obstacle){
    return Math.min(2.76,.077*o.levels)+(o.survey!==undefined&&o.label!=='Building'?.64:0)
  }
  function rayCandidates(ray:T.Ray){
    syncTraffic()
    const candidates=vehicles.slice()
    for(const {items,bounds} of sectors){
      if(ray.intersectsBox(bounds))for(const o of items)candidates.push(o)
    }
    return candidates
  }
  const contact=new T.InstancedMesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 st;void main(){st=uv-.5;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;void main(){float d=max(abs(st.x),abs(st.y));
      gl_FragColor=vec4(.014,.024,.065,.56*(1.-smoothstep(.28,.5,d)));}`
  }),vehicles.length)
  contact.frustumCulled=false;root.add(contact)
  const vehicleRotation=new T.Euler(0,0,0,'YXZ'),offset=v()
  function transform(o:Obstacle){
    const tilt=Math.max(0,o.derail)
    return vehicleRotation.set(tilt*1.289-Math.atan2(o.velocity.y,Math.hypot(o.velocity.x,o.velocity.z)),o.heading+tilt*.26,tilt*.372,'YXZ')
  }
  function wreckage(o:Obstacle){
    const rail=o.name==='Bridge span',train=o.name==='Train'
    const base=ground(o.p.x,o.p.z);if(ruins.count>12262||base<.05)return
    const count=rail?13:train?8:3
    for(let i=0;i<count;i++){
      const tint=rail?i%5?0x8b939d:0x425263:o.parts[Math.floor(rand()*o.parts.length)][6]
      ruins.put(o.p.x+(rand()-.5)*o.half.x*1.86,base+.09+rand()*.24,o.p.z+(rand()-.5)*o.half.z*1.9,
        .37+rand()*(rail?1.95:1.06),.147+rand()*.342,.27+rand()*.544,tint,0,rand()*3,rand()*.83,rand()*.41)
    }
    ruins.finish()
  }
  function spawn(p:T.Vector3,size:T.Vector3,color:number,push:T.Vector3,impact:number){
    if(debris.length>=1460)debris.shift()
    const spin=rand()*6.283
    const vel=v((rand()-.5)*10,2.61+rand()*5.98,(rand()-.5)*10).addScaledVector(push,impact*(.2+rand()*.72))
    debris.push({p:p.clone(),s:size,color,spin,vel,age:0,max:1.751+rand()*1.276,turn:(rand()-.5)*8.2})
  }
  const scale=v()
  function shatter(b:Block,push:T.Vector3,force:number){
    if(!b.alive)return
    b.alive=false;if(b.id>=0)b.batch.remove(b.id)
    const n=b.size.x*b.size.y*b.size.z>21?5:2
    for(let i=0;i<n;i++){
      const s=(.146+rand()*.281)
      const pos=b.p.clone().add(v(rand()-.5,rand()-.5,rand()-.5).multiply(b.size))
      const dim=b.size.clone().multiplyScalar(s).min(scale.set(2.716,1.404,2.716))
      spawn(pos,dim,rand()<.58?b.color:rand()<.5?0x626e77:0x224357,push,force)
    }
  }
  function wreck(o:Obstacle,dir:T.Vector3,force:number){
    if(!o.alive)return
    o.alive=false
    const rotation=transform(o)
    for(const part of o.parts){
      const [x,y,z,w,h,d,tint]=part
      const dim=v(w,h,d).min(scale.set(2.645,1.443,3.269))
      const p=v(x,y,z).applyEuler(rotation).add(o.p)
      spawn(p,dim,tint,dir,force)
    }
    wreckage(o)
    stats.vehicles++;stats.damage+=o.name==='Train'?460:o.name==='Car'?135:280
  }
  // Assemble a contact graph lazily for hand-built sites. Keep authored
  // decorative pieces that never touched the main structure independent.
  function supporting(o:Obstacle){
    const neighbors=new Map<Block,Block[]>(),roots:Block[]=[]
    const bins=new Map<number,Block[]>()
    for(const b of o.blocks){
      const box=b.box.clone().expandByScalar(.115)
      const adjacent:Block[]=[],seen=new Set<Block>()
      for(let x=Math.floor(box.min.x/4);x<=Math.floor(box.max.x/4);x++)
      for(let z=Math.floor(box.min.z/4);z<=Math.floor(box.max.z/4);z++){
        const key=2048*x+z,list=bins.get(key)??[]
        for(const a of list){
          if(seen.has(a)||!box.intersectsBox(a.box))continue
          seen.add(a);adjacent.push(a);neighbors.get(a)!.push(b)
        }
        list.push(b);bins.set(key,list)
      }
      neighbors.set(b,adjacent)
      if(box.min.y<=Math.max(o.bounds.min.y,ground(b.p.x,b.p.z))+.24)roots.push(b)
    }
    function connected(){
      const stack=roots.filter(b=>b.alive),supported=new Set(stack)
      while(stack.length)for(const a of neighbors.get(stack.pop()!)!){
        if(a.alive&&!supported.has(a)){supported.add(a);stack.push(a)}
      }
      return supported
    }
    const initial=connected()
    return ()=>{
      const standing=connected()
      return o.blocks.filter(b=>b.alive&&initial.has(b)&&!standing.has(b))
    }
  }
  const links=new Map<Obstacle,ReturnType<typeof supporting>>()
  type FallingPart={start:number,dir:T.Vector3,original:T.Matrix4}
  const falling=new Map<Block,FallingPart>()
  const rotated=new T.Quaternion(),local=v(),moved=new T.Matrix4()
  function touches(b:Block,p:T.Vector3,r:number){
    if(!b.alive||b.box.distanceToPoint(p)>r)return false
    b.batch.mesh.getMatrixAt(b.id,rotation)
    rotated.setFromRotationMatrix(moved.extractRotation(rotation)).invert()
    local.subVectors(p,b.p).applyQuaternion(rotated)
    return Math.max(0,Math.abs(local.x)-.5*b.size.x)**2+
      Math.max(0,Math.abs(local.y)-.5*b.size.y)**2+Math.max(0,Math.abs(local.z)-.5*b.size.z)**2<=r*r
  }
  function breakParts(o:Obstacle,pt:T.Vector3,r:number,power:number){
    if(!links.has(o))links.set(o,supporting(o))
    let cut=0
    for(const b of o.blocks){
      if(!touches(b,pt,r))continue
      b.alive=false;b.batch.remove(b.id)
      if(cut<24)fx.burst(b.p,blastDir,power,5,b.color,false)
      cut++
    }
    if(!cut)return
    sound?.hit('facade',power)
    const loose=links.get(o)!()
    for(const b of loose){
      const original=new T.Matrix4()
      b.batch.mesh.getMatrixAt(b.id,original)
      b.alive=false;falling.set(b,{start:worldTime,dir:blastDir.clone(),original})
    }
    fx.plume(pt,blastDir,1.26+Math.min(2,cut*.1))
    dirty=true
    o.damage+=cut+loose.length
    stats.damage+=cut*25+loose.length*9
    if(!o.blocks.some(b=>b.alive)){
      o.alive=false;o.collapse=worldTime;stats.buildings++;stats.damage+=750
      sound?.hit('collapse')
    }
  }
  function fallPart({start,dir,original}:FallingPart,b:Block){
    const t=worldTime-start,dy=t*(.4+2.18*t)
    const p=local.copy(b.p).addScaledVector(dir,Math.min(2,t)*.72)
    p.y=b.p.y-dy
    const floor=ground(p.x,p.z)
    if(b.box.min.y-dy<=floor){
      falling.delete(b)
      b.batch.mesh.setMatrixAt(b.id,original);b.batch.remove(b.id)
      p.y=floor+.14
      fx.burst(p,down,5,3,b.color,false)
      if(b.size.lengthSq()>2)fx.plume(p,dir,1.6)
      if(floor>.01)fx.deposit(p,Math.min(2,b.size.x),.31,Math.min(2,b.size.z),b.color)
      return
    }
    moved.makeRotationZ(t*(.22+.12*dir.x)).multiply(original).setPosition(p)
    b.batch.mesh.setMatrixAt(b.id,moved);b.batch.mesh.instanceMatrix.needsUpdate=true
  }
  const blastDir=v()
  const dustBursts:{pos:T.Vector3,age:number,power:number}[]=[]
  const pulse=(pos:T.Vector3,power:number)=>{
    if(dustBursts.length>28)dustBursts.shift()
    dustBursts.push({pos:pos.clone(),age:0,power})
  }
  // The pilot can perform dozens of substeps in one frame. Keep the
  // precise collision tests local, including vehicles just outside the view.
  function trafficNear(p:T.Vector3,r=0){
    return Math.abs(p.x-neighborCenter.x)+r<48&&Math.abs(p.z-neighborCenter.z)+r<48?neighbors:vehicles
  }
  function strike(pt:T.Vector3,r:number,direction:T.Vector3,power:number,focus?:Obstacle,touch=r,passing?:Obstacle){
    let hits=0
    // Targeted flight slows to 19–24 units/s on entry. The much higher
    // approach speed would throw the furniture through the unbroken exit.
    const flightSpeed=touch<r?Math.min(passing?24:95,direction.length()):0
    recentCollapse=undefined
    blastDir.copy(direction).normalize()
    if(!focus)for(const o of trafficNear(pt,touch)){
      if(!o.alive||Math.abs(o.p.x-pt.x)>touch+11||o.bounds.distanceToPoint(pt)>touch)continue
      const launch=o.velocity.clone().multiplyScalar(.04).add(blastDir)
      wreck(o,launch,power);pulse(o.p,1.71);hits++
      sound?.hit('vehicle',power)
    }
    const contact=(o:Obstacle)=>{
      if(!o.alive||o.collapse>=0||pt.x<o.bounds.min.x-touch||pt.x>o.bounds.max.x+touch||o.bounds.distanceToPoint(pt)>touch)return
      if(o.survey!==undefined){
        // The shadow atlas uses roof bounds. A hole through the wall
        // leaves that silhouette unchanged until the structure collapses.
        if(damageFacade(o,pt,touch,r,blastDir,power,o===passing,flightSpeed))hits++
        return
      }
      if(!o.blocks.some(b=>touches(b,pt,touch)))return
      if(o.name==='Bridge span'){
        wreckage(o)
        dirty=true;o.alive=false;stats.spans++;stats.damage+=650
        sound?.hit('bridge',power)
        for(const b of o.blocks)shatter(b,blastDir,power)
        pulse(pt,4.68);hits++
        return
      }
      breakParts(o,pt,r,power);hits++
    }
    if(focus)contact(focus)
    else nearby(pt.x,pt.z,r+89,contact)
    if(hits)breaks++
    return hits
  }
  const ringMat=new T.MeshBasicMaterial({color:0xe6faff,transparent:true,depthWrite:false,side:T.DoubleSide})
  const ringGeo=new T.RingGeometry(.91,1,40)
  const rings=Array.from({length:30},()=>{
    const r=new T.Mesh(ringGeo,ringMat.clone())
    r.visible=false;root.add(r);return r
  })
  const cloud=new T.InstancedMesh(new T.PlaneGeometry(3,3),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;varying float seed;
      void main(){p=uv*2.-1.;seed=float(gl_InstanceID);
        gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;varying float seed;
      void main(){
        float flake=sin(9.*p.x+seed+cos(6.*p.y))*sin(11.*p.y+seed+sin(7.*p.x));
        float d=length(p)+.065*flake;
        float edge=1.-smoothstep(.16,1.,d);
        gl_FragColor=vec4(mix(vec3(.49,.47,.46),vec3(.87,.84,.78),.57+.35*p.y+.08*flake),.59*edge);
      }`
  }),450)
  cloud.frustumCulled=false;root.add(cloud)
  const ball=new T.Object3D()
  function debrisTick(dt:number,camera:T.Camera){
    rubble.count=0;cloud.count=0
    for(let i=debris.length-1;i>=0;i--){
      const b=debris[i]
      b.age+=dt
      if(b.age>b.max){debris.splice(i,1);continue}
      b.vel.y-=19.7*dt
      b.p.addScaledVector(b.vel,dt)
      const floor=ground(b.p.x,b.p.z)+b.s.y*.45
      if(b.p.y<floor&&b.vel.y<0){
        b.vel.y*=-.294;b.vel.x*=.61;b.vel.z*=.61;b.turn*=.69;b.p.y=floor
      }
      const k=Math.min(1,(b.max-b.age)*2.18)
      b.spin+=b.turn*dt
      rubble.put(b.p.x,b.p.y,b.p.z,b.s.x*k,b.s.y*k,b.s.z*k,b.color,0,b.spin,b.spin*.51,b.spin*1.26)
    }
    rubble.finish()
    for(const ring of rings)ring.visible=false
    for(let i=dustBursts.length-1;i>=0;i--){
      const puff=dustBursts[i],age=puff.age+=dt
      if(age>.89){dustBursts.splice(i,1);continue}
      const r=rings[i]
      r.visible=age<.31
      r.position.copy(puff.pos)
      r.quaternion.copy(camera.quaternion)
      r.scale.setScalar(puff.power*(.42+age*5.43))
      r.material.opacity=.623*(1-age/.314)
      for(let j=0;j<11;j++){
        const a=j*2.396,d=puff.power*(.236+age*.861),s=puff.power*(.143+(j%3)*.076)*Math.sin(Math.sqrt(age/.9)*Math.PI)
        ball.position.copy(puff.pos).add(v(Math.sin(a)*d,age*2.851+Math.sin(j*.7)*d*.62,Math.cos(a)*d))
        ball.quaternion.copy(camera.quaternion);ball.scale.set(s,s*.87,1);ball.updateMatrix();cloud.setMatrixAt(cloud.count++,ball.matrix)
      }
    }
    uploadPrefix(cloud.instanceMatrix,cloud.count)
  }
  let dirty=true
  function relight(p:T.Vector3){
    light.origin.set(p.x,p.z)
    light.clear()
    nearby(p.x,p.z,279,o=>{
      if(!o.alive||o.collapse>=0)return
      if(o.survey!==undefined)light.box(o.p.x,o.p.z,o.half.x*.87,o.half.z*.87,o.bounds.min.y,o.bounds.max.y)
      else for(const b of o.blocks)if(b.alive&&b.size.x*b.size.y*b.size.z>.7){
        light.box(b.p.x,b.p.z,(b.box.max.x-b.box.min.x)*.5,(b.box.max.z-b.box.min.z)*.5,b.box.min.y,b.box.max.y)
      }
    })
    light.upload();dirty=false
  }
  const wrap=T.MathUtils.euclideanModulo
  function drive(r:Rider,dt:number){
    const {o,route,speed,offset:laneOffset,base}=r,p=o.p
    if(o.derail>=0){
      o.derail+=dt;o.velocity.y-=2.58*dt;p.addScaledVector(o.velocity,dt)
      if(p.y<ground(p.x,p.z)+base||o.derail>5.6){
        wreck(o,v(.4,.55,.08),7);pulse(p,3.7);breaks++
        return
      }
    }else{
      const {points,dist,length,bridge,height}=route
      const t=wrap(r.start+worldTime*speed,length)
      let a=0,b=dist.length-1
      while(b-a>1){
        const m=(a+b)>>1
        if(t>=dist[m])a=m
        else b=m
      }
      const i=1+a*2,seg=Math.max(.001,dist[b]-dist[a])
      const dx=(points[i+2]-points[i])/seg,dz=(points[i+3]-points[i+1])/seg
      const x=points[i]+dx*(t-dist[a])+laneOffset*dz,z=points[i+1]+dz*(t-dist[a])-laneOffset*dx
      const y=r.height??height??(o.name==='Ferry'?0:ground(x,z))
      p.set(x,y+base+.024,z)
      const dy=height||o.name==='Ferry'?0:(ground(x+dx*1.3,z+dz*1.3)-ground(x-dx*1.3,z-dz*1.3))/2.6
      o.velocity.set(dx,dy,dz).multiplyScalar(speed)
      o.heading=Math.atan2(o.velocity.x,o.velocity.z)
      if(bridge&&!bridge[Math.floor(t/length*bridge.length)]?.alive){
        o.derail=0;o.velocity.multiplyScalar(.66)
      }
    }
    const a=Math.abs(Math.sin(o.heading)),b=Math.abs(Math.cos(o.heading))
    offset.set(a*o.half.z+b*o.half.x,o.half.y,b*o.half.z+a*o.half.x)
    o.bounds.min.copy(p).sub(offset);o.bounds.max.copy(p).add(offset)
  }
  const trafficView=new T.Frustum(),viewMatrix=new T.Matrix4(),carSphere=new T.Sphere()
  function update(dt:number,camera:T.Camera,player=camera.position){
    fabric.stream(camera,worldTime+dt)
    light.pilot.copy(player)
    updateInteriors(camera.position,player)
    if(dirty||Math.abs(light.origin.x-player.x)>75||Math.abs(light.origin.y-player.z)>75)relight(player)
    worldTime+=dt
    falling.forEach(fallPart)
    drops.forEach(updateCollapse)
    if(edgesDirty||edgesFull&&edgeOrigin.distanceToSquared(camera.position)>64)updateEdges(camera.position)
    panels.update(dt);furniture.update(dt);fx.tick(dt)
    traffic.count=0;wheels.count=0;contact.count=0
    focusTraffic(camera.position)
    trafficView.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    neighborCenter.copy(player);neighbors.length=0
    for(const r of localRoutes){
      const {o,base}=r
      if(!o.alive)continue
      drive(r,dt)
      const p=o.p,dist=camera.position.distanceToSquared(p)
      if(Math.abs(p.x-player.x)<80&&Math.abs(p.z-player.z)<80)neighbors.push(o)
      if(!o.alive||dist>(r.route.bridge||o.name==='Ferry'?820*820:195*195))continue
      carSphere.center.copy(p);carSphere.radius=o.half.z*1.9+1
      if(!trafficView.intersectsSphere(carSphere))continue
      if(dist>85*85&&dist<585*585&&traffic.count<9460){
        const w=o.half.x*2,h=o.half.y*2,d=o.half.z*2,color=o.parts[0][6]
        traffic.put(p.x,p.y-h*.23,p.z,w,h*.55,d,color,0,o.heading)
        traffic.put(p.x,p.y+h*.202,p.z,w*.91,h*.36,o.name==='Car'?d*.64:d*.97,0x122b45,0,o.heading)
        traffic.put(p.x,p.y+h*.438,p.z,w*.957,h*.139,o.name==='Car'?d*.64:d*.977,o.name==='Ferry'?0xfff5de:color,0,o.heading)
        continue
      }
      if(dist>85*85||traffic.count>9480){
        if(traffic.count<9600)traffic.put(p.x,p.y,p.z,o.half.x*2,o.half.y*2,o.half.z*2,o.parts[0][6],0,o.heading)
        continue
      }
      const angle=transform(o)
      if(o.derail<0){
        ball.position.set(p.x,p.y-base+.047,p.z);ball.rotation.set(-Math.PI/2+angle.x,o.heading,0,'YXZ')
        ball.scale.set(o.half.x*2.67,o.half.z*2.67,1);ball.updateMatrix()
        contact.setMatrixAt(contact.count++,ball.matrix)
      }
      for(const [x,y,z,w,h,d,tint,style=0] of o.parts){
        if(traffic.count>=9600)break
        offset.set(x,y,z).applyEuler(angle).add(p)
        const batch=(style===6||style===7)&&wheels.count<6144?wheels:traffic
        batch.put(offset.x,offset.y,offset.z,w,h,d,tint,style,angle.y,angle.x,angle.z)
      }
    }
    uploadPrefix(contact.instanceMatrix,contact.count)
    traffic.finish();wheels.finish();debrisTick(dt,camera)
  }
  function reset(){
    worldTime=0;fabric.reset()
    for(const o of cutaways.keys())clearInterior(o)
    dirty=true;debris.length=0;dustBursts.length=0;ruins.count=0;ruins.finish()
    for(const [b,state] of falling)b.batch.mesh.setMatrixAt(b.id,state.original)
    falling.clear();links.clear()
    drops.clear();roofs.clear();recentCollapse=undefined
    for(const {view} of frames.values())view.dispose()
    frames.clear();panels.reset();furniture.reset();fx.reset()
    edges.count=0;edges.finish();edgesDirty=edgesFull=false
    for(const o of objects){
      if(o.survey!==undefined&&o.damage)o.bounds.max.y=o.p.y+o.half.y
      o.alive=true;o.damage=0;o.collapse=-1
      for(const b of o.blocks)if(!b.alive){
        b.alive=true
        const matrices=b.batch.mesh.instanceMatrix
        matrices.array[b.id*16+13]=b.p.y
        matrices.needsUpdate=true
      }
    }
    neighborCenter.setScalar(Infinity);neighbors.length=0
    for(const r of riders){r.o.derail=-1;drive(r,0)}
    stats.buildings=stats.damage=stats.spans=stats.vehicles=breaks=0
  }
  return {root,clearance,syncTraffic,priority,rayCandidates,sectors,vehicles,objects,buildings,viaduct,stats,update,strike,inside,finishPass,reset,pulse,pickFacade,collapseView,get recentCollapse(){return recentCollapse},get breaks(){return breaks}}
}
