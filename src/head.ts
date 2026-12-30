import * as T from 'three'
import {section, front, group, patch, solid} from './ink'
import type {Parent,Section,XY,Tone} from './ink'

// Dimensions in millimetres. Landmarks run from the chin up to the crown.
// Keep the superelliptic jaw much flatter across the front than the cheekbones.
const landmarks:Section[]=[
  [-22,28,17,104,0,4],[-21,31,22,100,0,4],[-17,36,31,92,0,3.85],
  [  1,55,56,67,0,3.65],[31,86,94,29,0,3.4],[37,89,98,24,0,3.35],
  [ 60,93,104,16,0,3.2],[92,97,111,7,0,3.05],[112,100,114,2,0,2.9],
  [126,101,115,0,0,2.84],[139,102,113,-2,0,2.75],[147,102,112,-3,0,2.75],
  [158,103,117,-3,0,2.8],[166,103,118,-3,0,2.8],[180,103,116,-4,0,2.75],
  [206,101,114,-5,0,2.65],[231,98,108,-7,0,2.5],[252,85,94,-9],[274,49,55,-14]
]
// Smooth adjoining profile bands before mounting the eyelids, nose and lip.
// Every feature samples the same underlying three-dimensional cheek surface.
const profile:Section[]=[]
for(let i=0;i<landmarks.length-1;i++){
  const a=landmarks[i],b=landmarks[i+1]
  const prev=landmarks[Math.max(0,i-1)],next=landmarks[Math.min(landmarks.length-1,i+2)]
  const height=b[0]-a[0]
  for(let j=0;j<6;j++){
    const t=j/6
    const row=Array.from({length:6},(_,k)=>{
      const val=(r:Section)=>r[k]??(k===5?2.3:0)
      const m0=height*(val(b)-val(prev))/(b[0]-prev[0])
      const m1=height*(val(next)-val(a))/(next[0]-a[0])
      return T.MathUtils.lerp(val(a),val(b),t*t*(3-2*t))+t*(1-t)*((1-t)*m0-t*m1)
    })
    profile.push(row as Section)
  }
}
profile.push(landmarks.at(-1)!)
const mix=T.MathUtils.lerp

// Shape the actual head volume so the cheek hollows, chin and brow
// break the light even when the head turns away from the camera.
function plane(x:number,y:number){
  const ax=Math.abs(x)
  const bump=(a:number,b:number,w:number,h:number)=>Math.exp(-(((ax-a)/w)**2+((y-b)/h)**2))
  return 3*bump(57,116,28,19)-3.6*bump(72,75,17,35)+2*bump(16,6,22,18)
    +3*bump(16,158,14,13)-2.8*bump(42,143,26,12)
    -2*bump(0,34,27,10)+3*bump(25,60,24,18)
}
const skin=(x:number,y:number)=>front(profile,x,y)+plane(x,y)

