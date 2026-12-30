import * as T from 'three'
import type {Segment,Junction} from './sfStreets'
import type {CityLight} from './cityLight'
import {atmosphere} from './sfSky'

// The curb, concrete and poles share the height sampler used by moving traffic.
function distanceSq(x:number,z:number,a:Segment){
  const u=x-a.x,v=z-a.z
  const t=Math.max(0,Math.min(1,(a.dx*u+a.dz*v)/(a.length*a.length)))
  return (u-a.dx*t)**2+(v-a.dz*t)**2
}

const lighting=`
  ${atmosphere}
  uniform sampler2D skyline;
  uniform vec2 origin;
  varying vec3 world,tint;
  void main(){
    vec3 rgb=tint;
    #ifdef LOCAL_SHADOW
      vec2 uv=(world.xz-origin+vec2(.5,-.375)*world.y)/448.+.5;
      float shade=smoothstep(.81,1.32,texture2D(skyline,uv).r*170.-world.y);
      shade*=1.-smoothstep(.412,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
      rgb*=mix(vec3(1.),vec3(.32,.44,.57),shade);
    #endif
    gl_FragColor=vec4(airPerspective(rgb,world),1.);
    #include <colorspace_fragment>
  }`

export function streetFixtures(parent:T.Group,ground:(x:number,z:number)=>number,light?:CityLight){
  const shared={defines:light?{LOCAL_SHADOW:1}:{},uniforms:{...light?.uniforms},fragmentShader:lighting}
  const capacity=6400
  const lamp=new T.InstancedMesh(new T.BoxGeometry(),new T.ShaderMaterial({
    ...shared,vertexShader:`
      ${atmosphere}
      varying vec3 world,tint;
      void main(){
        world=(instanceMatrix*vec4(position,1.)).xyz;
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        vec3 shade=vec3(.32,.41,.52)+vec3(.91,.81,.62)*max(0.,dot(n,baySun));
        tint=instanceColor*mix(shade,vec3(1.38),step(.94,max(instanceColor.r,instanceColor.g)));
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`}),capacity)
  lamp.name='Streetlights and intersection signals'
  const transform=new T.Object3D(),paint=new T.Color()
  lamp.count=0;lamp.setColorAt(0,paint);lamp.frustumCulled=false
  const slots=9600
  const geometry=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(slots*12),3)
  const shade=new T.BufferAttribute(new Uint8Array(slots*12),3,true)
  const faces=new Uint16Array(slots*6)
  for(let i=0;i<slots;i++){
    const n=4*i
    faces.set([n,n+1,n+2,n,n+2,n+3],6*i)
  }
  geometry.setAttribute('position',pos)
  geometry.setAttribute('shade',shade)
  geometry.setIndex(new T.BufferAttribute(faces,1))
  geometry.setDrawRange(0,0)
  const curbs=new T.Mesh(geometry,new T.ShaderMaterial({
    ...shared,side:T.DoubleSide,vertexShader:`
      attribute vec3 shade;
      varying vec3 world,tint;
      void main(){
        world=position;tint=shade;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`}))
  curbs.name='Raised concrete sidewalks and curb faces'
  curbs.frustumCulled=false
  parent.add(lamp,curbs)
  function poles(center:T.Vector2,local:Segment[],junctions:Junction[]){
    let count=0
    const occupied=new Set<number>()
    const fixture=(x:number,z:number,line:Segment,side:number,signal:boolean)=>{
      if((x-center.x)**2+(z-center.y)**2>165**2||count>capacity-20)return
      const y=ground(x,z)
      if(y<.35)return
      const key=Math.round(x*.45)+3000*Math.round(z*.45)
      if(occupied.has(key))return
      occupied.add(key)
      const c=line.dz/line.length,s=line.dx/line.length,yaw=Math.atan2(s,c)
      function box(u:number,v:number,t:number,w:number,h:number,d:number,tint:number,tilt=0){
        transform.position.set(x+u*c+t*s,y+v,z-u*s+t*c)
        transform.rotation.set(0,yaw,tilt,'YXZ');transform.scale.set(w,h,d);transform.updateMatrix()
        lamp.setMatrixAt(count,transform.matrix);lamp.setColorAt(count++,paint.setHex(tint))
      }
      const steel=0x798484,base=0x3b494c
      const top=signal?2.92:2.57
      box(0,.122,0,.157,.38,.157,base)
      box(0,top*.5,0,.064,top,.064,steel)
      box(-side*.321,top+.111,0,.755,.048,.051,0x8b969b,-side*.333)
      box(-side*.889,top+.237,0,.51,.082,.184,base)
      box(-side*.905,top+.179,0,.374,.046,.154,0xfff0c9)
      if(signal){
        const u=-side*1.065
        box(-side*.583,1.959,0,1.26,.068,.069,steel)
        box(u,1.785,0,.256,.58,.166,0xe3a123)
        box(u,1.785,0,.201,.524,.217,0x182328)
        const go=Math.abs(line.dx)>Math.abs(line.dz)
        for(let lens=0;lens<3;lens++){
          const tint=lens===0&&!go?0xff3b21:lens===2&&go?0x62ffa4:0x344046
          box(u,1.942-.157*lens,0,.11,.106,.224,tint)
        }
        box(side*.207,1.33,0,.55,.148,.038,0x227445)
        box(side*.207,1.341,0,.381,.032,.046,0xe7e9dc)
      }
    }
    // Give the signal assemblies priority over ordinary lamp posts.
    for(const {a,b,x,z} of junctions){
      if(a.width<5&&b.width<5)continue
      for(const [line,across] of [[a,b],[b,a]]){
        const side=Math.sign(crossProduct(line,across))||1
        const u=side*(line.width*.5+.183),v=across.width*.5+.241
        fixture(x+(u*line.dz+v*line.dx)/line.length,z+(-u*line.dx+v*line.dz)/line.length,line,side,true)
      }
    }
    // Sample fixed positions along each street so nothing drifts when the
    // local visibility window follows the player.
    for(const a of local){
      const pitch=a.width>5?13.7:18.1
      const start=((center.x-a.x)*a.dx+(center.y-a.z)*a.dz)/a.length
      for(let t=Math.max(0,Math.floor((start-226)/pitch))*pitch+5.73;t<Math.min(a.length-1,start+226);t+=pitch){
        const side=(Math.floor(t/pitch)+a.id)%2?1:-1,u=side*(a.width*.5+.206)
        const x=a.x+(a.dx*t+a.dz*u)/a.length,z=a.z+(a.dz*t-a.dx*u)/a.length
        if(junctions.some(j=>(x-j.x)**2+(z-j.z)**2<22.1))continue
        fixture(x,z,a,side,false)
      }
    }
    lamp.count=count
    lamp.instanceColor!.needsUpdate=lamp.instanceMatrix.needsUpdate=true
  }
  function walks(center:T.Vector2,local:Segment[]){
    let n=0
    const vertex=(x:number,y:number,z:number,b:number)=>{
      pos.setXYZ(n,x,y,z);shade.setXYZ(n++,b,b*.972,b*.919)
    }
    for(const a of local){
      const xDir=a.dx/a.length,zDir=a.dz/a.length
      const neighboring=local.filter(b=>b.id!==a.id&&
        Math.abs(a.x+a.dx*.5-b.x-b.dx*.5)<9+(Math.abs(a.dx)+Math.abs(b.dx))*.5&&
        Math.abs(a.z+a.dz*.5-b.z-b.dz*.5)<9+(Math.abs(a.dz)+Math.abs(b.dz))*.5)
      const target=(center.x-a.x)*xDir+(center.y-a.z)*zDir
      const step=1.09
      const start=Math.max(0,Math.floor((target-76)/step))*step
      const stop=Math.min(a.length,target+76)
      for(const side of [-1,1]){
        const inset=side*(a.width*.5+.013)
        const x0=a.x+inset*zDir,z0=a.z-inset*xDir
        const du=side*.725*zDir,dv=-side*.725*xDir
        for(let t=start;t<stop&&n<slots*4-12;t+=step){
          const t1=Math.min(t+step-.012,stop)
          if(t1-t<.16)continue
          const x=x0+t*xDir,z=z0+t*zDir,X=x0+t1*xDir,Z=z0+t1*zDir
          if((x-center.x)**2+(z-center.y)**2>57**2)continue
          const px=(x+X+du)*.5,pz=(z+Z+dv)*.5
          if(neighboring.some(b=>distanceSq(px,pz,b)<(b.width*.5+.55)**2))continue
          const y=ground(x,z)+.056,Y=ground(X,Z)+.056
          if(y<.35||Y<.35)continue
          const r=ground(x+du,z+dv)+.055,R=ground(X+du,Z+dv)+.055
          const v=.41+.049*Math.cos(t*42.9+a.id)
          vertex(x,y,z,v);vertex(X,Y,Z,v);vertex(X+du,R,Z+dv,v);vertex(x+du,r,z+dv,v)
          vertex(x,y,z,.211);vertex(X,Y,Z,.211);vertex(X,Y-.15,Z,.06);vertex(x,y-.15,z,.06)
          vertex(x+du,r,z+dv,.21);vertex(X+du,R,Z+dv,.21)
          vertex(X+du,R-.16,Z+dv,.06);vertex(x+du,r-.16,z+dv,.06)
        }
      }
    }
    geometry.setDrawRange(0,n/4*6)
    pos.needsUpdate=shade.needsUpdate=true
  }
  return {poles,walks}
}
function crossProduct(a:Segment,b:Segment){return a.dx*b.dz-a.dz*b.dx}
