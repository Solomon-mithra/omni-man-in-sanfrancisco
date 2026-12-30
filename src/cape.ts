import * as T from 'three'
import {solid} from './ink'
import type {Point} from './ink'
import type {Hero} from './hero'

// Cross sections of one half of the shoulder drape, from the back of
// the collar around to its front fastening. Each row shares the next seam.
const shoulders:Point[][]=[
  [[0,.631,-.114],[.043,.631,-.109],[.085,.627,-.083],[.107,.623,-.039],[.108,.616,.012],[.101,.605,.062],[.075,.568,.089]],
  [[0,.625,-.133],[.055,.625,-.124],[.107,.617,-.095],[.134,.611,-.049],[.144,.602,.018],[.14,.586,.079],[.139,.558,.085]],
  [[0,.611,-.151],[.062,.609,-.143],[.125,.602,-.115],[.172,.603,-.061],[.182,.594,.006],[.192,.582,.061],[.195,.552,.069]],
  [[0,.588,-.174],[.067,.59,-.162],[.128,.586,-.141],[.187,.58,-.107],[.218,.586,-.069],[.23,.581,-.023],[.238,.551,.035]],
  [[0,.559,-.193],[.064,.563,-.186],[.131,.568,-.168],[.194,.562,-.143],[.225,.565,-.113],[.248,.575,-.082],[.257,.572,-.033]],
  [[0,.524,-.216],[.06,.525,-.209],[.121,.529,-.196],[.179,.535,-.168],[.228,.539,-.154],[.265,.548,-.131],[.282,.551,-.102]],
  [[0,.48,-.228],[.052,.48,-.227],[.104,.481,-.222],[.156,.485,-.211],[.208,.486,-.195],[.26,.48,-.177],[.312,.48,-.171]]
]

// In chest space, the fabric is always behind the body in -Z. A tangent
// paraboloid gives a continuous, conservative depth over each moving ellipsoid.
function envelope(h:Hero) {
  const volumes:{node:T.Object3D,local:T.Vector3,p:T.Vector3,rx:number,ry:number,rz:number}[]=[]
  const add=(node:T.Object3D,center:Point,w:number,y=w,d=w)=>{
    volumes.push({node,local:new T.Vector3(...center),p:new T.Vector3(),rx:1/w**2,ry:1/y**2,rz:d})
  }
  add(h.chest,[0,.385,0],.329,.254,.195)
  add(h.chest,[0,.198,0],.25,.18,.185)
  add(h.root,[0,-.021,0],.222,.178,.174)
  for(const {upper,lower,hand} of h.arms){
    add(upper,[0,-.021,0],.144)
    add(upper,[0,-.161,0],.121)
    add(upper,[0,-.259,0],.115)
    add(lower,[0,-.067,0],.137)
    add(lower,[0,-.171,0],.108)
    add(hand,[0,-.035,0],.123)
    add(hand,[0,-.102,0],.112)
  }
  for(const {hip,shin,ankle} of h.legs){
    add(hip,[0,-.098,.008],.184)
    add(hip,[0,-.233,.018],.177)
    add(hip,[0,-.365,0],.149)
    add(shin,[0,-.033,0],.133)
    add(shin,[0,-.17,-.022],.144)
    add(shin,[0,-.297,-.018],.133)
    add(ankle,[0,-.04,.022],.135)
    add(ankle,[0,-.056,.141],.133)
  }
  const inv=new T.Matrix4()
  function update(){
    h.root.updateMatrixWorld()
    inv.copy(h.chest.matrixWorld).invert()
    for(const v of volumes)v.p.copy(v.local).applyMatrix4(v.node.matrixWorld).applyMatrix4(inv)
  }
  function behind(x:number,y:number,z:number){
    for(let i=0;i<volumes.length;i++){
      const v=volumes[i]
      if(z<v.p.z-v.rz-.012)continue
      const q=(x-v.p.x)**2*v.rx+(y-v.p.y)**2*v.ry
      const limit=v.p.z-v.rz*(1-.5*q)
      const blend=Math.max(0,.02-Math.abs(limit-z))
      z=Math.min(z,limit)-blend*blend/.08
    }
    return z
  }
  return {update,behind}
}