// The silver temples follow the skull, including the little step at each sideburn.
function temples(skull:T.Mesh<T.BufferGeometry,T.ShaderMaterial>){
  const m=skull.material=skull.material.clone()
  m.fragmentShader=m.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    vec3 p=weave;
    float h=p.y;
    float x=abs(p.x);
    // Stepped sideburns, then a continuous silver band around the nape.
    float temple=39.+clamp((h-121.)*1.05,0.,37.);
    float nape=105.-clamp((-p.z-29.)*.58,0.,47.);
    float grey=min(temple-p.z,h-nape);
    float aa=max(.42,fwidth(grey)*.48);
    if(grey>-aa){
      vec3 silver=mix(vec3(.36,.39,.46),vec3(.735,.755,.79),smoothstep(.02,.105,light));
      float q=p.z-35.;
      float sweep=h+.0046*q*q-.15*q;
      float lock=1.-smoothstep(.15,1.,abs(q)/53.);
      float stroke=min(abs(sweep-205.),abs(sweep-197.+q*.086));
      silver=mix(silver,vec3(.07,.054,.07),lock*(1.-smoothstep(.1,1.6*lock+aa,stroke)));
      vec3 hairline=mix(vec3(.033,.021,.022),silver,smoothstep(1.55-aa,1.55+aa,grey));
      ink=mix(ink,hairline,smoothstep(-aa,aa,grey));
    }
    if(p.z>45.){
      float socket=length(vec2((x-39.)/33.,(h-156.-.22*(x-39.))/9.));
      float shade=1.-smoothstep(.74,1.07,socket);
      ink=mix(ink,vec3(.37,.15,.12),.53*shade);
      float jaw=h-32.+.45*max(p.z-10.,0.);
      ink*=.70+.30*smoothstep(-6.,.8,jaw);
    }
    gl_FragColor=vec4(ink,1.);`)
}

// A continuous hairline and a swept, asymmetric crest. Rings run from the
// widow's peak to the crown. The grey sides are a part of the scalp underneath.
function hair(head:Parent){
  const {abs,cos,sin,PI,pow,sign}=Math
  const sp=(v:number)=>sign(v)*pow(abs(v),.81)
  const hairline:XY[]=[[0,220],[.033,225],[.066,221],
    [.42,233],[.58,239],[.79,231],[1.06,222],[1.44,218],[2.25,195],[3.15,171]]
  const base=(angle:number)=>{
    const i=hairline.findIndex(([a])=>a>=abs(angle))
    const [a,y]=hairline[Math.max(0,i-1)],[b,z]=hairline[i]
    return i===0?y:mix(y,z,(abs(angle)-a)/(b-a))
  }
  const rows=[
    // radius x, radius z, centre z, centre x, height, influence of hairline
    [101,114,-6,0,221,1],[104,117,-6,0,225,1],[106,120,-5,1,239,.86],
    [108,125,-4,0,249,.62],[101,118,-6,-3,266,.42],[88,106,-11,-4,282,.18],
    [62,73,-12,-7,291,.14],[32,45,-16,-12,297,.07],[1,1,-20,-12,298,0]
  ]
  function ring(i:number,a:number,offset=0){
    const [w,d,z,x,h,blend]=rows[i]
    const crest=Math.exp(-((a-.325)**2)/.53)*[0,0,5,12,17,9,3,0,0][i]
    const depth=[0,0,1,1,1,.82,.33,0,0][i]
    const part=a+.087*(i-2.6)
    const lock=(at:number,width:number)=>Math.exp(-(((part-at)/width)**2))
    const strand=depth*(2.82*lock(.48,.21)-2.4*lock(.19,.062)-1.82*lock(-.29,.066)-1.22*lock(.81,.046))
    return new T.Vector3(x+(w+offset)*sp(sin(a))+crest*.32,
      h+(base(a)-221)*blend+crest+offset*.5+strand,z+(d+offset)*sp(cos(a))+crest+strand*.7)
  }
  const xyz:number[]=[],index:number[]=[],n=192
  for(let i=0;i<rows.length;i++){
    for(let j=0;j<n;j++){
      const v=ring(i,2*PI*(j/n-.5))
      xyz.push(v.x,v.y,v.z)
      if(i>0){
        const b=(i-1)*n+j,c=(i-1)*n+(j+1)%n
        index.push(b,c,b+n,c,c+n,b+n)
      }
    }
  }
  for(let j=1;j<n-1;j++)index.push(0,j+1,j,8*n,8*n+j,8*n+j+1)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setIndex(index);g.computeVertexNormals()
  solid(head,g,'hair',.00075)
  // Each lock sweeps out from a buried root, turns over the forehead, then
  // tapers toward the crown. Elliptical cross sections keep the masses broad.
  type Lock=[x:number,y:number,z:number,width:number,depth:number]
  function tuft(path:Lock[],highlight=false){
    const pos:number[]=[],tris:number[]=[]
    const curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>new T.Vector3(x,y,z)))
    const sections=24,sides=16
    for(let i=0;i<=sections;i++){
      const f=i/sections,t=f*(path.length-1),a=Math.min(path.length-2,Math.floor(t))
      const w=mix(path[a][3],path[a+1][3],t-a),d=mix(path[a][4],path[a+1][4],t-a)
      const center=curve.getPoint(f),axis=curve.getTangent(f)
      const v=new T.Vector3(1,0,0).cross(axis).normalize(),u=axis.clone().cross(v)
      for(let j=0;j<sides;j++){
        const angle=2*PI*j/sides
        const p=center.clone().addScaledVector(u,w*cos(angle)).addScaledVector(v,d*sin(angle))
        pos.push(p.x,p.y,p.z)
        if(i>0){
          const o=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides
          tris.push(o,b,o+sides,b,b+sides,o+sides)
        }
      }
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geometry.setIndex(tris);geometry.computeVertexNormals()
    const strand=solid(head,geometry,'hair',.00072)
    if(!highlight)return
    // Two short, tapered highlights turn with the crest.
    const mat=strand.material=strand.material.clone()
    mat.fragmentShader=mat.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
      float h=weave.y;
      float u=weave.x-.16*(h-272.)+.006*(h-272.)*(h-272.);
      float tip=1.-smoothstep(0.,14.,abs(h-271.));
      float streak=min(abs(u-28.),abs(u-37.));
      float brush=1.-smoothstep(.2,1.72,streak);
      ink+=vec3(.099,.091,.09)*brush*tip*smoothstep(86.,111.,weave.z);
      gl_FragColor=vec4(ink,1.);`)
  }
  // The forelock overlaps the right temple. The other two tips leave the
  // crown tangentially, so the forehead reads as a single swept plane.
  tuft([[41,235,84,15,8],[63,252,95,24,14],[77,272,84,18,11],[81,289,66,8,6],[77,301,46,.13,.13]])
  tuft([[8,235,103,12,6],[20,257,122,28,13],[20,279,109,29,12],[14,293,74,24,8],[-2,299,14,.15,.16]],true)
  tuft([[-27,260,73,29,15],[-33,282,63,28,12],[-49,293,49,19,9],[-63,295,39,9,5],[-70,302,21,.12,.15]])
  tuft([[-69,246,63,10,9],[-87,258,46,16,10],[-98,259,23,9,6],[-112,254,-9,.17,.15]])
  // Taper the ink lines against the actual moving curvature of the hair.
  function streak(first:number,last:number,from:number,to:number,width:number,tone:Tone) {
    const pos:number[]=[],tri:number[]=[]
    for(let k=0;k<=20;k++){
      const f=k/20,level=mix(first,last,f),i=Math.floor(level)
      const center=mix(from,to,f)+.088*Math.sin(f*PI)
      const w=width*Math.sin(f*PI)
      for(const a of [center-w,center+w]){
        const v=ring(i,a,1.3).lerp(ring(i+1,a,1.3),level-i)
        pos.push(v.x,v.y,v.z)
      }
      const j=2*k
      if(j>0)tri.push(j-2,j-1,j,j-1,j+1,j)
    }
    const line=new T.BufferGeometry()
    line.setAttribute('position',new T.Float32BufferAttribute(pos,3));line.setIndex(tri)
    line.computeVertexNormals()
    solid(head,line,tone,0)
  }
  streak(2.1,5.8,.17,-.33,.021,'ink')
  streak(3.5,6.1,.14,-.28,.024,'gloss')
  streak(2.7,5.2,-.26,-.86,.032,'ink')
  streak(3.1,5.2,-.34,-.73,.025,'gloss')
  streak(2.5,4.35,-.76,-1.56,.047,'ink')
  streak(2.45,4.2,-.98,-1.98,.027,'gloss')
  streak(2.2,5.9,1.04,1.84,.03,'ink')
}

