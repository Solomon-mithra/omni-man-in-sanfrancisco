import * as T from 'three'
import {atmosphere} from './sfSky'
import type {CityLight} from './cityLight'
import inventory from './sfTrees.json'

type TerrainHeight=(x:number,z:number)=>number
type Plant={x:number,z:number,y:number,radius:number,h:number,kind:number}
const seedRandom=(s:number)=>()=>{s=s*16807%2147483647;return s/2147483647}

// Four different leaf clusters for broadleaf, palm, conifer and coastal cypress.
// The alpha atlas covers the outer branches. Trunks and major forks are solid.
function foliage(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=256
  const ctx=canvas.getContext('2d')!
  const rand=seedRandom(356)
  function cluster(x:number,y:number,w:number,h:number,brightness:number){
    for(let j=0;j<202;j++){
      const a=rand()*Math.PI*2,t=Math.sqrt(rand())
      const u=x+w*t*Math.cos(a),v=y+h*t*Math.sin(a)
      const color=brightness*(.74+.61*rand())*(1-(v-y)*.009)
      ctx.fillStyle='rgb('+Math.round(color*86)+','+Math.round(color*111)+','+Math.round(color*62)+')'
      ctx.beginPath()
      ctx.ellipse(u,v,1.33+rand()*3.67,1.65+rand()*2.41,rand()*3.14,0,Math.PI*2)
      ctx.fill()
    }
  }
  for(let k=0;k<4;k++){
    ctx.save();ctx.translate(k*256,0)
    ctx.beginPath();ctx.rect(2,2,252,252);ctx.clip()
    ctx.lineCap='round'
    if(k===1){
      for(let j=0;j<26;j++){
        const d=j%2===0?1:-1
        const dx=d*(54+rand()*69),dy=-94+rand()*159
        ctx.strokeStyle=['#435831','#51602b','#818d3b','#647630'][j%4]
        for(let n=0;n<45;n++){
          const t=n/45,x=128+dx*t,y=131+dy*t-61*t*(1-t)
          ctx.lineWidth=2+rand()*1.7
          ctx.beginPath();ctx.moveTo(x,y)
          ctx.lineTo(x+d*(11-8*t),y+(10+rand()*25)*(1-t*.6))
          ctx.stroke()
        }
      }
    }else{
      const n=k===2?41:29
      for(let j=0;j<n;j++){
        const t=1-j/n,a=j*2.39996
        const y=k===3?77+t*86:k===2?26+183*t:48+t*131
        const reach=k===3?74:k===2?59*t:60*Math.sin(t*2.76+.14)
        const x=128+Math.cos(a)*reach*(.54+rand()*.62)
        ctx.strokeStyle='#554c3d';ctx.lineWidth=2.93
        ctx.beginPath();ctx.moveTo(128,202);ctx.lineTo(x,y);ctx.stroke()
        const w=k===2?11+25*t:23+rand()*16
        cluster(x,y,w,k===3?19:k===2?15:29,(1.32-.64*t)*(.84+.25*rand()))
      }
    }
    ctx.restore()
  }
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2
  return tex
}

function branches(){
  const vertices:number[]=[],coords:number[]=[],faces:number[]=[]
  function quad(pts:number[],uv:number[]){
    const i=vertices.length/3
    vertices.push(...pts);coords.push(...uv)
    faces.push(i,i+1,i+2,i,i+2,i+3)
  }
  // The forked trunk and leaf clusters share one instanced geometry.
  for(let i=0;i<5;i++){
    const a=i*Math.PI*.4,b=a+Math.PI*.4
    const x=Math.cos(a),z=Math.sin(a),u=Math.cos(b),v=Math.sin(b)
    quad([x*.035,-.08,z*.035, u*.035,-.08,v*.035,
          u*.017,.694,v*.017, x*.017,.694,z*.017],[-1,0,-1,0,-1,1,-1,1])
    const dx=.292*x,dz=.292*z
    quad([-.024*z,.218,.024*x,.024*z,.218,-.024*x,
      dx+.013*z,.682,dz-.013*x,dx-.013*z,.682,dz+.013*x],[-1,0,-1,0,-1,1,-1,1])
  }
  for(let i=0;i<3;i++){
    const a=i*Math.PI/3,x=.61*Math.cos(a),z=.61*Math.sin(a)
    quad([-x,.19,-z,x,.19,z,x,1.073,z,-x,1.073,-z],[0,0,1,0,1,1,0,1])
  }
  // Offset upper layers keep foliage full when viewed from directly above.
  quad([-.6,.58,-.55,.6,.66,-.55,.6,.79,.55,-.6,.71,.55],[0,0,1,0,1,1,0,1])
  quad([-.52,.79,-.46,.52,.845,-.46,.52,.744,.46,-.52,.69,.46],[0,0,1,0,1,1,0,1])
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  geometry.setIndex(faces)
  return geometry
}

