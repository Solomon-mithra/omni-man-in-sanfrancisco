import * as T from 'three'
import {group} from './ink'
import type {Action} from './moves'

const {sin,cos,PI,abs}=Math
const rand=(n:number)=>Math.abs((Math.sin(144.33*n+91.382)*12345.781)%1)
const ease=(t:number,a:number,b:number)=>T.MathUtils.smoothstep(t,a,b)
const vec=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
function rockMaterial(){
  return new T.ShaderMaterial({
    vertexShader:`varying vec3 n;varying float shade;
    void main(){
      vec4 p=vec4(position,1.);
      vec3 a=normal;
      shade=1.;
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
        a=mat3(instanceMatrix)*a;
        shade=.68+.48*fract(float(gl_InstanceID)*.173);
      #endif
      n=mat3(modelMatrix)*a;
      gl_Position=projectionMatrix*modelViewMatrix*p;
    }`,
    fragmentShader:`varying vec3 n; varying float shade;
    void main(){
      float l=dot(normalize(n),normalize(vec3(.15,1.,.36)));
      vec3 c=mix(vec3(.024,.038,.064),vec3(.13,.176,.225),step(.03,l));
      c=mix(c,vec3(.49,.499,.541),smoothstep(.3,.88,l));
      gl_FragColor=vec4(c*shade,1.);
      #include <colorspace_fragment>
    }`
  })
}
export function impacts(scene:T.Group){
  const root=group(scene,'Impact choreography')
  const max=36000,positions=new T.BufferAttribute(new Float32Array(max*3),3)
  const colors=new T.BufferAttribute(new Float32Array(max*4),4)
  const lines=new T.BufferGeometry()
  lines.setAttribute('position',positions);lines.setAttribute('color',colors)
  const streak=new T.Mesh(lines,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false}))
  streak.frustumCulled=false;streak.renderOrder=8;root.add(streak)
  const shards=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),rockMaterial(),360)
  shards.frustumCulled=false;root.add(shards)
  const dust=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:0xd1dbe2,transparent:true,opacity:.29,depthWrite:false}),160)
  dust.frustumCulled=false;root.add(dust)
  const piece=new T.Object3D()
  const place=(m:T.InstancedMesh,x:number,y:number,z:number,w:number,h:number,d:number,r:number)=>{
    if(m.count>=m.instanceMatrix.count)return
    piece.position.set(x,y,z);piece.rotation.set(r*.49,r*1.4,r)
    piece.scale.set(w,h,d);piece.updateMatrix()
    m.setMatrixAt(m.count++,piece.matrix)
  }
  let ix=0
  const white=new T.Color(0xfffef2),fire=new T.Color(0xffb323),ink=new T.Color(0x162034)
  const blue=new T.Color(0x5dfaff),red=new T.Color(0xff3315)
  function vertex(p:T.Vector3,color:T.Color,a:number){
    positions.setXYZ(ix,p.x,p.y,p.z);colors.setXYZW(ix,color.r,color.g,color.b,a);ix++
  }
  function ray(p:T.Vector3,end:T.Vector3,across:T.Vector3,c:T.Color,a:number,fade=0){
    vertex(p.clone().add(across),c,a);vertex(p.clone().sub(across),c,a)
    vertex(end,c,a*(1-fade))
  }
  function ring(p:T.Vector3,r:number,width:number,c:T.Color,a:number,vertical=false,tilt=0){
    const point=(angle:number,radius:number)=>{
      const dx=cos(angle)*radius,dz=sin(angle)*radius
      return p.clone().add(vertical?vec(tilt*dx,dx,dz):vec(dx,0,dz))
    }
    for(let i=0;i<48;i++){
      const t=i*PI/24,h=(i+1)*PI/24
      const l=point(t,r),k=point(h,r),m=point(t,r+width),n=point(h,r+width)
      vertex(l,c,a);vertex(m,c,0);vertex(k,c,a);vertex(k,c,a);vertex(m,c,0);vertex(n,c,0)
    }
  }
  const ruin=group(root,'Shattered skyline')
  const towers:T.Group[]=[]
  const wall=new T.BoxGeometry(1,1,1)
  for(let j=0;j<3;j++){
    const tower=group(ruin,'Tower')
    const panel=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>{
      const m=new T.Mesh(wall,new T.MeshBasicMaterial({color}))
      m.position.set(x,y,z);m.scale.set(w,h,d);tower.add(m)
    }
    panel(0,-2.62,-.45,1.13,3.58,1.9,0x432335)
    panel(0,2.11,-.45,1.13,2.06,1.9,0x542334)
    panel(0,0,-1.11,1.13,2.71,.7,0x1e1929)
    for(let i=-10;i<9;i++){
      if(i>=-2&&i<=3)continue
      panel(0,i*.33,.51,1.128,.143,.018,0x241b2e)
      panel(-.571,i*.33,.09,.022,.143,1.12,0x963532)
      panel(-.218,i*.33,.528,.046,.109,.012,0xff9846)
    }
    for(let i=0;i<5;i++)panel(-.54+i*.265,-2.62,.539,.023,3.58,.014,0xa94439)
    towers.push(tower)
  }
  const rock=new T.Mesh(new T.DodecahedronGeometry(1,1),rockMaterial())
  root.add(rock)
  function draw(move:Action,t:number,camera:T.PerspectiveCamera){
    let shake=0,flash=0
    ix=0;shards.count=0;dust.count=0
    const right=vec(1,0,0).applyQuaternion(camera.quaternion),up=vec(0,1,0).applyQuaternion(camera.quaternion)
    const eye=vec(0,0,1).applyQuaternion(camera.quaternion)
    const boosted=move.boost
    for(const [time,kind,x,y,q=1,dir=1] of move.events){
      const u=t-time
      if(u<0||u>2.15)continue
      const origin=vec(x,y,.123)
      const accent=boosted?blue:kind==='flash'?red:fire
      const ground=kind==='floor'||kind==='crush'
      if(kind==='wave'){
        if(u>.52)continue
        const d=u/.52,k=1-d*d
        const p=vec(x+u*5.485*dir,y,.034)
        ring(p,(.26+.91*Math.sqrt(d))*q,-.16*q,white,k,true)
        ring(p.clone().add(vec(-.065*dir,0,0)),(.26+.92*Math.sqrt(d))*q,.09*q,boosted?blue:white,k*.66,true)
        for(let j=0;j<22;j++){
          const a=j*2.4,r=q*(.21+.76*Math.sqrt(d))
          const b=p.clone().add(vec(0,r*sin(a),r*cos(a)))
          ray(b,b.clone().add(vec(-dir*(.2+.62*rand(j)),0,0)),vec(0,.052*sin(a),.052*cos(a)),white,.71*k,1)
        }
        continue
      }
      if(kind==='burst'||kind==='rush'||kind==='charge'){
        if(u>.496)continue
        const v=u/.496,k=1-v
        if(kind==='charge'){
          for(let j=0;j<32;j++){
            const a=j*2.398,r=1.3-.89*v
            const p=origin.clone().add(vec(cos(a)*r,sin(a)*r,-.15))
            ray(p,p.clone().add(vec(cos(a)*1.41,sin(a)*1.41,.13)),vec(-sin(a)*.018,cos(a)*.018,0),j%3?white:accent,k*.57,.81)
          }
        }else{
          ring(origin,.12+Math.pow(v,.65)*q,-.109,white,k,true,.22)
          for(let j=0;j<21;j++){
            const p=origin.clone().add(vec(dir*(v*1.8+rand(j*3)),rnd(j)*.618,rnd(j+8)*.4))
            ray(p,p.clone().add(vec(-dir*(.75+rand(j)*1.8),-.1,0)),vec(0,.016*rand(j),0),j%3?white:accent,k*.74,.93)
          }
        }
        continue
      }
      const dur=ground?.29:.232
      shake=Math.max(shake,q*Math.max(0,1-u/.304)**2)
      flash=Math.max(flash,Math.max(0,1-u/.096)*q)
      if(u<dur){
        const ratio=u/dur,r=(.18+.59*Math.sqrt(ratio))*q
        for(let j=0;j<26;j++){
          const a=j*2.397+.317*rand(6*j),d=right.clone().multiplyScalar(cos(a)).addScaledVector(up,sin(a))
          if(ground&&d.y<-.04)continue
          const w=.012+.043*rand(j+7),p=origin.clone().addScaledVector(d,r*ratio*.525)
          const across=d.clone().cross(eye).multiplyScalar(w*(1-ratio)*q)
          const end=origin.clone().addScaledVector(d,r*(.52+1.1*rand(j)))
          ray(p,end,across,j%3===0?white:accent,1-ratio)
          ray(p,end.clone().lerp(p,.37),across.multiplyScalar(.57),white,1-ratio**2)
        }
        if(!ground){
          ring(origin,.075+.62*Math.sqrt(ratio)*q,-.082,white,.69*(1-ratio),true,.52*dir)
        }
      }
      if(ground){
        const p=vec(x,.024,.022)
        if(u<.58){
          ring(p,q*(.25+Math.sqrt(u)*2),-.159,white,1-u/.58)
          ring(p,q*(.08+Math.sqrt(u)*1.72),.041,white,.66*(1-u/.58))
        }
        for(let j=0;j<17;j++){
          const a=j*2.404+time,l=(.46+rand(j)*.67)*q
          const dir=vec(sin(a),0,cos(a)),across=vec(dir.z,0,-dir.x)
          const end=p.clone().addScaledVector(dir,l)
          const mid=p.clone().addScaledVector(dir,l*.48).addScaledVector(across,rnd(j)*.088)
          const width=across.clone().multiplyScalar(.026*(1-u/2.15))
          ray(p,mid,width,ink,.79);ray(mid,end,width.multiplyScalar(.56),ink,.92)
        }
      }
      if(ground||kind==='flash'){
        for(let j=1;j<=36;j++){
          const a=j*2.39+time,k=rand(j),speed=(.56+k*2.35)*q
          const fall=Math.max(0,u*(2.1+rand(j+11)*3.61)*q-7.84*u*u)
          const d=.071+speed*Math.min(.72,u)
          const size=(.029+.065*rand(j+5))*q*(1-ease(u,.73,1.67))
          place(shards,x+cos(a)*d,y+fall+size*.45-.033,d*sin(a),size,size*.66,size*1.12,23* Math.min(u,.72)+a)
          if(u<.94&&j<18){
            const w=(.129+.241*rand(j+1))*q*sin(PI*Math.sqrt(u/.94))
            place(dust,x+cos(a)*d,Math.max(.01,y+.35*u),d*sin(a),w*1.56,w,w,j)
          }
        }
      }
    }
    ruin.visible=!!move.ultimate&&t>3.43&&t<6.17
    if(ruin.visible){
      for(const [i,tower] of towers.entries()){
        const v=t-[4.03,4.744,5.455][i]
        tower.visible=abs(v)<.54
        if(!tower.visible)continue
        const x=[2.12,2.66,3.35][i]-v*10.75
        const y=[4.575,4.78,4.532][i]
        tower.position.set(x,y,0)
        for(let j=0;j<45;j++){
          const d=Math.max(0,v),a=j*2.39,r=d*(2.9+rand(j)*6)
          const p=(j%5-2)*.236+r*cos(a)
          const h=(Math.floor(j/5)-4)*.22+r*sin(a)-4*d*d
          place(shards,x+p+4*d,y+h,.317+1.84*d*rnd(j),.195,.2,.245,d*13+j)
        }
      }
      for(let j=0;j<34;j++){
        const p=vec(((rand(j)+8-t*1.9)%1)*6+.45,4.44+1.47*rnd(j+3),rnd(j+4))
        ray(p,p.clone().add(vec(-.63-2*rand(j),.04,0)),vec(0,.008+.012*rand(j),0),j%4?fire:white,.68,.92)
      }
    }
    rock.visible=!!move.ultimate&&t>=7.18&&t<9.23
    if(rock.visible){
      const fall=ease(t,8.494,9.162),size=ease(t,7.18,7.59)*(1-ease(t,9.156,9.23))
      rock.position.set(1.566+fall*1.29,5.52-.46*ease(t,7.88,8.46)-fall*4.05,-.13)
      rock.rotation.set(t*.25,t*.3,fall*2.4);rock.scale.set(1.861*size,1.416*size,1.61*size)
    }
    lines.setDrawRange(0,ix);positions.needsUpdate=colors.needsUpdate=true
    shards.instanceMatrix.needsUpdate=dust.instanceMatrix.needsUpdate=true
    return {shake,flash}
  }
  return {root,draw}
}
function rnd(j:number){return rand(j+43)*2-1}
