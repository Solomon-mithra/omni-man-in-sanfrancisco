// Exercise Three.js geometry, flight and collisions without creating a GL context.
import assert from 'node:assert/strict'
import * as T from 'three'
import {createServer} from 'vite'
import {performance} from 'node:perf_hooks'
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
const noop=()=>{}
const nodes=new Map()
function element(){
  const el={append:noop,style:{},classList:{toggle:noop},close:noop,textContent:'',width:250,height:250}
  const ctx=new Proxy({canvas:el},{get(target,key){return target[key]??noop}})
  el.getContext=()=>ctx
  return el
}
function query(id){
  if(!nodes.has(id))nodes.set(id,element())
  return nodes.get(id)
}
try{
  const load=path=>server.ssrLoadModule('/src/'+path+'.ts')
  const {district}=await load('district')
  const {building,buildingCount}=await load('sfBuildings')
  const {covers,surfaceHit,contacts}=await load('buildingContacts')
  const {area,fractureFace,layers,roomFaces}=await load('panels')
  const {frameAxes,frameFor,drop}=await load('fracture')
  const {floorPlan}=await load('interiors')
  const {advance,entrain}=await load('flightDebris')
  const {ground,lots,roads}=await load('sfMap')
  const {cityFlight}=await load('flightCity')
  const {makeHero}=await load('hero'),{rig}=await load('motion')
  globalThis.document={createElement:element,getElementById:query,querySelector:query,body:element()}
  const scene=new T.Scene()
  const city=district(scene)
  const camera=new T.PerspectiveCamera(50,1,.085,5600)
  city.reset()
  console.log({roads:roads.length,lots:lots.length,buildings:city.buildings.length,vehicles:city.vehicles.length,spans:city.viaduct.length})
  assert(city.buildings.length>165000)
  assert.equal(city.viaduct.length,80)
  const landmark=city.buildings.find(b=>b.label==='Salesforce Tower')
  assert(landmark&&Math.abs(landmark.half.y*7.6-326)<1,'Salesforce Tower at architectural height')
  assert.equal(city.vehicles.filter(o=>Math.abs(o.p.y-o.half.y-.024-75/3.8)<1e-6&&o.p.x<0).length,216)
  assert.equal(city.vehicles.filter(o=>Math.abs(o.p.y-o.half.y-.024-16.69)<1e-6&&o.p.x>1300).length,190)
  assert(city.buildings.some(b=>b.label.includes('Pier 39')))
  assert(city.buildings.some(b=>b.label.includes('Oracle Park')))
  assert(buildingCount>175000)
  const outline=[[0,0,10,0,10,10,0,10],[3,3,3,7,7,7,7,3]]
  assert(!covers(outline,5,5,1.5),'fly through a courtyard')
  assert(covers(outline,5,5,2.1),'graze its wall')
  assert(!covers(outline,-1,4,.9),'clear the outer wall')
  const top=landmark.bounds.max.y
  const ray=new T.Ray(landmark.p.clone().setY(top+8),new T.Vector3(0,-1,0))
  assert.equal(surfaceHit(landmark.survey,ray,landmark.bounds.min.y,top),8,'select a roof')
  assert(covers(building(landmark.survey).rings,landmark.p.x,landmark.p.z))
  const home=city.vehicles[0].p.clone(),push=new T.Vector3(1,-.25,.12)
  for(const i of [17,59]){
    const bridge=city.viaduct[i]
    camera.position.copy(bridge.p)
    city.strike(bridge.p,1,push,10)
    assert(!bridge.alive)
    assert.equal(city.stats.spans,1)
    const before=city.stats.vehicles
    let midair=false
    for(let n=0;n<185;n++){
      city.update(1/30,camera)
      if(city.vehicles.some(o=>o.alive&&o.derail>.1))midair=true
    }
    assert(midair)
    assert(city.stats.vehicles>before,'vehicles must fall after the deck breaks')
    city.reset()
    assert(city.vehicles[0].p.distanceTo(home)<.001)
    assert.equal(city.stats.damage,0)
  }
  // Offscreen routes advance by elapsed simulation time. Fast travel must
  // restore the exact same car as following that route continuously.
  const car=city.vehicles.find(o=>o.name==='Car'&&o.p.z>190&&o.p.x<300)
  assert(car)
  const origin=car.p.clone()
  camera.position.copy(origin)
  for(let n=0;n<60;n++)city.update(1/30,camera)
  const expected=car.p.clone()
  assert(expected.distanceTo(origin)>1)
  city.reset()
  camera.position.copy(city.viaduct[5].p)
  for(let n=0;n<59;n++)city.update(1/30,camera)
  camera.position.copy(expected)
  city.update(1/30,camera)
  assert(car.p.distanceTo(expected)<1e-5,'traffic catches up after fast travel')
  const picked=city.rayCandidates(ray)
  assert(picked.includes(landmark)&&picked.length<city.objects.length/10,'roof picking only tests intersected sectors')
  city.reset()
  console.log('Traffic visibility and spatial picking passed')
  const b=city.buildings.find(o=>o.label==='Building'&&o.levels>=9)
  city.strike(b.p,.35,push,8)
  assert(b.damage>0&&b.alive&&b.collapse<0,'local breach')
  city.strike(b.p,8.2,push,12)
  assert(b.collapse>=0,'structural failure')
  for(let n=0;n<80;n++)city.update(1/30,camera)
  assert(!b.alive&&!b.blocks.some(b=>b.alive))
  city.reset()
  assert(b.alive&&b.blocks.every(b=>b.alive))
  // A local cut should work for any footprint yaw. Contact, painted
  // openings and support loss must agree even after many separate strikes.
  const base=3,layout={
    id:0,x:0,z:0,yaw:Math.PI/4,width:10,depth:10,height:20,
    rings:[[-7.071,0,0,-7.071,7.071,0,0,7.071]]
  }
  const frame=frameFor(layout,base,20)
  // Floors and partitions must remain within a rotated building with a
  // courtyard. Check the complete area of each skin, including the void.
  const angle=Math.PI/4,cs=Math.cos(angle),sn=Math.sin(angle)
  const rings=outline.map(ring=>ring.map((_,i)=>{
    const x=ring[i&~1]-5,z=ring[i|1]-5
    return i%2?17+cs*z-sn*x:12+cs*x+sn*z
  }))
  const plan=floorPlan(frameAxes({...layout,x:12,z:17,rings},base,20))
  assert.equal(plan.instanceCount,20)
  const areas=[0,0],verts3=plan.attributes.position,finish=plan.attributes.finish
  for(let i=0;i<plan.index.count;i+=3){
    const kind=finish.getX(plan.index.getX(i))
    const corners=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(verts3,plan.index.getX(i+j)))
    const center=corners[0].clone().add(corners[1]).add(corners[2]).divideScalar(3)
    assert(Math.max(Math.abs(center.x),Math.abs(center.z))>=2-1e-5,'courtyard stays open')
    if(kind<2)areas[kind]+=area(corners)
  }
  assert(areas.every(n=>Math.abs(n-84)<1e-4),'floor and ceiling cover the full footprint')
  assert(plan.index.count>plan.userData.wallCount&&plan.userData.wallCount>plan.userData.slabCount)
  plan.dispose()
  const contactPoint=new T.Vector3(0,base+6.5,-6.98)
  const miss=new T.Vector3(0,base+6.5,-7.55)
  assert.equal(frame.cut(miss,.21,4).length,0,'damage radius alone cannot cause a hit')
  const near=frame.cut(contactPoint,.22,.64)
  assert(near.length>0&&!frame.solid(contactPoint))
  assert.equal(frame.cut(contactPoint,.22,3).length,0,'an opening cannot trigger a second blast')
  assert.equal(frame.failure(),-1,'grazing a corner leaves the structure standing')
  for(let k=1;k<18;k++)frame.cut(contactPoint.clone().setY(base+k+.5),.22,.58)
  assert.equal(frame.failure(),-1,'loss on many floors is not equivalent to losing one entire floor')
  const channel=frameFor(layout,base,20)
  const approach=new T.Vector3(0,0,1)
  const entryCuts=channel.cut(contactPoint,.22,4.1,approach)
  assert(entryCuts.length>0)
  const ahead=contactPoint.clone().addScaledVector(approach,2.2)
  assert(channel.solid(ahead),'a wide strike should not pre-cut the entire flight path')
  const flyingPoint=contactPoint.clone(),momentum=new T.Vector3()
  const wake=entrain(channel,flyingPoint,contactPoint,approach,95,momentum,()=>.4)
  for(let i=0;i<6;i++)if(!advance(wake,flyingPoint,momentum,1/30))break
  assert(flyingPoint.z<ahead.z&&momentum.z<0,'debris cannot outrun an interrupted flight through intact rooms')
  const nextCut=contactPoint.clone().addScaledVector(approach,.98)
  const advances=channel.cut(nextCut,.22,3.1,approach)
  const channelPlan=floorPlan(channel)
  const brokenRooms=roomFaces(channel,advances,nextCut,channelPlan)
  assert(brokenRooms.some(face=>face.spec.w<0),'the next section releases exposed partitions')
  assert(brokenRooms.every(face=>advances.includes(face.cell)),'only the newly cut cells release material')
  channelPlan.dispose()
  assert(!channel.solid(nextCut))
  assert(channel.solid(new T.Vector3(0,base+6.5,6.9)),'far wall remains intact before exit')
  const testHigh=frameFor(layout,base,20)
  testHigh.cut(new T.Vector3(0,base+18.5,0),.22,5.6)
  const split=testHigh.failure()
  assert(split>14,'high hit removes only upper floors')
  const fall=drop(testHigh,split,new T.Vector3(2,base+18.5,1),push)
  assert(fall.stop>0&&fall.stop<split,'crushing stops on surviving floors')
  const roof=new T.Vector3(0,base+20,0)
  const startRoof=roof.clone().applyMatrix4(fall.at(0).matrix)
  const moving=roof.clone().applyMatrix4(fall.at(.8).matrix)
  assert(moving.y<startRoof.y&&moving.x>startRoof.x,'upper facade falls and tilts in the direction of travel')
  assert(fall.at(fall.duration+.01).done)
  assert.equal(fall.at(fall.duration+.01).plane,base+fall.stop)
  const pyramid=city.buildings.find(o=>o.label==='Transamerica Pyramid')
  const high=pyramid.p.clone().setY(pyramid.bounds.max.y-7)
  assert(!contacts(pyramid.survey,high.clone().add(new T.Vector3(4,0,0)),.2,pyramid.p.y,pyramid.half.y))
  assert(contacts(pyramid.survey,high,.2,pyramid.p.y,pyramid.half.y))
  assert.equal(city.strike(miss.copy(high).add(new T.Vector3(4,0,0)),7,push,18,pyramid,.21),0)
  assert.equal(pyramid.damage,0)
  const oldTop=pyramid.bounds.max.y
  assert(city.strike(high,2,push,16,pyramid,.22))
  assert(pyramid.collapse>=0)
  const view=city.collapseView(pyramid)
  const initial=view.centerY()
  for(let i=0;i<20;i++)city.update(1/30,camera)
  assert(view.centerY()<initial&&pyramid.alive)
  const sections=city.root.children.filter(node=>node.geometry?.attributes.strain)
  const movingRooms=sections.find(node=>!node.matrixAutoUpdate).getObjectByName('Building interior')
  const fixedRooms=sections.find(node=>node.matrixAutoUpdate).getObjectByName('Building interior')
  assert(movingRooms.parent.visible&&movingRooms.geometry===fixedRooms.geometry,'the upper rooms fall with the facade')
  assert.equal(movingRooms.material.uniforms.crushLine.value,fixedRooms.material.uniforms.limits.value.y)
  for(let i=0;i<110;i++)city.update(1/30,camera)
  assert(pyramid.alive&&pyramid.bounds.max.y<oldTop-7&&pyramid.collapse<0,'standing remnant remains hittable')
  assert(!movingRooms.parent.visible)
  assert(Math.abs(fixedRooms.material.uniforms.limits.value.y-pyramid.bounds.max.y)<1e-5)
  assert.equal(city.strike(high,.6,push,10,pyramid),0)
  assert(city.strike(pyramid.p,.6,push,10,pyramid)>0)
  city.reset()
  assert.equal(pyramid.bounds.max.y,oldTop)
  assert.equal(city.stats.buildings,0)
  assert.equal(city.stats.damage,0)
  const office=city.buildings.find(o=>o.label==='Hartford Building')
  const rayIn=new T.Ray(office.p.clone().add(new T.Vector3(-60,0,0)),new T.Vector3(1,0,0))
  const face=city.pickFacade(office,rayIn)
  const wall=rayIn.at(face,new T.Vector3())
  const oldCamera=camera.position.clone()
  const officeCutaway=()=>city.root.children.find(node=>node.name==='Building interior'&&node.position.x===office.p.x&&node.position.z===office.p.z)
  camera.position.copy(wall).addScaledVector(rayIn.direction,-1.5)
  city.update(1/60,camera,wall.clone().addScaledVector(rayIn.direction,1.5))
  const intact=officeCutaway()
  assert.equal(intact.geometry.instanceCount,office.levels,'an undamaged wall cut away by the camera needs floors too')
  assert.equal(office.damage,0)
  camera.position.copy(oldCamera)
  city.update(1/60,camera)
  assert(!intact.parent,'drop temporary rooms when the view moves away')
  camera.position.copy(office.p)
  city.update(1/60,camera)
  assert(officeCutaway(),'the camera can enter an undamaged building')
  assert(city.strike(wall,1.18,push,13,office,.21))
  assert(!officeCutaway(),'replace the temporary plan on impact')
  camera.position.copy(oldCamera)
  assert(office.alive&&office.collapse<0)
  // Fracturing a sloped panel must tile its original surface exactly.
  const pane=[[-.7,0,0],[.7,0,0],[.7,1,.1],[-.7,1,.1]].map(a=>new T.Vector3(...a))
  const materialLayers=layers({polygon:pane,normal:new T.Vector3(0,-.1,1),spec:new T.Vector4(0,1,1,1)})
  assert.deepEqual(materialLayers.map(layer=>layer.glass),[false,true,false])
  const pieces=materialLayers.flatMap(layer=>fractureFace(layer.polygon,pane[0],layer.glass,()=>.31))
  assert(pieces.length>=8)
  assert(Math.abs(pieces.reduce((total,poly)=>total+area(poly),0)-area(pane))<1e-6)
  const backing=city.root.children.find(node=>node.visible&&node.geometry?.attributes.strain)
  assert(backing,'damaged tower must carry a deformable mesh')
  const rooms=backing.getObjectByName('Building interior')
  assert.equal(rooms.geometry.instanceCount,office.levels)
  assert.equal(rooms.material.uniforms.broken,backing.material.uniforms.broken,'a single damage field cuts the walls and interior')
  let disposed=false
  rooms.geometry.addEventListener('dispose',()=>{disposed=true})
  const {rest,position}=backing.geometry.attributes
  let bent=0
  for(let i=0;i<rest.count;i++){
    const before=new T.Vector3().fromBufferAttribute(rest,i)
    const after=new T.Vector3().fromBufferAttribute(position,i)
    if(before.distanceTo(wall)>2.9)assert(before.equals(after),'deformation must be local')
    if(before.distanceTo(after)>.015)bent++
  }
  assert(bent>6,'the facade must move at the impact')
  const panels=city.root.getObjectByName('Detached facade panels')
  city.update(1/120,camera)
  const verts=panels.geometry.drawRange.count
  assert(panels.visible&&verts>90,'expect detached wall polygons')
  const firstPositions=panels.geometry.attributes.position.array.slice(0,verts*3)
  for(let n=0;n<12;n++)city.update(1/60,camera)
  const nextPositions=panels.geometry.attributes.position.array.slice(0,verts*3)
  assert(nextPositions.every(Number.isFinite))
  assert(firstPositions.some((x,i)=>Math.abs(nextPositions[i]-x)>.1),'panel vertices must move')
  assert.equal(city.root.children.filter(node=>node.visible&&node.geometry?.attributes.strain).length,1)

  assert.equal(city.strike(wall,3.4,push,13,office,.21),0)
  assert(city.pickFacade(office,rayIn)>face+.45,'ray passes through the opening')
  city.reset()
  assert.equal(city.pickFacade(office,rayIn),face)
  assert(!panels.visible&&!city.root.children.includes(backing))
  assert(disposed,'reset releases the floor plan')
  // Exhaust the shared rubble pool before opening another building.
  // Every tower must still have its own full-height interior.
  const debris=city.root.getObjectByName('Breach debris')
  let damaged=0
  for(const o of city.buildings){
    if(o.survey===undefined||o===office||o.levels<18||Math.min(o.half.x,o.half.z)<4)continue
    if(!city.strike(o.p,2.7,push,12,o,2.7,o))continue
    damaged++
    city.update(1/60,camera)
    if(debris.count>debris.instanceMatrix.count*.99||damaged===20)break
  }
  assert(debris.count>debris.instanceMatrix.count*.99,'stress test fills the debris pool')
  assert(city.strike(wall,1.18,push,13,office,.21))
  city.update(1/60,camera)
  const interiors=city.root.children.filter(o=>o.visible&&o.geometry?.attributes.strain).map(o=>o.getObjectByName('Building interior'))
  assert.equal(interiors.length,damaged+1)
  assert(interiors.every(mesh=>mesh.geometry.instanceCount>0))
  assert.equal(interiors.at(-1).geometry.instanceCount,office.levels)
  camera.position.copy(wall)
  city.update(1/60,camera)
  const closestPiece=new T.Matrix4()
  debris.getMatrixAt(0,closestPiece)
  assert(new T.Vector3().setFromMatrixPosition(closestPiece).distanceTo(wall)<4,'prioritize debris next to the camera')
  camera.position.copy(oldCamera)
  city.reset()
  console.log('Full-height rooms, camera cutaways, courtyards and debris capacity passed')
  console.log('Facade contact, support loss, falling mass, partial collapse and restoration passed')
  const coit=city.buildings.find(o=>o.label==='Coit Tower')
  const cap=coit.blocks.reduce((a,b)=>a.p.y>b.p.y?a:b)
  const foot=coit.blocks.reduce((a,b)=>a.p.y<b.p.y?a:b)
  assert(city.strike(cap.p,.21,push,7,coit))
  assert(!cap.alive&&foot.alive&&coit.alive,'a damaged crown leaves connected supports in place')
  city.reset()
  assert(city.strike(foot.p,.21,push,7,coit))
  assert(!cap.alive&&!foot.alive,'disconnected sections fall once the base separates')
  for(let i=0;i<10;i++)city.update(1/30,camera)
  city.reset()
  assert(coit.alive&&coit.blocks.every(block=>block.alive),'reset during a fall restores detached sections')
  const cues=[]
  let flightSpeed=0,insideSound=false
  const sound={
    hit(cue){cues.push(cue)},
    flight(speed,inside){flightSpeed=speed;insideSound=inside},
    reset(){cues.length=0;flightSpeed=0;insideSound=false}
  }
  const h=makeHero(),flight=cityFlight(scene,h,rig(h),camera,sound)
  flight.activate(true)
  assert(Math.abs(h.root.parent.scale.x*3.8-1)<1e-6)
  const step=(n,keys=new Set())=>{
    for(let i=0;i<n;i++){
      flight.step(1/30,keys)
      assert(camera.position.toArray().every(Number.isFinite))
      const pos=h.root.parent.position
      assert(pos.y-ground(pos.x,pos.z)>.31)
    }
  }
  const start=performance.now()
  for(let i=0;i<10;i++){
    flight.map.visit(i);step(4)
    const p=h.root.parent.position
    console.log('Jump',i+1,p.toArray(),city.buildings.filter(b=>b.bounds.containsPoint(p)).map(b=>b.label))
    assert(!city.buildings.some(b=>b.bounds.containsPoint(p)))
  }
  for(const [i,what,label] of [[0,'bridge','spanCount'],[2,'bridge','spanCount'],[0,'transit','vehicleCount'],[1,'building','buildingCount'],[3,'transit','vehicleCount']]){
    flight.restart();flight.map.visit(i);step(2);flight.attack(what)
    for(let t=0;t<480&&flight.locked;t++)step(1)
    step(30)
    console.log('Ram',i+1,what,query(label).textContent,query('hit').textContent)
    assert(+query(label).textContent>0)
    assert(cues.includes({building:'collapse',bridge:'bridge',transit:'vehicle'}[what]))
    if(what==='building'){
      assert.equal(query(label).textContent,'1','a centered tower strike avoids neighboring blocks')
      assert(query('hit').textContent.includes('Pyramid'),'prioritize prominent towers when flying above the roofs')
    }
    assert(!flight.locked)
  }
  flight.shock();step(25)
  assert(cues.includes('wave'))
  step(60,new Set(['KeyW','ShiftLeft']))
  assert(flightSpeed>15)
  step(8,new Set(['KeyS']))
  assert(flightSpeed<1)
  assert.equal(query('velocity').textContent,'0 km/h')
  flight.restart();step(1)
  assert.equal(query('damage').textContent,'0')
  // Exercise the same screen-space route as a window click from downtown.
  globalThis.innerWidth=1280;globalThis.innerHeight=720;camera.aspect=1280/720
  flight.restart();flight.map.visit(1);step(2)
  flight.click(884,356)
  assert.deepEqual(cues,[],'selecting a target does not play an impact')
  assert(flight.locked&&query('hit').textContent.includes('Hartford'))
  const path=building(office.survey),pilot=h.root.parent.position
  const occupied=()=>pilot.y>=office.bounds.min.y&&pilot.y<=office.bounds.max.y&&covers(path.rings,pilot.x,pilot.z)
  const movers=scene.getObjectsByProperty('name','Flying furniture').at(-1)
  const flyingPanels=scene.getObjectsByProperty('name','Detached facade panels').at(-1)
  assert.equal(movers.count,0,'a target selection alone must not release furniture')
  const through=[]
  for(let i=0;i<300&&flight.locked;i++){
    step(1)
    if(occupied()){
      through.push(pilot.clone())
      assert(insideSound)
    }
  }
  assert(!flight.locked&&!occupied())
  assert(cues.indexOf('facade')>=0&&cues.indexOf('interior')>cues.indexOf('facade'))
  assert(cues.lastIndexOf('facade')>cues.indexOf('interior'),'exit breaks the far windows')
  assert(through.length>8&&through[0].distanceTo(through.at(-1))>4,'cross multiple bays inside the building')
  const direction=through.at(-1).clone().sub(through[0]).normalize()
  const exit=through.at(-1)
  const outside=p=>!covers(path.rings,p.x,p.z)&&p.clone().sub(exit).dot(direction)>.5
  const beforeExit=movers.instanceMatrix.array.slice(0,movers.count*16)
  step(15)
  let desks=0,chairs=0,spinning=0
  const transform=new T.Matrix4(),piecePosition=new T.Vector3()
  for(let i=0;i<movers.count;i++){
    movers.getMatrixAt(i,transform)
    assert(transform.elements.every(Number.isFinite))
    if(!outside(piecePosition.setFromMatrixPosition(transform)))continue
    const width=movers.geometry.attributes.params.getX(i)
    if(Math.abs(width-.59)<.001)desks++
    if(Math.abs(width-.154)<.001)chairs++
    if(Math.abs(transform.elements[1]-beforeExit[i*16+1])>.02)spinning++
  }
  assert(desks&&chairs&&spinning,'desks and chairs tumble out behind the pilot')
  const {spec:skin,position:now,rest:source}=flyingPanels.geometry.attributes
  let walls=0
  for(let i=0;i<flyingPanels.geometry.drawRange.count;i++){
    if(skin.getW(i)>=0||!outside(piecePosition.fromBufferAttribute(now,i)))continue
    piecePosition.fromBufferAttribute(source,i)
    if(covers(path.rings,piecePosition.x,piecePosition.z))walls++
  }
  assert(walls>0,'interior wall fragments must reach open air through the exit')
  step(75)
  assert(pilot.clone().sub(through.at(-1)).dot(direction)>1,'coast beyond exit')
  assert(camera.getWorldDirection(new T.Vector3()).dot(direction)<-.85,'turn to see the damage')
  assert.equal(query('buildingCount').textContent,'0','precision flight preserves the rest of the building')
  flight.restart()
  assert.deepEqual(cues,[],'reset clears impact sounds')
  assert.equal(movers.count,0,'reset removes flying furniture')
  assert(!flyingPanels.visible,'reset removes wall fragments')
  console.log('Window targeting, flying furniture, wall fragments and exit camera passed')
  flight.map.visit(1);step(2);flight.click(884,356)
  for(let i=0;i<260&&!occupied();i++)step(1)
  assert(occupied())
  flight.release();step(2)
  assert(!flight.locked,'braking takes control back inside a building')
  flight.restart();step(1)
  assert.equal(query('damage').textContent,'0')
  const tower=city.viaduct.filter(o=>o.label==='Bay Bridge'&&o.bounds.max.y>47)[1]
  assert(tower)
  const crown=tower.p.clone().setY(tower.bounds.max.y)
  const onScreen=p=>p.clone().project(camera)
  flight.titleScreen()
  step(4)
  const spawn=pilot.clone()
  assert.equal(query('place').textContent,'Bay Bridge')
  assert(spawn.distanceTo(tower.p)<110)
  for(const aspect of [390/844,.8,.81,784/805,16/9,21/9]){
    camera.aspect=aspect
    step(5,new Set(['KeyW','KeyD']))
    assert(pilot.equals(spawn),'ignore flight controls on the title screen')
    const player=onScreen(pilot),bridge=onScreen(crown)
    assert(player.x<-.3&&player.x>-.6,'hero stays on the left')
    assert(bridge.x>player.x+.12&&bridge.x<.8&&bridge.y>.2&&bridge.y<1&&bridge.z<1,'the tower is in frame')
  }
  camera.aspect=16/9
  flight.begin()
  for(let i=0;i<42;i++){
    step(1)
    assert(onScreen(pilot).x<-.2,'keep the pilot on the left throughout the camera transition')
  }
  assert(pilot.equals(spawn),'Play starts at the title position')
  step(18,new Set(['KeyW']))
  assert(pilot.distanceTo(spawn)>1&&onScreen(pilot).x<-.16,'fly from the Bay Bridge')
  flight.attack('bridge')
  for(let i=0;i<180&&flight.locked;i++)step(1)
  assert(+query('spanCount').textContent>0,'the bridge can be hit from the opening position')
  flight.titleScreen(true)
  step(10)
  assert.equal(query('damage').textContent,'0')
  assert.equal(query('spanCount').textContent,'0')
  assert.equal(query('hit').textContent,'','clear the last impact message')
  assert(pilot.equals(spawn)&&!flight.locked,'Exit restores the opening scene')
  const still=camera.position.clone()
  step(10)
  assert(still.equals(camera.position),'no camera movement with reduced motion')
  flight.begin();step(1)
  assert.equal(camera.fov,50)
  console.log('Bay Bridge title, flight and reset passed')
  console.log('City simulation passed in',Math.round(performance.now()-start),'ms')
}finally{await server.close()}
