import {ground} from './sfMap'
import {navigator,bayBridge} from './navigator'
import * as T from 'three'
import {district} from './district'
import type {Obstacle} from './district'
import type {FlightSound} from './gameAudio'
import {v} from './cityArt'
import type {Hero} from './hero'
import type {rig} from './motion'
import {group,setInkScale} from './ink'
import {controls} from './motion'

const {clamp,lerp,smoothstep}=T.MathUtils
const metre=1/3.8
const tau=Math.PI*2
function delta(a:number,b:number){return T.MathUtils.euclideanModulo(b-a+Math.PI,tau)-Math.PI}
const heading=(dir:T.Vector3)=>Math.atan2(dir.x,-dir.z)
const smooth=(rate:number,dt:number)=>1-Math.exp(-rate*dt)
const label=(id:string)=>document.getElementById(id)!
type Goal='transit'|'building'|'bridge'|'any'
export function cityFlight(scene:T.Scene,h:Hero,animate:ReturnType<typeof rig>,camera:T.PerspectiveCamera,sound?:FlightSound){
  const city=district(scene,sound),hero=group(scene,'Pilot')
  hero.scale.setScalar(metre)
  const point=v(),aim=v(),velocity=v(),temp=v(),forward=v(),right=v(),mouse=new T.Vector2()
  const raycaster=new T.Raycaster(),box=new T.Box3()
  const range=2070
  let impactTime=0,recoil=0
  const watch=v(),outward=v(),eye=v()
  let watchDrop:ReturnType<typeof city.collapseView>
  let watchTime=0,watchLength=0,distance=0,fallHeight=0,pushback=0
  function showBreak(o:Obstacle,center:T.Vector3,direction=velocity){
    turnBack=false
    watchDrop=city.collapseView(o)
    const split=o.collapse>=0
    pushback=split?0:3.82
    watch.copy(center)
    if(split){watch.x=o.p.x;watch.z=o.p.z}
    outward.copy(direction).normalize().negate()
    if(Math.abs(outward.y)>.92||outward.lengthSq()<.01)outward.copy(forward).negate().setY(.42).normalize()
    if(split)outward.applyAxisAngle(v(0,1,0),-.54)
    const size=Math.max(o.half.x,o.half.z)
    fallHeight=split?Math.min(24,o.bounds.max.y-watch.y):0
    distance=split?clamp(Math.max(size*3.29,fallHeight*1.48),9,53):7.3
    watchLength=watchTime=watchDrop?watchDrop.duration+1.72:split?3.6:1.86
  }
  let lookYaw=0,pitch=0,bodyYaw=0,bank=0,headingHome=1,zoom=1
  let lock:Obstacle|undefined,coast=0,brake=.0,phase=0,shake=0,power=0,hint=0,burst=0
  let speed=0,flash=0,wind=0,score=0,combo=0,comboTime=0,goTime=0
  let wallHit=0,manual=false
  // Follow the incoming line all the way to its first exit. The openings
  // are made along the way by the same contact tests as manual flight.
  type Passage={o:Obstacle,dir:T.Vector3,start:T.Vector3,length:number,age:number,charged:boolean,energy:number}
  let pass:Passage|undefined
  let hitSlow=0,turnBack=false,exitYaw=0,exitPitch=0
  const probe=v()
  function enter(o:Obstacle,charged:boolean,pace:number){
    const dir=velocity.clone().normalize()
    let inside=false,length=0
    const bound=o.half.length()*2+.8
    for(let t=0;t<bound;t+=.135){
      probe.copy(point).addScaledVector(dir,t)
      if(city.inside(o,probe)){
        inside=true;length=t
      }else if(inside||t>1.65)break
    }
    pass={o,dir,start:point.clone(),length,age:0,charged,energy:pace}
    velocity.copy(dir).multiplyScalar(17+4*pace)
    lookYaw=heading(dir);pitch=Math.asin(clamp(dir.y,-1,1))
    shake=.077;flash=.092
  }
  function finishPass(watchExit:boolean){
    if(!pass)return
    const {o,start,dir,length}=pass
    const exit=start.clone().addScaledVector(dir,length)
    city.finishPass(o,start,dir)
    pass=undefined;lock=undefined;aimAtSurface=false
    if(!watchExit)return
    velocity.copy(dir).multiplyScalar(13.5)
    coast=.43;impactTime=.82
    showBreak(o,exit,dir.clone().negate())
    pushback=0;turnBack=true;exitYaw=lookYaw;exitPitch=pitch
    if(!watchDrop)watchLength=watchTime=2.36
  }
  const picked=v()
  let aimAtSurface=false
  const speedLines=new T.BufferGeometry()
  const coord=new T.BufferAttribute(new Float32Array(72*9),3)
  speedLines.setAttribute('position',coord)
  const windMat=new T.MeshBasicMaterial({color:0xcaf5ff,transparent:true,depthWrite:false,side:T.DoubleSide})
  const airflow=new T.Mesh(speedLines,windMat);airflow.frustumCulled=false;city.root.add(airflow)
  const wave=new T.Mesh(new T.SphereGeometry(1,34,18),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{alpha:{value:1}},
    vertexShader:`varying float edge;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);
        edge=abs(dot(normalize(normalMatrix*normal),normalize(p.xyz)));
        gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying float edge;uniform float alpha;
      void main(){gl_FragColor=vec4(.69,.932,1.,alpha*(.028+.73*pow(1.-edge,6.)));}`
  }))
  city.root.add(wave)
  const occlusion=new T.Mesh(new T.PlaneGeometry(3.6,2.25),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{alpha:{value:1}},
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float alpha;
    void main(){gl_FragColor=vec4(.018,.027,.047,alpha*(1.-smoothstep(.13,.5,length(p-.5))));}`
  }))
  occlusion.scale.setScalar(metre);occlusion.rotation.x=-Math.PI/2;city.root.add(occlusion)
  const portraitEye=v(),portraitLook=v(),portraitUp=v()
  let opening=false,launchAge=2,still=false
  function titleScreen(reduceMotion=false){
    restart()
    still=reduceMotion
    opening=true;launchAge=0
  }
  function begin(){
    opening=false;launchAge=still?2:0
    headingHome=0
    if(still){
      bodyYaw=Math.PI-lookYaw
      camera.fov=50
      camera.updateProjectionMatrix()
    }
  }
  function composeOpening(dt:number){
    if(!opening)launchAge+=dt
    const mix=1-smoothstep(launchAge,0,1.15)
    if(!mix)return
    const ar=camera.aspect,narrow=ar<=.8
    const drift=still?0:Math.sin(phase*.24)
    // Keep the near tower between the title and the hero, or to his right on phones.
    const yaw=bayBridge.yaw-(narrow?.033+.201*ar:.034-.058*Math.min(ar,2))+.008*drift
    const pan=narrow?.328:clamp(.362-ar*.104,.232,.271)
    const portraitFov=narrow?49:42
    const height=narrow?Math.min(.605,ar*1.16):Math.min(1.14,.19+.796*ar)
    const size=.533/height,depth=.5*size/Math.tan(T.MathUtils.degToRad(portraitFov*.5))
    const dx=size*(pan-.5)*ar,dy=size*(narrow?.026:.03+.063*height)
    portraitLook.set(Math.sin(yaw)*Math.cos(bayBridge.pitch),Math.sin(bayBridge.pitch),-Math.cos(yaw)*Math.cos(bayBridge.pitch))
    const lateral=right.set(Math.cos(yaw),0,Math.sin(yaw))
    portraitUp.crossVectors(lateral,portraitLook)
    portraitEye.copy(point).addScaledVector(portraitLook,-depth).addScaledVector(lateral,-dx).addScaledVector(portraitUp,dy)
    const portraitYaw=-yaw-Math.atan2(dx,depth)+.51
    const chaseYaw=Math.PI-lookYaw
    bodyYaw=lerp(portraitYaw,portraitYaw+delta(portraitYaw,chaseYaw),1-mix)
    hero.rotation.y=bodyYaw
    h.head.rotation.y-=.12*mix
    camera.fov=lerp(50,portraitFov,mix)
    camera.updateProjectionMatrix()
    portraitLook.multiplyScalar(7.2).add(portraitEye)
    camera.position.lerp(portraitEye,mix)
    temp.lerp(portraitLook,mix)
  }
  function jump(x:number,z:number,height:number,yaw:number,angle:number){
    opening=false;launchAge=2
    finishPass(false);turnBack=false;hitSlow=0
    sound?.reset()
    point.set(x,Math.max(height,city.clearance(x,z)+3.4),z);velocity.setScalar(0)
    bodyYaw=.62-yaw;headingHome=1;pitch=angle;lookYaw=yaw;bank=0;zoom=1
    lock=undefined;aimAtSurface=false;watchTime=impactTime=recoil=coast=brake=shake=power=hint=burst=speed=flash=goTime=0
    hit.textContent=''
    camera.fov=50;orient()
  }
  const map=navigator(jump)
  function restart(){
    const {x,z,y,yaw,pitch}=bayBridge
    jump(x,z,y,yaw,pitch)
    coast=brake=phase=shake=power=hint=burst=speed=flash=wind=score=combo=comboTime=wallHit=goTime=0
    manual=false;lock=undefined;aimAtSurface=false
    city.reset()
    animate.reset()
    hud()
  }
  function hud(){
    const s=city.stats
    label('damage').textContent=s.damage.toLocaleString('en-US')
    label('buildingCount').textContent=String(s.buildings)
    label('vehicleCount').textContent=String(s.vehicles)
    label('spanCount').textContent=String(s.spans)
  }
  function announce(s:string,life=1.65){
    label('hit').textContent=s;hint=life
  }
  function shock(){
    if(burst>.01)return
    burst=1.28;power=.37;headingHome=0
    sound?.hit('wave')
    wave.position.copy(point)
    const old=city.stats.damage
    city.strike(point,12.73,velocity.lengthSq()>1?velocity:v(.08,.63,-.3),11)
    if(city.recentCollapse&&!lock&&!manual){
      const o=city.recentCollapse
      const dir=temp.subVectors(o.p,point).setY(0)
      showBreak(o,point,dir)
    }
    city.pulse(point,6.23)
    shake=.221;flash=.32
    if(old===city.stats.damage)announce('Shockwave')
  }
  function targetPoint(o:Obstacle){
    if(aimAtSurface&&o===lock)return aim.copy(picked)
    aim.copy(o.p)
    if(o.name==='Building'){
      const height=o.bounds.max.y-o.bounds.min.y
      aim.y=clamp(point.y,o.bounds.min.y+height*.26,o.bounds.min.y+height*.56)
      if(o.damage){
        let dist=Infinity
        for(const b of o.blocks){
          if(!b.alive)continue
          const d=point.distanceToSquared(b.p)
          if(d<dist){dist=d;aim.copy(b.p)}
        }
      }
    }
    return aim
  }
  function candidate(kind:Goal){
    if(kind==='transit'||kind==='any')city.syncTraffic()
    let best:Obstacle|undefined,rank=-Infinity
    const evaluate=(o:Obstacle)=>{
      if(!o.alive||o.collapse>=0)return
      const dest=targetPoint(o)
      temp.subVectors(dest,point)
      const dist=temp.length()
      if(dist<.51||dist>3600||Math.abs(o.p.z)>2062||Math.abs(o.p.x)>2062)return
      const chord=temp.dot(forward)/dist
      let weight=chord*2.72-Math.log(1+dist)*1.27
      if(kind==='building')weight+=city.priority(o)
      if(kind==='transit'&&o.name==='Train'&&dist<36)weight+=1.073
      if(kind==='any'&&o.parts.length)weight+=.092
      if(weight>rank){rank=weight;best=o}
    }
    if(kind==='building'){
      // Reject a whole cell if even a perfectly aligned tower at its
      // closest point could not beat the best candidate found so far.
      for(const {items,bounds,bonus} of city.sectors){
        if(2.72+bonus-1.27*Math.log1p(bounds.distanceToPoint(point))<rank)continue
        for(const o of items)if(o.name==='Building')evaluate(o)
      }
    }else{
      const list=kind==='bridge'?city.viaduct:kind==='transit'?city.vehicles:city.objects
      for(const o of list)evaluate(o)
    }
    return best
  }
  function rayTarget(x:number,y:number){
    mouse.set(x/innerWidth*2-1,1-y/innerHeight*2)
    raycaster.setFromCamera(mouse,camera)
    let best:Obstacle|undefined,dist=1530
    for(const o of city.rayCandidates(raycaster.ray)){
      if(!o.alive||o.collapse>=0)continue
      box.copy(o.bounds)
      if(o.parts.length)box.expandByScalar(.14)
      const p=raycaster.ray.intersectBox(box,temp)
      if(!p)continue
      let d=p.distanceTo(camera.position)
      if(d>=dist)continue
      if(o.survey!==undefined){
        d=city.pickFacade(o,raycaster.ray)
      }else if(o.blocks.length){
        d=Infinity
        for(const b of o.blocks){
          if(!b.alive)continue
          const intersect=raycaster.ray.intersectBox(b.box,temp)
          if(intersect)d=Math.min(d,intersect.distanceTo(camera.position))
        }
      }
      if(d<dist){
        dist=d;best=o
        raycaster.ray.at(d,picked)
      }
    }
    return best
  }
  function attack(kind:Goal,selected?:Obstacle){
    finishPass(false);turnBack=false;hitSlow=impactTime=0
    watchTime=0;brake=0;aimAtSurface=!!selected&&!selected.parts.length
    lock=selected??candidate(kind)
    if(!lock){announce('Out of range');return}
    headingHome=0;goTime=0;coast=0
    announce(lock.label,.89)
  }
  function release(){
    finishPass(false);turnBack=false;hitSlow=0
    watchTime=0;lock=undefined;coast=0;aimAtSurface=false;brake=.34
    velocity.multiplyScalar(.073)
  }
  function flyLines(amt:number,dt:number){
    airflow.visible=amt>.05
    if(!airflow.visible)return
    wind+=dt*2.47
    windMat.opacity=amt*.63
    const ar=camera.aspect
    for(let i=0;i<72;i++){
      const a=i*2.39996,z=(i*.14973+wind)%1,r=.336+.34*z,x=Math.cos(a)*ar,y=Math.sin(a)
      coord.setXYZ(i*3,x*r,y*r,-1.001)
      coord.setXYZ(i*3+1,x*r+.0027*y,y*r-.0027*x,-1.001)
      coord.setXYZ(i*3+2,x*(r+.125),y*(r+.125),-.999)
    }
    coord.needsUpdate=true
    airflow.position.copy(camera.position);airflow.quaternion.copy(camera.quaternion)
  }
  function orient(){
    forward.set(Math.sin(lookYaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(lookYaw)*Math.cos(pitch))
    right.set(Math.cos(lookYaw),0,Math.sin(lookYaw))
  }
  const hudSpeed=label('velocity'),hudAlt=label('altitude'),hudTarget=label('target'),impact=label('impact'),hit=label('hit')
  const projected=v(),noInput=new Set<string>()
  function step(dt:number,keys:Set<string>){
    if(map.open)return
    if(opening){
      keys=noInput
      if(still&&phase>.24)dt=0
    }
    if(!opening&&(keys.size||lock||watchTime))launchAge=2
    const realDt=dt
    impactTime=Math.max(0,impactTime-dt)
    recoil=lerp(recoil,impactTime>0?1:0,smooth(impactTime>0?9:2.3,dt))
    hitSlow=Math.max(0,hitSlow-dt)
    if(pass){
      pass.age+=realDt
      const travel=pass.start.distanceTo(point)
      const ramp=smoothstep(Math.min(travel,Math.abs(pass.length-travel)),.25,3.35)
      dt*=.19+ramp*.29+smoothstep(pass.age,2.1,4)*.46
    }else if(lock?.survey!==undefined){
      const gap=lock.bounds.distanceToPoint(point)
      dt*=.12+.88*smoothstep(gap,1.4,8.5)
    }else if(hitSlow>0)dt*=.18
    else if(impactTime>.47)dt*=.41
    phase+=dt;hint-=dt;comboTime-=dt;brake-=dt;burst-=dt
    const held=(s:string)=>Number(keys.has(s))
    const boosting=!!(held('ShiftLeft')||held('ShiftRight'))
    const turn=held('KeyD')-held('KeyA')+held('ArrowRight')-held('ArrowLeft')
    const lift=held('Space')-held('KeyC')
    const start=held('KeyW')||held('ArrowUp')||boosting||held('KeyF')
    if(held('KeyS')||held('ArrowDown'))release()
    manual=!!(start||turn||lift)
    if(manual){
      if(headingHome&&start)pitch=-.025
      headingHome=0;impactTime=watchTime=0;turnBack=false
      if(pass)finishPass(false)
    }
    if(turn)lookYaw+=turn*dt*1.97
    if(!lock&&!coast&&!start&&!lift)bank=lerp(bank,0,smooth(6,dt))
    else bank=lerp(bank,turn*.73,smooth(7,dt))
    const auto=!!lock
    if(pass){
      const targetSpeed=pass.charged?24:19
      velocity.copy(pass.dir).multiplyScalar(targetSpeed)
    }else if(lock){
      goTime+=dt
      const here=targetPoint(lock)
      const dist=here.distanceTo(point)
      here.addScaledVector(lock.velocity,Math.min(.87,dist/54))
      temp.subVectors(here,point).normalize()
      const wanted=heading(temp)
      lookYaw+=delta(lookYaw,wanted)*smooth(7.4,dt)
      pitch=lerp(pitch,clamp(Math.asin(temp.y),-.825,.72),smooth(7.4,dt))
      const thrust=(14+smoothstep(goTime,.065,.448)*(44+clamp((dist-42)*1.89,0,261)))*clamp(1.5-Math.abs(delta(lookYaw,wanted)),.074,1)
      velocity.lerp(temp.multiplyScalar(thrust),smooth(18,dt))
      if(goTime>18||!lock.alive){release();coast=.16}
    }else if(coast>0){
      coast=Math.max(0,coast-dt)
      velocity.multiplyScalar(Math.exp(-2.41*dt))
    }else{
      orient()
      const max=boosting?95:15
      temp.copy(forward).multiplyScalar(start?max:0)
      if(lift)temp.y=lift*(boosting?28:8.1)
      velocity.lerp(temp,smooth(start?6.7:8.64,dt))
    }
    if(watchTime>0&&pushback>0){
      const bounce=pushback*smooth(8,dt)
      pushback-=bounce
      point.addScaledVector(outward,bounce)
    }
    speed=velocity.length()
    sound?.flight(speed,!!pass)
    const before=city.stats.damage
    const pace=clamp(speed/53,0,1)
    // A short sweep interval keeps the fist in contact even at maximum
    // boost. Hit testing uses the body radius, independent of break radius.
    const steps=Math.max(1,Math.ceil(dt*speed/.23))
    const lockedBefore=lock
    for(let step=0;step<steps;step++){
      point.addScaledVector(velocity,dt/steps)
      point.y=clamp(point.y,ground(point.x,point.z)+.361,380)
      if(Math.abs(point.x)>range||Math.abs(point.z)>range){
        point.x=clamp(point.x,-range,range);point.z=clamp(point.z,-range,range)
        lookYaw+=Math.PI;release();announce('Map edge',1.19);break
      }
      if(speed>2||lock){
        const nose=temp.copy(velocity).normalize().multiplyScalar(.245).add(point)
        const charging=lock?.name==='Building'&&!aimAtSurface
        const target=lock?.survey!==undefined?lock:undefined
        const depth=pass?pass.start.distanceTo(point):0
        const crush=pass?Math.sin(Math.PI*clamp(depth/Math.max(.1,pass.length),0,1)):0
        const energy=pass?.energy??pace
        // Taper the entry scar. The charged ram opens more bays as it
        // progresses, while a selected window leaves a narrower channel.
        const width=charging?2.02+1.94*crush:aimAtSurface?1.13:1.52
        const radius=.37+width*energy*energy
        const oldDamage=lock?.damage
        const hits=city.strike(nose,radius,velocity,5+energy*12,undefined,.224,target)
        if(hits){
          if(wallHit<=0){shake=.043+energy*.064;flash=.065+energy*.047;wallHit=.132}
          const o=lock
          if(!pass&&target&&oldDamage!==target.damage){
            enter(target,charging,energy)
            break
          }
          if(!pass&&o&&o.name==='Building'&&oldDamage!==o.damage){
            if(aimAtSurface||!o.alive||point.distanceTo(targetPoint(o))<.52){
              impactTime=1.09;release();showBreak(o,nose)
              velocity.setScalar(0)
            }else velocity.multiplyScalar(.91)
          }else if(o&&!o.alive){
            impactTime=.86;release();coast=.062
          }else if(!o){
            velocity.multiplyScalar(.93)
            if(manual&&speed>11)hitSlow=Math.max(hitSlow,boosting?.35:.19)
          }
        }
        if(pass&&(depth>=pass.length+.68||pass.age>5||point.y<=ground(point.x,point.z)+.362)){
          finishPass(true);break
        }
      }
    }
    if(!pass&&lockedBefore&&lock===lockedBefore&&point.distanceTo(targetPoint(lock))<(lock.survey!==undefined?.095:.54)){
      if(lock.name==='Building'){
        const o=lock,entry=velocity.clone()
        release()
        if(o.damage){velocity.copy(entry.normalize());showBreak(o,point);velocity.setScalar(0)}
      }else{
        city.strike(targetPoint(lock),1.28,velocity,14)
        impactTime=1;release()
      }
    }
    wallHit-=dt;shake*=Math.exp(-dt*12);flash*=Math.exp(-dt*15)
    const flying=!!(lock||speed>3.3||coast||start)
    const input=controls()
    input.fly=flying;input.boost=flying&&(boosting||auto||speed>36)
    input.turn=bank;input.brake=brake>0&&!coast
    input.punch=flying&&(!!held('KeyF')||auto||boosting||coast>0)
    const state=animate(dt,input)
    const pitchDrive=clamp(Math.asin(clamp(velocity.y/Math.max(1,speed),-1,1)),-1.43,1.43)
    const goalYaw=speed>2.3&&Math.hypot(velocity.x,velocity.z)>1.42?Math.PI-heading(velocity):Math.PI-lookYaw
    if(!headingHome)bodyYaw+=delta(bodyYaw,goalYaw)*smooth(10,dt)
    hero.position.copy(point);hero.rotation.y=bodyYaw
    h.root.rotation.x+=(.018-pitchDrive)*state.drive
    h.head.rotation.y+=headingHome*.034
    if(burst>.76){
      const q=Math.sin((1.28-burst)*Math.PI/.52)
      for(const a of h.arms){a.upper.rotation.z+=q*a.s*1.134;a.open(q)}
    }
    orient()
    if(turnBack&&watchTime>0){
      const ratio=smoothstep(watchLength-watchTime,.03,.71)
      lookYaw=exitYaw+Math.PI*ratio
      pitch=lerp(exitPitch,clamp(-exitPitch,-1.2,1.2),ratio)
      orient()
    }
    if(!turnBack&&impactTime>0&&!manual&&!lock&&(!watchTime||fallHeight>0)){pitch=lerp(pitch,-.21,smooth(1.73,realDt));orient()}
    // Offset the camera to the right. Scale the offset with the frame width
    // so the pilot stays on the left without clipping in tall windows.
    const side=Math.min(pass?1.12:1.46,camera.aspect*lerp(.8,.87,state.drive))
    const rangeFactor=metre*zoom*(1+state.drive*.21+recoil*4.18)*Math.max(1,.738/camera.aspect)
    camera.clearViewOffset()
    camera.fov=lerp(camera.fov,pass?77:50+pace*16,smooth(7,realDt));camera.updateProjectionMatrix()
    camera.position.copy(point).addScaledVector(forward,-4.254*rangeFactor).addScaledVector(right,side*rangeFactor)
    camera.position.y=Math.max(ground(camera.position.x,camera.position.z)+.213,camera.position.y+.118*metre+state.drive*1.27*rangeFactor)
    // Blend from the portrait framing to an over-the-shoulder chase.
    temp.copy(camera.position).addScaledVector(forward,7.2)
    temp.y-=state.drive*1.44
    if(watchTime>0){
      watchTime=Math.max(0,watchTime-realDt)
      const age=watchLength-watchTime
      const blend=(turnBack?smoothstep(age,.38,.95):smoothstep(age,0,.46))*smoothstep(watchTime,0,.78)
      const progress=smoothstep(age,.46,watchLength-.65)
      const focusY=watchDrop?watchDrop.centerY():watch.y+fallHeight*(.27-progress*.79)
      eye.copy(watch).addScaledVector(outward,distance*(.89+progress*.17))
      eye.y+=distance*.19+Math.min(0,focusY-watch.y)*.36
      eye.y=Math.max(ground(eye.x,eye.z)+.6,eye.y)
      camera.position.lerp(eye,blend)
      eye.copy(watch)
      eye.y=focusY
      temp.lerp(eye,blend)
    }
    if(opening||launchAge<1.15)composeOpening(realDt)
    camera.lookAt(temp)
    camera.position.x+=metre*shake*.69*Math.sin(phase*116)
    camera.position.y+=metre*shake*.66*Math.sin(phase*88)
    camera.updateMatrixWorld(true)
    const contactScore=city.stats.damage
    city.update(dt,camera,point)
    map.update(point,lookYaw,realDt)
    if(city.stats.damage!==score){
      const gain=city.stats.damage-score
      combo=comboTime>0?combo+gain:gain;comboTime=1.618
      const message=contactScore===score?'Chain reaction':before!==score?'Shockwave':lockedBefore?lockedBefore.label:'Impact'
      announce(message+'  +'+combo.toLocaleString('en-US'),1.12)
      score=city.stats.damage;hud()
    }
    occlusion.position.copy(point);occlusion.position.y=ground(point.x,point.z)+.035
    occlusion.material.uniforms.alpha.value=clamp(.466/Math.max(.01,point.y-occlusion.position.y),0,.67)
    wave.visible=burst>.62
    if(wave.visible){
      const t=1-(burst-.62)/.66
      wave.scale.setScalar(1+Math.sqrt(t)*15.537)
      wave.material.uniforms.alpha.value=(1-t)*.97
    }
    flyLines(watchTime>0||pass||hitSlow>0?0:pace,dt)
    power=Math.max(0,power-dt)
    impact.style.opacity=String(Math.max(flash,power*.7))
    const altitude=Math.round(point.y/metre)+' m',kmh=Math.round(speed*3.6/metre)+' km/h'
    if(hudAlt.textContent!==altitude)hudAlt.textContent=altitude
    if(hudSpeed.textContent!==kmh)hudSpeed.textContent=kmh
    hit.style.opacity=String(pass?0:clamp(hint*5,0,1))
    const o=lock
    if(o){
      projected.copy(targetPoint(o)).project(camera)
      hudTarget.style.left=((projected.x+1)*50)+'%'
      hudTarget.style.top=((1-projected.y)*50)+'%'
    }
    hudTarget.hidden=!o||!!pass||projected.z>1
    document.body.classList.toggle('flying',!headingHome)
  }
  function activate(show:boolean){
    setInkScale(show?metre:1)
    city.root.visible=hero.visible=show
    if(show){hero.add(h.root);camera.far=5600;camera.near=.025;camera.fov=50;camera.updateProjectionMatrix();hud()}
    else{
      scene.add(h.root);camera.far=720;camera.near=.03;camera.fov=33;camera.updateProjectionMatrix()
      impact.style.opacity='0'
    }
  }
  function rotate(dx:number,dy:number){
    launchAge=2
    if(pass)finishPass(false)
    turnBack=false;watchTime=0;lookYaw+=dx*.0057;pitch=clamp(pitch-dy*.0051,-1.163,.99)
  }
  restart()
  return {map,step,titleScreen,begin,restart,activate,release,attack,shock,rotate,
    scroll:(f:number)=>{zoom=clamp(zoom*f,.69,2.69)},
    click:(x:number,y:number)=>{
      const target=rayTarget(x,y)
      if(target)attack('any',target)
      else announce('Aim at a building, bridge or vehicle',1.12)
    },
    get locked(){return !!lock}
  }
}