function ear(head:Parent,s:number){
  const pinna=group(head,'Ear',s*100,113,5)
  pinna.rotation.y=s*1.06
  const shape:XY[]=[[-17,18],[-13,34],[-6,38],[7,36],[15,30],[19,18],[20,8],[15,-3],
    [7,-18],[4,-25],[-1,-29],[-7,-30],[-13,-27],[-17,-20]]
  // Use the same local coordinate system for the two ears.
  pinna.scale.set(1.035*s,1.01,1)
  const depth=(x:number,y:number)=>14-.006*(x*x+y*y)
  const outline=(t:Tone,pts:XY[],d:number)=>patch(pinna,t,pts,(x,y)=>depth(x,y)+d,7)
  outline('ink',shape,0)
  outline('skin',shape.map(([x,y])=>[x*.93,y*.94]),1)
  const fold=outline('ear',[[-10,14],[-7,26],[5,29],[13,19],[12,5],[1,-9],[0,-17],[-10,-11]],1.6)
  const inner=fold.material=fold.material.clone()
  inner.fragmentShader=inner.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    float depth=length((weave.xy-vec2(-2.,6.))/vec2(14.,25.));
    ink=mix(vec3(.11,.026,.03),ink*vec3(1.,.75,.74),smoothstep(.14,1.23,depth));
    gl_FragColor=vec4(ink,1.);`)
  outline('ink',[[-10,12],[-6,24],[3,25],[10,14],[5,6],[-2,3],[1,-5],[-6,3],[4,9],[7,13],[2,22],[-4,22]],2.5)
  outline('skin',[[-11,15],[-6,10],[4,9],[-4,6],[-7,-3],[-12,-2]],3)
  const shell=section(pinna,'skin',[[-29,6,3,0,-7],[-19,12,6,0,-3],[2,17,9,0,-1],[20,17,9,0,0],[34,9,4]],.001,28)
  shell.position.z=1.95
}

// Follow the same curved outline as the front patch along its full edge.
// A straight chord between distant points would leave a slit in profile.
function rim(head:Parent,path:XY[],scale:number,top:(x:number,y:number)=>number,n:number){
  const points:number[]=[],ids:number[]=[]
  for(let i=0;i<path.length;i++){
    const left=path[i],right=path[(i+1)%path.length]
    for(let k=0;k<n;k++){
      const x=mix(left[0],right[0],k/n)*scale,y=mix(left[1],right[1],k/n)
      const a=points.length/3,b=(a+2)%(2*n*path.length)
      points.push(x,y,top(x,y),x,y,skin(x,y)-1.5)
      ids.push(a,b,a+1,a+1,b,b+1)
    }
  }
  const edge=new T.BufferGeometry()
  edge.setAttribute('position',new T.Float32BufferAttribute(points,3));edge.setIndex(ids);edge.computeVertexNormals()
  solid(head,edge,'ink',0)
}

// Fine, tapered lines describe the cheek and the furrow between the brows.
// They share the skull surface, so the far cheek disappears as the head turns.
function expression(head:Parent,s:number){
  const mark=(pts:XY[])=>patch(head,'seam',pts.map(([x,y])=>[s*x,y]),(x,y)=>skin(x,y)+.84,8)
  mark([[86,107],[71.8,80],[65,42],[49,12],[63.6,42],[70.4,80]])
  mark([[26,96],[45,65],[40,70],[26,93]])
  mark([[11,155],[15,147],[14,138],[24,129],[17,137],[17,146]])
  mark([[23,132],[36,130],[54,125],[42,130]])
  mark([[8,168],[15,158],[22,155],[15,160]])
  if(s===1){
    mark([[-2,188],[-3,163],[-5,157],[-18,157],[-4,155],[-1,160]])
    mark([[-1,-11],[-.6,1],[1,5],[.65,-6]])
  }
}

function eyes(head:Parent,s:number){
  const mirror=(pts:XY[]):XY[]=>pts.map(([x,y])=>[s*x,y])
  const lid=(x:number,y:number)=>skin(x,y)+1.4+2.1*Math.max(0,1-((Math.abs(x)-41)/23)**2)
  patch(head,'ink',mirror([[18,144],[26,151],[46,154],[57,153],[65,147],[70,146],
    [63,145],[53,137],[29,137],[23,139]]),lid,9)
  // Clip the iris and pupil to the same surface as the eye. The gaze stays
  // under the upper lid even when the head is seen in profile.
  const eye=patch(head,'white',mirror([[21,144],[29,148],[45,151.5],[55,151],[62,146],
    [53,138.2],[29,138.2],[25,140]]),(x,y)=>lid(x,y)+.65,9)
  const iris=eye.material=eye.material.clone()
  iris.fragmentShader=iris.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    vec2 d=weave.xy-vec2(${s.toFixed(1)}*40.,145.25);
    float r=length(d);
    float aa=max(.36,fwidth(r)*.5);
    vec3 blue=mix(vec3(.26,.52,.66),vec3(.15,.29,.39),smoothstep(-4.,6.,d.y));
    blue=mix(vec3(.015,.03,.052),blue,smoothstep(2.5-aa,2.5+aa,r));
    blue=mix(blue,vec3(.018,.033,.051),smoothstep(6.2-aa,6.2+aa,r));
    ink=mix(blue,vec3(.95,.96,1.),smoothstep(7.65-aa,7.65+aa,r));
    ink*=1.-.27*smoothstep(147.,151.,weave.y-.05*(abs(weave.x)-38.));
    ink=mix(ink,vec3(1.),1.-smoothstep(.48,1.43,length(d-vec2(-2.9,1.22))));
    gl_FragColor=vec4(ink,1.);`)
  const brow:XY[]=[[10,156],[29,164],[49,173],[54,173],[73,158],
    [61,162],[29,151],[18,149]]
  const lift=(x:number,y:number)=>skin(x,y)+2.4+2.3*Math.max(0,1-((Math.abs(x)-36)/34)**2)
  patch(head,'hair',mirror(brow),lift,9)
  rim(head,brow,s,lift,9)
}