export function makeCape(h:Hero){
  const parent=h.chest
  const guard=envelope(h)
  const pins=(shoulders.length-1)*3,rows=32,cols=40,geo=new T.PlaneGeometry(1,1,cols,rows+pins)
  const fabric=solid(parent,geo,'red',0)
  fabric.name='Cape'
  const lining=solid(parent,geo,'darkred',0)
  fabric.material=fabric.material.clone()
  lining.material=lining.material.clone()
  fabric.material.side=T.BackSide
  lining.material.side=T.FrontSide
  lining.name='Lining'
  const relaxedFold={value:0}
  for (const m of [lining.material,fabric.material]){
    m.uniforms.relaxedFold=relaxedFold
    m.vertexShader='varying vec2 cloth;'+m.vertexShader.replace('void main(){','void main(){cloth=uv;')
    m.fragmentShader='uniform float relaxedFold; varying vec2 cloth;'+m.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
      float f=abs(cloth.x-.5)*2.;
      float stripe=smoothstep(.82,1.,f);
      float fold=sin(21.*cloth.x+2.*cloth.y);
      float bounce=smoothstep(.16,.49,1.-cloth.y);
      float hem=1.-smoothstep(.0,.052,cloth.y);
      float drape=1.-smoothstep(.58,.98,cloth.y);
      ink*=mix(1.,.70+.26*smoothstep(.1,.8,f)+.15*fold,drape);
      ink*=mix(1.,.64+.36*bounce,drape);
      ink=mix(ink,vec3(.93,.112,.067),(.24*stripe+.11*hem)*drape);
      float flute=cos(30.*cloth.x-3.1*cloth.y+2.1*sin(7.*cloth.x));
      ink*=1.-.24*drape*smoothstep(.68,.96,flute);
      ink+=vec3(.07,.012,.008)*drape*(1.-smoothstep(-.91,-.56,flute));
      // Light reflected from the ground reaches the inside of the hem.
      if(gl_FrontFacing){
        float up=1.-smoothstep(.14,.64,cloth.y+.109*fold);
        vec3 bounced=mix(vec3(.093,.0036,.016),vec3(.914,.139,.122),up);
        ink=mix(ink,bounced,drape*(.36+.29*stripe+.114*up));
      }
      float valley=1.-smoothstep(.18,.72,flute);
      ink*=1.-.32*valley*drape;
      ink*=mix(vec3(1.),vec3(.78,.49,.52),drape);
      ink+=vec3(.084,.018,.006)*smoothstep(.79,.97,f)*drape;
      if(gl_FrontFacing){
        float low=1.-smoothstep(.04,.40,cloth.y+.045*fold);
        ink=mix(ink,vec3(.975,.204,.149),.34*low*(1.-stripe));
      }
      float lip=1.-smoothstep(.015,.13,cloth.y);
      float inner=smoothstep(.77,.80,cloth.x)*(1.-smoothstep(.822,.851,cloth.x));
      if(!gl_FrontFacing)ink=mix(ink,vec3(1.,.27,.123),.86*inner*lip*relaxedFold);
      float fluteShadow=1.-smoothstep(.001,.084,abs(cloth.x-.864-.056*cloth.y));
      ink*=1.-.64*fluteShadow*drape*relaxedFold;
      // Grazing light through the outer fold on the sunward edge.
      float sunward=1.-smoothstep(-.86,.08,dot(normalize(n),vec3(1.,0.,0.)*mat3(viewMatrix)));
      ink+=vec3(.47,.076,.012)*smoothstep(.88,1.,f)*sunward*drape;
      ink*=1.-.32*smoothstep(.976,1.,f)*drape;
      ink*=1.-.42*(1.-smoothstep(.002,.009,cloth.y));
      gl_FragColor=vec4(ink,1.);`)
  }
  fabric.frustumCulled=false;lining.frustumCulled=false
  const attribute=geo.getAttribute('position')
  const spring=new Array<number>(rows+1).fill(.53)
  const vel=spring.map(()=>0)
  const outlineGeo=new T.BufferGeometry()
  const border:number[]=[]
  for(let i=pins;i<=rows+pins;i++)border.push(i*(cols+1))
  for(let i=1;i<=cols;i++)border.push((rows+pins)*(cols+1)+i)
  for(let i=rows+pins-1;i>=pins;i--)border.push(i*(cols+1)+cols)
  outlineGeo.setAttribute('position',attribute)
  outlineGeo.setIndex(border)
  const edge=new T.Line(outlineGeo,new T.LineBasicMaterial({color:0x451526}))
  edge.name='Hem';edge.frustumCulled=false;parent.add(edge)

  const curves=shoulders.map(row=>new T.CatmullRomCurve3(row.map(p=>new T.Vector3(...p))))
  const seam:T.Vector3[]=[]
  for(let i=0;i<=cols;i++){
    const u=2*i/cols-1
    const along=new T.CatmullRomCurve3(curves.map(c=>c.getPoint(Math.abs(u))))
    for(let j=0;j<=pins;j++){
      const p=along.getPoint(j/pins)
      p.x*=Math.sign(u)*(1-.091*T.MathUtils.smoothstep(Math.abs(p.x),.083,.233))
      attribute.setXYZ(j*(cols+1)+i,p.x,p.y,p.z)
      if(j===pins)seam.push(p)
    }
  }
  // Turn the shoulder hems down onto the suit so the edge has depth in profile.
  for(const s of [-1,1]){
    const vertices:number[]=[],indices:number[]=[]
    for(let j=0;j<=pins;j++){
      const i=j*(cols+1)+(s===1?cols:0)
      const x=attribute.getX(i),y=attribute.getY(i),z=attribute.getZ(i)
      const inset=.018*Math.sin(Math.PI*j/pins)
      vertices.push(x,y,z,x-.14*s*inset,y-inset,z-.36*inset)
      const k=2*j
      if(j)indices.push(k-2,k-1,k,k-1,k+1,k)
    }
    const turn=new T.BufferGeometry()
    turn.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    turn.setIndex(indices);turn.computeVertexNormals()
    const hem=solid(parent,turn,'red',0)
    hem.name='Shoulder hem'
  }
  const columns=seam.map((p,i)=>{
    const u=2*i/cols-1
    return {u,p,edge:T.MathUtils.smoothstep(Math.abs(u),.61,1.),
      side:T.MathUtils.smoothstep(u,.36,.98),
      roll:Math.exp(-(((u-.56)/.083)**2)),trough:Math.exp(-(((u-.682)/.091)**2))}
  })
  return function(t:number,dt:number,glide:number,bank:number,brake:number,combat=false){
    guard.update()
    const basis=h.chest.matrixWorld.elements
    const floor=(x:number,y:number,z:number)=>x*basis[1]+y*basis[5]+z*basis[9]+basis[13]
    // The shoulder section directs the flow away from the back. The
    // returning bend rolls the hem forward as the slipstream slows down.
    const air=1-glide, arch=combat?.936:.585
    const length=(combat?1.446:1.524)+.013*glide
    relaxedFold.value=combat?0:air
    let cy=.48,cz=-.228
    for(let j=0;j<=rows;j++){
      const f=j/rows
      const wind=t*3.1-f*7
      const bend=arch+.133*f-1.22*T.MathUtils.smoothstep(f,.44,1)
      const desired=air*(bend+.107*Math.sin(wind))
        +glide*(.107+.105*Math.sin(wind*1.7))+.256*Math.exp(-f*12)+brake*.86
      const target=j===0?desired:desired*.52+.48*spring[j-1]
      const k=17-5*f
      const dt0=Math.min(.035,dt)
      vel[j]+=(k*k*(target-spring[j])-1.65*k*vel[j])*dt0
      spring[j]+=vel[j]*dt0
      if(j===0)continue
      cy-=Math.cos(spring[j])*length/rows
      cz-=Math.sin(spring[j])*length/rows
      const flare=(combat?.083+.036*glide:.654-.412*glide)*Math.pow(f,.9)
      const eased=T.MathUtils.smoothstep(f,0,.23)
      // A crosswind fans the far edge out from the glove. Below it the
      // cloth turns back on itself, exposing the lighter reverse at the hem.
      const relaxed=relaxedFold.value
      const fan=relaxed*T.MathUtils.smoothstep(f,.19,.62)*(1-T.MathUtils.smoothstep(f,.59,1))
      const fall=relaxed*f*f
      const lateral=.102*Math.sin(t*1.4-f*2.2)+.075+bank*.29
      const slip=combat?-.126*air*eased*(1.-.84*f*f):.13*air*f*f
      for(let i=0;i<=cols;i++){
        const {u,p,edge,side,roll,trough}=columns[i]
        const hem=f*f*(.059*Math.sin(u*5+wind*.28)+.144*u*u+.045*u+.092*edge)
        const wave=.05*Math.sin(u*7.7+f*2+t*.85)+.029*Math.cos(u*13.1-2*f+t*.5)+.037*Math.sin(wind+u*4)
        const curl=air*edge*f*f
        const fold=fall*(.245*roll-.077*trough)
        const x=p.x+flare*u+f*f*lateral
          -curl*u*.061+.158*fan*side+.47*fold-.054*side*fall
        let y=cy+hem+(p.y-.48)*(1-eased)-fall*(.238*side+.122*trough-.032*roll)
        const z=cz+slip+(p.z+.228)*(1-eased)+(.061+(.19-.15*glide)*f)*u*u*eased
          +curl*(combat?.108:.395)+wave*(.23*eased+1.31*f)+.303*fan*side+.77*fold
        let rear=guard.behind(x,y,z)
        if(combat){
          const depth=.038-floor(x,y,rear)
          if(depth>0){
            // Gather excess fabric behind the figure when the hem meets the floor.
            y+=depth*basis[5]
            rear+=depth*basis[9]-.32*depth
            rear=guard.behind(x,y,rear)
          }
        }
        attribute.setXYZ((j+pins)*(cols+1)+i,x,y,rear)
      }
    }
    attribute.needsUpdate=true
    geo.computeVertexNormals()
  }
}