export function vegetation(parent:T.Group,trees:Int16Array,ground:TerrainHeight,light?:CityLight){
  const plants:Plant[]=[]
  const rand=seedRandom(54789)
  for(let i=0;i<trees.length;i+=2){
    const x=trees[i]/8,z=trees[i+1]/8
    const h=3.32+rand()*3.7,kind=rand()<.53?3:rand()<.65?2:0
    plants.push({x,z,y:ground(x,z),radius:h*(kind===2?.51:.879),h,kind})
  }
  const packed=atob(inventory.data)
  const read=(i:number)=>(packed.charCodeAt(i)|(packed.charCodeAt(i+1)<<8))<<16>>16
  for(let i=0;i<packed.length;i+=6){
    const x=read(i)/8,z=read(i+2)/8,k=read(i+4),kind=k>>6
    const y=ground(x,z)
    if(y<.3)continue
    const h=kind===1?3.14+rand()*1.17:1.26+Math.sqrt(k%64)*.308
    plants.push({x,z,y,radius:h*(kind===0?.63:.477),h,kind})
  }
  // The inventory contains tens of thousands of trees. Keep a small buffer
  // for nearby blocks and let distant foliage merge into the aerial texture.
  const bins=new Map<number,number[]>()
  for(let i=0;i<plants.length;i++){
    const p=plants[i]
    const id=Math.floor(p.x/128)+Math.floor(p.z/128)*64
    if(!bins.has(id))bins.set(id,[])
    bins.get(id)!.push(i)
  }
  const geom=branches()
  const capacity=6400
  const shape=new T.InstancedBufferAttribute(new Float32Array(capacity),1)
  geom.setAttribute('form',shape)
  const material=new T.ShaderMaterial({
    uniforms:{leaves:{value:foliage()},...light?.uniforms},
    defines:light?{LOCAL_SHADOW:1}:{},
    side:T.DoubleSide,alphaToCoverage:true,
    vertexShader:`
      attribute float form;
      varying vec3 world,tint;
      varying vec2 st;
      varying float wood,reach;
      void main(){
        vec3 local=position;
        wood=step(uv.x,-.5);
        reach=instanceMatrix[1][1]>3.31?624.:378.;
        if(form==1.){
          local.y=wood>.5?position.y*1.24:.84+(position.y-.56)*.47;
          if(wood>.5)local.xz*=.67;
        }
        st=vec2((form+clamp(uv.x,.008,.992))*.25,uv.y);
        world=(instanceMatrix*vec4(local,1.)).xyz;
        tint=instanceColor*mix(.57,1.17,local.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      ${atmosphere}
      varying vec3 world,tint;
      varying vec2 st;
      varying float wood,reach;
      uniform sampler2D leaves,skyline;
      uniform vec2 origin;
      void main(){
        vec4 leaf=texture2D(leaves,st);
        float cover=mix(smoothstep(.18,.54,leaf.a),1.,wood);
        if(cover<.08)discard;
        vec3 bark=vec3(.139,.096,.068)*(.76+.27*st.y);
        vec3 ink=mix(leaf.rgb*tint,bark,wood);
        #ifdef LOCAL_SHADOW
          vec2 uv=(world.xz-origin+vec2(.5,-.375)*world.y)/448.+.5;
          float shade=smoothstep(.7,1.46,texture2D(skyline,uv).r*170.-world.y);
          shade*=1.-smoothstep(.418,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
          ink*=mix(vec3(1.),vec3(.32,.444,.644),shade);
        #endif
        float d=distance(cameraPosition,world);
        gl_FragColor=vec4(airPerspective(ink,world),cover*(1.-smoothstep(reach-90.,reach,d)));
        #include <colorspace_fragment>
      }`
  })
  const crowns=new T.InstancedMesh(geom,material,capacity)
  crowns.frustumCulled=false;crowns.name='San Francisco street trees and park canopy'
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    vertexShader:`varying vec2 st;
      void main(){st=uv-.5;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;
      void main(){gl_FragColor=vec4(.012,.021,.028,.54*(1.-smoothstep(.19,.5,length(st))));}`
  }),capacity)
  shade.frustumCulled=false;shade.name='Tree contact shadows'
  const obj=new T.Object3D(),last=new T.Vector3(1e4,1e4,1e4)
  const frustum=new T.Frustum(),projection=new T.Matrix4(),canopy=new T.Sphere()
  const heading=new T.Vector3(),lastHeading=new T.Vector3()
  let lastAspect=0
  const tint=new T.Color()
  crowns.setColorAt(0,tint)
  crowns.onBeforeRender=(_renderer,_scene,camera)=>{
    const eye=camera.position
    camera.getWorldDirection(heading)
    const aspect=camera.projectionMatrix.elements[0]
    if(last.distanceToSquared(eye)<18*18&&lastHeading.dot(heading)>.996&&Math.abs(lastAspect-aspect)<.12)return
    last.copy(eye);lastHeading.copy(heading);lastAspect=aspect
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    let n=0,m=0
    const cx=Math.floor(eye.x/128),cz=Math.floor(eye.z/128)
    for(let a=cx-6;a<=cx+6;a++)for(let b=cz-6;b<=cz+6;b++){
      const batch=bins.get(a+64*b)
      if(!batch)continue
      for(const i of batch){
        const {x,y,z,h,radius,kind}=plants[i]
        const dist=(eye.x-x)**2+(eye.z-z)**2+(eye.y-y)**2
        if(dist>(h>3.31?646**2:400**2)||n>=capacity)continue
        // Leave enough margin for camera travel between vegetation refreshes.
        canopy.center.set(x,y+h*.5,z);canopy.radius=27+.15*Math.sqrt(dist)
        if(!frustum.intersectsSphere(canopy))continue
        obj.position.set(x,y,z);obj.rotation.set(0,i*2.399963,0)
        obj.scale.set(radius,h,radius*.91);obj.updateMatrix()
        crowns.setMatrixAt(n,obj.matrix);shape.setX(n,kind)
        const value=.819+(i%9)*.04
        crowns.setColorAt(n,tint.setRGB(value,value*(.92+i%4*.027),.87+(i%4)*.138))
        n++
        if(dist>142**2)continue
        const a=x+.237*h,b=z-.19*h
        obj.position.set(a,ground(a,b)+.045,b)
        obj.rotation.set(-Math.PI*.5+(ground(a,b+1)-ground(a,b-1))*.5,
          -(ground(a+1,b)-ground(a-1,b))*.5,0)
        obj.scale.set(1.32*radius,1.27*radius,1);obj.updateMatrix()
        shade.setMatrixAt(m++,obj.matrix)
      }
    }
    crowns.count=n;shade.count=m
    const changed=(attribute:T.BufferAttribute,items:number)=>{
      attribute.clearUpdateRanges()
      if(!items)return
      attribute.addUpdateRange(0,items*attribute.itemSize)
      attribute.needsUpdate=true
    }
    changed(shape,n);changed(crowns.instanceMatrix,n)
    changed(crowns.instanceColor!,n);changed(shade.instanceMatrix,m)
  }
  parent.add(crowns,shade)
}