function nose(head:Parent){
  // A single ridge blends into the forehead. The underside and nostrils
  // carry the linework, leaving the long bridge clear in a front view.
  const bridge:Section[]=[
    [73,2,6,125],[76,11,14,126,0,2.6],[81,19,17,126,0,2.5],
    [85,20,21,126,0,2.36],[92,18,21,125],[98,14,21,123],
    [115,12,19,118],[134,10,15,112],[146,10,11,107],[159,9,7,105]
  ]
  const ridge=section(head,'skin',bridge,.00075,56)
  ridge.name='Nose'
  const mat=ridge.material=ridge.material.clone()
  mat.fragmentShader=mat.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    float x=abs(weave.x),y=weave.y;
    float top=85.+min(x*.43,10.-.51*x);
    float aa=max(.5,fwidth(weave.y)*.6);
    float wing=abs(y-(86.-1.13*abs(x-11.)));
    float nostril=(1.-smoothstep(.12,1.1+aa,wing))*smoothstep(4.,9.,x)*(1.-smoothstep(15.,19.,x));
    float shade=1.-smoothstep(top-aa,top+aa,y);
    ink=mix(ink,vec3(.56,.23,.16),shade);
    float corner=1.-smoothstep(.1,.72+aa,abs(x-18.6-.145*(87.-y)));
    float rimLine=corner*smoothstep(81.,84.,y)*(1.-smoothstep(88.,95.,y))*smoothstep(124.,132.,weave.z);
    ink=mix(ink,vec3(.073,.03,.037),max(nostril,rimLine));
    gl_FragColor=vec4(ink,1.);`)
}

function moustache(head:Parent){
  // The closed mouth sits just under the straight bottom edge of the chevron.
  const lip=(pts:XY[],t:Tone)=>patch(head,t,pts,(x,y)=>skin(x,y)+1.4,9)
  lip([[-15,37],[-6,39],[9,39],[15,37],[6,32],[0,31],[-6,32]],'warm')
  lip([[-32,46],[-24,48],[24,48],[32,46],[0,45]],'ink')
  const shape:XY[]=[[-46,38],[-42,55],[-37,67],[-21,76],[-8,73],[0,71],
    [8,73],[21,76],[37,67],[42,55],[46,38],[30,46],[5,47],[5,51],[0,47],
    [0,50],[-5,47],[-30,46]]
  const fur=(x:number,y:number)=>skin(x,y)+3+7.6*Math.max(0,1-(x/46)**2)+2.5*Math.sin((y-40)*.09)
  const brush=patch(head,'hair',shape,fur,10)
  brush.name='Moustache'
  const shader=brush.material=brush.material.clone()
  shader.fragmentShader=shader.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    float u=abs(weave.x)+.22*(weave.y-56.);
    float tip=max(0.,1.-abs(weave.y-58.)*.145);
    float marks=min(abs(u-30.),abs(u-25.));
    ink+=vec3(.043,.039,.038)*tip*(1.-smoothstep(.1,1.16,marks));
    gl_FragColor=vec4(ink,1.);`)
  rim(head,shape,1,fur,10)
}

export function makeHead(neck:Parent){
  const head=group(neck,'Head',0,.056,.017)
  const portrait=group(head,'Portrait')
  portrait.scale.setScalar(.001)
  const skull=section(portrait,'skin',profile,.00192,136)
  const p=skull.geometry.getAttribute('position')
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(z>32)p.setZ(i,z+plane(x,y)*T.MathUtils.smoothstep(z,32,69))
    else if(z<0)p.setZ(i,z-11*Math.exp(-(((y-85)/78)**2))*T.MathUtils.smoothstep(-z,0,82))
  }
  skull.geometry.computeVertexNormals()
  temples(skull)
  hair(portrait)
  for(const s of [-1,1]){
    ear(portrait,s)
    expression(portrait,s)
    eyes(portrait,s)
  }
  nose(portrait)
  moustache(portrait)
  return head
}
