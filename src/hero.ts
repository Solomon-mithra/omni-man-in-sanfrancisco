import {makeFist,makeOpenHand} from './fist'
import * as T from 'three'
import {section,group,color,solid} from './ink'
import type {Parent,Section} from './ink'
import {makeHead} from './head'
// Build one continuous volume for each muscle group, then model tendons and
// insertions directly on the surface. The sections bend with their original bones.
function sculpt(parent:Parent,tone:'red'|'ice',shape:Section[],displace:(x:number,y:number,z:number)=>number,n=56,openEnd?:'top'|'bottom'){
  const rows:Section[]=[]
  for(let i=0;i<shape.length-1;i++){
    const a=shape[i],b=shape[i+1]
    for(let k=0;k<3;k++){
      const at=(j:number)=>{
        const before=shape[Math.max(0,i-1)],after=shape[Math.min(shape.length-1,i+2)]
        const t=k/3,lo=a[j]??0,hi=b[j]??0,dy=b[0]-a[0]
        const m0=dy*(hi-(before[j]??0))/(b[0]-before[0])
        const m1=dy*((after[j]??0)-lo)/(after[0]-a[0])
        return T.MathUtils.lerp(lo,hi,t*t*(3-2*t))+t*(1-t)*((1-t)*m0-t*m1)
      }
      rows.push([at(0),at(1),at(2),at(3),at(4)])
    }
  }
  rows.push(shape.at(-1)!)
  const m=section(parent,tone,rows,.00345,Math.round(n*.80),openEnd)
  const p=m.geometry.getAttribute('position')
  for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)+displace(p.getX(i),p.getY(i),p.getZ(i)))
  m.geometry.computeVertexNormals()
  return m
}
const hill=(x:number,y:number)=>Math.exp(-(x*x+y*y))

// Blend just the last few rings of each sleeve into the elbow. Both meshes
// meet at half the bend, with matching normals even when the arm twists.
function sleeveEnd(mesh:T.Mesh,pivot:T.Vector3){
  const pos=mesh.geometry.getAttribute('position'),normal=mesh.geometry.getAttribute('normal')
  const bands=new Map<number,{i:number,p:T.Vector3,n:T.Vector3}[]>()
  for(let i=0;i<pos.count;i++){
    const d=Math.abs(pos.getY(i)-pivot.y)
    if(d>=.085)continue
    const weight=.5*(1-T.MathUtils.smoothstep(d,0,.085))
    const p=new T.Vector3().fromBufferAttribute(pos,i).sub(pivot)
    const radial=new T.Vector3(p.x,0,p.z).normalize()
    const n=new T.Vector3().fromBufferAttribute(normal,i).lerp(radial,weight*2).normalize()
    if(!bands.has(weight))bands.set(weight,[])
    bands.get(weight)!.push({i,p,n})
  }
  const q=new T.Quaternion(),v=new T.Vector3()
  return (rotation:T.Quaternion)=>{
    // Fill the crook of the elbow as the inside of the sleeve compresses.
    const stretch=Math.min(.49,1/Math.max(.5,Math.abs(rotation.w))-1)
    for(const [weight,band] of bands){
      q.identity().slerp(rotation,weight)
      for(const {i,p,n} of band){
        v.copy(p)
        if(v.z>0)v.z*=1+2*weight*stretch
        v.applyQuaternion(q).add(pivot)
        pos.setXYZ(i,v.x,v.y,v.z)
        v.copy(n).applyQuaternion(q)
        normal.setXYZ(i,v.x,v.y,v.z)
      }
    }
    pos.needsUpdate=normal.needsUpdate=true
  }
}

function arm(chest:Parent,s:number){
  const upper=group(chest,s===1?'Left shoulder':'Right shoulder',.251*s,.516,-.006)
  const lower=group(upper,'Elbow',0,-.293,-.006)
  // The deltoid sits over the outside of the arm. Offset the biceps towards
  // the chest, letting the triceps carry the rear silhouette into the elbow.
  const bicep=sculpt(upper,'ice',[
    [lower.position.y,.057,.059,lower.position.z],[-.26,.062,.068,-.006,.002*s],
    [-.224,.073,.079,-.002,.002*s],[-.181,.08,.086,0,-.003*s],
    [-.143,.081,.087,-.002,-.004*s],[-.114,.078,.085,-.005,-.003*s],
    [-.086,.084,.089,-.005,-.005*s],[-.056,.094,.099,-.004,-.008*s],
    [-.019,.101,.105,-.004,-.009*s],[.017,.098,.10,-.004,-.013*s],
    [.047,.083,.083,-.006,-.021*s],[.067,.058,.058,-.008,-.032*s],
    [.077,.028,.029,-.008,-.038*s],[.079,.003,.005,-.008,-.041*s]
  ],(x,y,z)=>{
    if(y<lower.position.y+1e-6)return 0
    const u=s*x
    if(z<0)return (-.013*hill((u+.007)/.05,(y+.16)/.097)
      -.008*hill((u-.05)/.035,(y+.187)/.068)
      +.005*hill((u-.032)/.019,(y+.176)/.088))*T.MathUtils.smoothstep(-z,0,.053)
    return (.014*hill((u+.019)/.05,(y+.18)/.073)
      -.008*hill((u-.044)/.017,(y+.178)/.081)
      -.008*hill((u-.006)/.074,(y+.097+u*.43)/.019)
      +.006*hill((u+.022)/.073,(y+.021)/.06))*T.MathUtils.smoothstep(z,0,.053)
  },56,'bottom')
  bicep.name='Upper arm'
  const upperMat=bicep.material=bicep.material.clone()
  upperMat.fragmentShader=upperMat.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    float outer=weave.x*${s.toFixed(1)};
    float fold=abs(weave.y+.063+outer*.36+.43*abs(weave.z));
    float channel=abs(outer-.051-.25*(weave.y+.176));
    float tendon=1.-smoothstep(.01,.065,abs(weave.y+.184));
    float cap=smoothstep(-.061,.012,outer)*(1.-smoothstep(.002,.026,fold));
    ink*=1.-.32*cap-.19*tendon*(1.-smoothstep(.002,.024,channel));
    gl_FragColor=vec4(ink,1.);`)

  const forearm=sculpt(lower,'ice',[
    [-.158,.052,.057,.002],[-.124,.062,.063,.003],[-.092,.068,.068,.004,.002*s],
    [-.067,.07,.069,.003,.003*s],[-.041,.067,.066,.001,.002*s],
    [-.016,.06,.061],[0,.057,.059]
  ],(x,y,z)=>y===0?0:Math.sign(z)*.006*hill((x*s+.031)/.025,(y+.079)/.054),56,'top')
  forearm.name='Forearm'
  const upperEnd=sleeveEnd(bicep,lower.position)
  const lowerEnd=sleeveEnd(forearm,new T.Vector3())
  const inverse=new T.Quaternion()
  function bend(flex:number,inward=0){
    lower.rotation.set(flex,0,-s*inward,'ZXY')
    upperEnd(lower.quaternion)
    lowerEnd(inverse.copy(lower.quaternion).invert())
  }
  const cuff=section(lower,'red',[
    [-.294,.035,.038],[-.276,.036,.039],[-.238,.04,.043],
    [-.19,.05,.052,.002],[-.148,.059,.061,.003],
    [-.119,.065,.068,.003],[-.113,.067,.069,.003],[-.11,.067,.069,.003]
  ],.00155,56)
  cuff.name='Gauntlet'
  // The slot follows the outside of the taper, including during wrist rolls.
  const glove=cuff.material=cuff.material.clone()
  glove.fragmentShader=glove.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    vec2 a=vec2(weave.x*${s.toFixed(1)},weave.z-.003);
    float notch=abs(dot(a,vec2(.47,-.883)));
    if(a.x>.01 && weave.y>-.219){
      float edge=notch-(.0085+.039*(weave.y+.219));
      ink=mix(ink,vec3(.127,.012,.027),1.-smoothstep(.001,.003,edge));
      ink=mix(ink,vec3(.71,.81,.88)*(.68+.32*smoothstep(-.13,.5,light)),1.-smoothstep(-.002,0.,edge));
    }
    float edgeFold=abs(weave.y+.262+.16*weave.z);
    float turnFold=abs(weave.y+.273-.29*weave.z);
    ink*=1.-.18*(1.-smoothstep(.001,.007,edgeFold))-.17*(1.-smoothstep(.001,.006,turnFold));
    gl_FragColor=vec4(ink,1.);`)
  const hand=makeFist(lower,s)
  hand.scale.set(.865,.925,.87)
  return {upper,lower,hand,s,bend,open:makeOpenHand(hand,s)}
}
// Longitudinal sections of the last in millimetres. The heel is flat,
// the medial arch rises, and the toe spring starts beyond the ball.
const last=[
  // z, half-width, welt height, instep height, sole thickness, medial offset
  [-81, 1,-70,-57, 7, 0],[-79,14,-74,-33,12, 0],[-74,25,-76,-13,17, 0],
  [-65,36,-78, 13,23, 0],[-52,44,-79, 42,24, 0],[-34,49,-79, 63,24, 0],
  [-11,52,-78, 73,25, 0],[  6,53,-76, 74,27, 0],[  9,53,-75, 73,27, 0],
  [ 12,53,-74, 72,20, 0],[ 19,52,-72, 70,19, 0],[ 42,51,-70, 57,20,-1],
  [ 58,50,-70, 41,20,-2],[ 75,51,-70, 22,21,-2],[ 94,54,-75,  9,21,-2],
  [119,60,-80, -4,21, 0],[141,64,-82,-11,21, 0],[157,65,-82,-16,21, 1],
  [177,63,-80,-19,21, 2],[194,59,-77,-22,21, 4],[209,49,-71,-26,20, 6],
  [219,36,-66,-30,18, 7],[224,23,-63,-34,15, 8],[226,13,-61,-40,12, 8],
  [227, 1,-60,-46, 9, 8]
]
function footwear(ankle:Parent,s:number){
  // Separate rounded upper and beveled welt share a footprint. Keep the
  // upper just inside the welt so the sole reads even from above.
  const upper=[[0,1],[.27,.979],[.52,.914],[.73,.794],[.89,.626],[.971,.43],
    [1,.29],[.997,.18],[.966,.08],[.927,.012],[.88,-.018],[0,-.018]]
  const sole=[[0,1.02],[.87,1.02],[.963,.953],[.996,.82],[1,.68],
    [.982,.35],[.938,.122],[.849,.025],[.69,0],[0,0]]
  for(const tread of [false,true]){
    const half=tread?sole:upper
    const outline=[...half,...half.slice(1,-1).reverse().map(([x,y])=>[-x,y])]
    const count=outline.length,steps=3
    const coords:number[]=[],faces:number[]=[],uv:number[]=[]
    for(let i=0;i<=(last.length-1)*steps;i++){
      const j=Math.min(last.length-2,Math.floor(i/steps)),t=i/steps-j
      const [z,width,welt,top,d,medial]=last[j].map((v,n)=>{
        const a=last[Math.max(0,j-1)],b=last[j],c=last[j+1],e=last[Math.min(j+2,last.length-1)]
        const h=c[0]-b[0],m0=h*(c[n]-a[n])/(c[0]-a[0]),m1=h*(e[n]-b[n])/(e[0]-b[0])
        return T.MathUtils.lerp(v,c[n],t*t*(3-2*t))+t*(1-t)*((1-t)*m0-t*m1)
      })
      for(let k=0;k<count;k++){
        const [u,v]=outline[k]
        const arch=hill((z-56)/43,0)
        const inner=Math.max(-s*u,0)
        const x=u*width-medial*s+s*11*arch*inner*inner
        const lip=welt+arch*(inner*6+1.2)
        const flex=hill((z-138+u*s*7)/9,0)*v*v
        const fold=hill((z-77+u*s*8)/5,(u-.4*s)/.55)
        const y=tread?lip-d*(1-v):T.MathUtils.lerp(lip,top,v)-1.05*flex-2.82*fold*v
        coords.push(x*.001,y*.001,(z-5*T.MathUtils.smoothstep(z,150,227))*.001)
        uv.push(s*u,v)
        if(i>0){
          const a=(i-1)*count+k,b=(i-1)*count+(k+1)%count
          faces.push(a,a+count,b,b,a+count,b+count)
        }
      }
    }
    const end=coords.length/3-count
    for(let k=1;k<count-1;k++)faces.push(0,k,k+1,end,end+k+1,end+k)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(faces);g.computeVertexNormals()
    const shell=solid(ankle,g,tread?'fold':'ice',tread?.00168:.00206)
    const m=shell.material=shell.material.clone()
    m.vertexShader='varying vec2 lastUV;'+m.vertexShader.replace('void main(){','void main(){lastUV=uv;')
    m.fragmentShader='varying vec2 lastUV;'+m.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',tread?`
      float h=lastUV.y, z=weave.z;
      float tread=smoothstep(.012,.16,h);
      ink=mix(ink,vec3(.55,.65,.76),.46*tread);
      ink*=.57+.43*tread;
      ink*=1.-.38*smoothstep(.73,.95,h);
      ink+=vec3(.148,.151,.163)*smoothstep(.34,.71,h)*(1.-smoothstep(.69,.86,h));
      float pad=smoothstep(.03,.07,z)*(1.-smoothstep(.10,.14,z));
      ink*=1.-.36*pad*(1.-tread);
      gl_FragColor=vec4(ink,1.);`:`
      float u=lastUV.x,v=lastUV.y,z=weave.z;
      float nearSide=smoothstep(.48,.93,abs(u));
      float panel=.16+.22*(1.-smoothstep(.005,.126,z))+.14*smoothstep(.17,.23,z);
      float border=1.-smoothstep(panel-.06,panel+.04,v);
      float flex=abs(z-.138+.007*u);
      float crease=abs(z-.077+.008*u);
      ink=mix(ink,ink*vec3(.55,.65,.77),border);
      ink*=1.-.19*nearSide*(1.-smoothstep(-.042,-.03,z));
      ink*=1.-.36*(1.-smoothstep(.025,.15,v));
      ink*=1.-.24*(1.-smoothstep(.001,.008,flex))*smoothstep(.5,.86,v);
      ink*=1.-.38*(1.-smoothstep(.0,.006,crease))*smoothstep(.39,.96,v);
      ink+=vec3(.078,.095,.124)*smoothstep(.164,.217,z)*smoothstep(.38,.93,v);
      float ankle=smoothstep(-.003,.054,weave.y);
      ink*=1.-.125*ankle;
      ink+=vec3(.025,.033,.04)*ankle;
      gl_FragColor=vec4(ink,1.);`)
  }
}

function leg(root:Parent,s:number){
  const hip=group(root,s===1?'Left hip':'Right hip',.105*s,-.038)
  const thigh=sculpt(hip,'red',[
    [-.502,.043,.056,.001],[-.47,.065,.078,.005],[-.428,.075,.09,.008,-.001*s],
    [-.375,.089,.103,.008,.001*s],[-.296,.105,.122,.014,.006*s],[-.226,.115,.132,.011,.008*s],
    [-.149,.119,.136,.003,.004*s],[-.088,.117,.133,-.001,.003*s],[-.024,.111,.129,-.004],
    [.02,.103,.113,-.006,-.006*s],[.06,.089,.102,-.002,-.015*s],[.097,.055,.063,-.004,-.032*s]
  ],(x,y,z)=>{
    const u=x*s
    if(z<0)return T.MathUtils.smoothstep(-z,0,.06)*(
      -.019*hill((u+.016)/.075,(y+.057+.145*u)/.095)
      +.006*hill((u+.006)/.094,(y+.146-.34*u)/.025)
      -.017*hill((u+.026)/.044,(y+.238)/.124)
      -.014*hill((u-.04)/.044,(y+.309)/.127))
    return (.014*hill((u-.024)/.046,(y+.247)/.123)
      +.022*hill((u+.033)/.043,(y+.373)/.061)
      +.009*hill((u-.018)/.036,(y+.455)/.048)
      -.012*hill((u-.046-(y+.322)*.18)/.016,(y+.31)/.154))*T.MathUtils.smoothstep(z,0,.058)
  })
  // Let the surface normals follow the larger pelvic girdle near each hip.
  // This avoids a hard horizontal joint between two moving red surfaces.
  const attr=thigh.geometry.getAttribute('normal'),points=thigh.geometry.getAttribute('position')
  const smooth=new T.Vector3(),normal=new T.Vector3()
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
    const influence=T.MathUtils.smoothstep(y,-.134,.015)
    if(influence===0)continue
    normal.fromBufferAttribute(attr,i)
    smooth.set((x+s*.086)*.563,.009,z).normalize()
    normal.lerp(smooth,influence*(z<0?.74:.88)).normalize()
    attr.setXYZ(i,normal.x,normal.y,normal.z)
  }
  const quad=thigh.material=thigh.material.clone()
  quad.fragmentShader=quad.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    float u=weave.x*${s.toFixed(1)},d=-weave.y;
    float quad=1.-smoothstep(.07,.22,abs(d-.269));
    float sweep=abs(u-.054+.141*(d-.27)+.52*pow(abs(d-.3),2.));
    float knee=1.-smoothstep(.007,.074,abs(d-.402+u*.52));
    float top=smoothstep(.009,.098,weave.z);
    ink*=1.-.31*quad*(1.-smoothstep(.005,.028,sweep))*top-.41*knee*smoothstep(-.064,.084,u);
    ink+=vec3(.078,.012,.016)*quad*top*(1.-smoothstep(.012,.086,abs(u-.006)));
    float sweepInner=abs(u+.048-.22*(d-.214));
    ink*=1.-.31*top*quad*(1.-smoothstep(.004,.046,sweepInner));
    float ridge=abs(u-.029+.28*(d-.13));
    ink+=vec3(.058,.016,.012)*top*quad*(1.-smoothstep(.001,.054,ridge));
    float crease=abs(d-.165+.21*u);
    float rear=smoothstep(.01,.096,-weave.z);
    ink*=1.-rear*(.24*(1.-smoothstep(.003,.021,crease))+.21*(1.-smoothstep(.013,.04,abs(u+.01)))*quad);
    ink*=1.-.16*top*(1.-smoothstep(.005,.036,abs(d-.049+.66*u)));
    gl_FragColor=vec4(ink,1.);`)
  const shin=group(hip,'Knee',0,-.464,.008)
  sculpt(shin,'red',[
    [-.151,.076,.087,-.024],[-.117,.08,.089,-.024],[-.081,.077,.084,-.018],
    [-.047,.068,.077,-.008],[-.028,.069,.079,-.005],[-.002,.07,.077,.001],
    [.027,.069,.074,.004],[.058,.052,.061]
  ],(x,y,z)=>z>0?.011*hill((x+.006*s)/.048,(y+.004)/.031):0)
  const boot=section(shin,'ice',[[-.465,.047,.052,-.011],[-.43,.049,.058,-.015],[-.396,.054,.063,-.009],[-.371,.053,.064,-.011],[-.342,.052,.061,-.012],[-.289,.057,.071,-.019],[-.21,.073,.089,-.026],[-.156,.082,.097,-.028],[-.122,.084,.099,-.027],[-.092,.083,.096,-.023]],.0026)

  boot.scale.y=1.041
  const bootMat=boot.material=boot.material.clone()
  bootMat.fragmentShader=bootMat.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    if(weave.x*${s.toFixed(1)}>.048 && weave.y>-.192){
      float line=abs(weave.z+.015-.085*(weave.y+.192));
      ink=mix(ink,vec3(.385,.018,.034),1.-smoothstep(.0065,.009,line));
    }
    ink*=.65+.35*smoothstep(0.,.003,abs(weave.y+.101));
    float z=weave.z,x=weave.x*${s.toFixed(1)},d=-weave.y;
    float ankle=smoothstep(.32,.394,d);
    float inset=abs(z+.037+.115*(d-.31));
    float ridge=abs(d-.379-.27*x+.17*z);
    float low=abs(d-.401+.32*x);
    float outside=smoothstep(.012,.042,abs(x));
    ink*=1.-.11*ankle;
    ink*=1.-.22*outside*(1.-smoothstep(.01,.041,inset));
    ink*=1.-.28*(1.-smoothstep(.001,.011,ridge))-.16*(1.-smoothstep(.002,.009,low));
    ink+=vec3(.126,.132,.16)*outside*(1.-smoothstep(.0,.006,abs(d-.372-.27*x+.17*z)));
    gl_FragColor=vec4(ink,1.);`)
  const ankle=group(shin,'Foot',0,-.438,-.012)
  footwear(ankle,s)
  hip.scale.set(.944,1,.964)
  return {hip,shin,ankle,s}
}


export function makeHero(){
  const root=new T.Group()
  root.name='Omni-Man'
  const chest=group(root,'Chest')
  const contour:Section[]=[
    [.017,.19,.133],[.064,.178,.127],[.119,.166,.123],[.177,.174,.128],
    [.215,.186,.13],[.246,.204,.135],[.287,.221,.141],[.321,.236,.146],
    [.344,.245,.15],[.367,.256,.157],[.405,.269,.166],[.457,.279,.162],
    [.507,.281,.152],[.541,.266,.141],[.564,.242,.127,-.005],
    [.581,.197,.114,-.009],[.596,.153,.107,-.01],[.615,.116,.096,-.009]
  ]
  const trunk=sculpt(chest,'ice',contour,(x,y,z)=>{
    const ax=Math.abs(x)
    const relief=(cx:number,cy:number,rx:number,ry:number)=>hill((ax-cx)/rx,(y-cy)/ry)
    if(z<0)return T.MathUtils.smoothstep(-z,0,.072)*(
      -.018*relief(.066,.535-.54*ax,.092,.094)
      -.015*relief(.162,.411+.57*(ax-.19),.09,.091)
      -.013*relief(.147,.335+.81*(ax-.15),.101,.093)
      +.009*relief(0,.383,.021,.217)
      +.005*relief(.115,.407+.8*(ax-.1),.081,.028)
      -.012*relief(.059,.211,.042,.118))
    const lower=.344+.029*(ax/.235)**3
    return T.MathUtils.smoothstep(z,0,.072)*(
      .022*relief(.069,.297,.069,.041)+.018*relief(.067,.228,.065,.036)
      +.012*relief(.061,.159,.061,.043)
      +.017*relief(.179,.302+(ax-.18)*.54,.064,.024)+.014*relief(.163,.248+(ax-.16)*.63,.051,.023)
      -.010*relief(.138,lower,.125,.016)
      -.006*relief(0,.414,.029,.121)+.031*relief(.112,.421,.114,.074)
      +.013*relief(.178,.526+.19*(ax-.17),.095,.05)
      -.008*relief(.132,.548+.125*ax,.102,.016)
      +.008*relief(.055,.246,.048,.131))
  },104)
  // An embedded two-tone fabric mask follows every muscle and avoids gaps
  // during animation. The raised badge has an inset white oval and a dark lip.
  trunk.name='Torso'
  const suit=trunk.material=trunk.material.clone()
  const red=color('red')
  for(let k=0;k<4;k++)suit.uniforms['red'+k]=red.uniforms['c'+k]
  suit.fragmentShader=suit.fragmentShader.replace('void main(){',`
    uniform vec3 red0,red1,red2,red3;
    void main(){
    float x=abs(weave.x), y=weave.y;
    float hem=.077+.143*clamp((x-.071)/.026,0.,1.);
    float cloth=weave.z<.01?.218-y:hem-y;
    float stem=.0117-x;
    vec2 emblem=abs(vec2(weave.x/.148,(y-.461)/.078));
    float badge=(1.-pow(pow(emblem.x,2.45)+pow(emblem.y,2.45),1./2.45))*.091;
    float slot=length(vec2(weave.x/.0124,(y-.461)/.059))-1.;
    float scarlet=smoothstep(-.001,.001,cloth);
    float collar=y-.545-.033*smoothstep(.021,.192,x);
    scarlet=max(scarlet,smoothstep(-.001,.001,collar));
    if(weave.z>.04 && y<.572){
      if(y<.39 || y>.53)scarlet=max(scarlet,smoothstep(-.001,.001,stem));
      scarlet=max(scarlet,smoothstep(-.001,.001,badge)*smoothstep(-.056,.056,slot));
    }
    vec3 b0=mix(c0,red0,scarlet),b1=mix(c1,red1,scarlet),b2=mix(c2,red2,scarlet),b3=mix(c3,red3,scarlet);
    #define c0 b0
    #define c1 b1
    #define c2 b2
    #define c3 b3
  `).replace('gl_FragColor=vec4(ink,1.);',`
    if(weave.z>.035){
      float ax=abs(weave.x);
      float seam=min(abs(badge),.018*abs(slot));
      float glint=1.-smoothstep(.0,.003,abs(seam-.004));
      float piping=min(abs(hem-y),abs(stem)+max(0.,y-.373));
      float shine=pow(max(0.,dot(N,normalize(E+vec3(-.54,.65,.39)))),19.);
      float badgeMask=smoothstep(-.002,.001,badge);
      float specBand=.31+.69*smoothstep(.39,.53,y);
      float bevel=1.-smoothstep(.001,.008,abs(badge-.006));
      ink+=scarlet*vec3(.41,.17,.14)*shine*specBand;
      ink*=1.-.24*badgeMask*(1.-smoothstep(.35,.46,y));
      ink+=badgeMask*bevel*vec3(.14,.059,.049)*specBand;
      ink+=vec3(.12,.078,.065)*scarlet*glint;
      ink*=1.-.39*(1.-smoothstep(.0,.003,seam));
      ink*=1.-.21*(1.-smoothstep(.0,.0024,piping));
      float under=y-.338-.029*pow(ax/.235,3.);
      float chestShade=(1.-smoothstep(0.,.023,abs(under)))*smoothstep(.01,.089,ax)*(1.-smoothstep(.21,.26,ax));
      float oblique=(1.-smoothstep(.009,.071,abs(ax-.163)))*(1.-smoothstep(.24,.41,y));
      float ribs=abs(fract((y-.53*ax)*17.6)-.5);
      float stomach=(1.-smoothstep(.087,.142,ax))*smoothstep(.116,.212,y)*(1.-smoothstep(.313,.336,y));
      float ab=abs(fract((y+.81*ax*ax-.194)/.068+.5)-.5);
      ink*=1.-.38*stomach*(1.-smoothstep(0.,.162,ab));
      ink+=vec3(.041,.071,.068)*stomach*smoothstep(.16,.49,ab);
      float flank=1.-smoothstep(.218,.307,ax);
      float ribEdge=abs(y-.267-.51*abs(ax-.083));
      float facet=smoothstep(.042,.121,ax)*(1.-smoothstep(.184,.23,ax))
        *(1.-smoothstep(.002,.027,ribEdge));
      ink*=1.-.37*chestShade-.42*oblique*(1.-smoothstep(.03,.46,ribs))-.26*facet;
      float costal=abs(y-.304-.47*abs(ax-.069));
      float pectoral=1.-smoothstep(.004,.031,costal);
      ink*=1.-.215*pectoral*smoothstep(.007,.102,ax);
      ink*=.748+.252*flank;
    }else if(weave.z<-.045){
      float spine=(1.-smoothstep(.004,.026,x))*smoothstep(.05,.275,y);
      float scapula=abs(y-.406-.78*(x-.105));
      float lat=abs(y-.302-.75*(x-.144));
      float zone=smoothstep(.03,.09,x)*(1.-smoothstep(.19,.262,x));
      float lower=1.-smoothstep(.075,.264,y);
      ink*=1.-.23*spine-.21*zone*(1.-smoothstep(.002,.037,scapula))-.17*zone*(1.-smoothstep(.002,.051,lat));
      ink*=1.-lower*.21*(1.-smoothstep(.008,.041,abs(x-.068)));
    }
    gl_FragColor=vec4(ink,1.);`)
  const base:Section[]=[[-.113,.047,.061],[-.093,.097,.097],[-.066,.149,.127],[-.014,.184,.135],[.022,.19,.133],[.046,.176,.125],[.077,.164,.113]]
  const pelvis=sculpt(root,'red',base,(x,y,z)=>z<0?-.01*hill((Math.abs(x)-.082)/.056,(y+.027)/.062):0,64)
  const waist=pelvis.geometry.getAttribute('normal')
  const pt=pelvis.geometry.getAttribute('position')
  for(let i=0;i<pt.count;i++){
    const y=pt.getY(i)
    const v=new T.Vector3().fromBufferAttribute(waist,i)
    v.y*=1-.72*T.MathUtils.smoothstep(y,-.086,0)
    v.normalize()
    waist.setXYZ(i,v.x,v.y,v.z)
  }
  const stretch=pelvis.material=pelvis.material.clone()
  stretch.fragmentShader=stretch.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    float x=abs(weave.x);
    float turn=weave.y+.107-.57*x;
    float tension=abs(turn-.019);
    float tuck=(1.-smoothstep(.002,.012,tension))*smoothstep(.032,.151,x);
    ink*=.79+.21*smoothstep(-.017,.04,turn);
    ink*=1.-.195*tuck;
    if(weave.z<-.05)ink*=1.-.19*(1.-smoothstep(.004,.035,x));
    gl_FragColor=vec4(ink,1.);`)
  // Blend the collar into an unbroken shoulder yoke without an outline
  // shell poking through the upper chest or the fabric seam.
  section(chest,'red',[[.532,.108,.102,-.008],[.549,.121,.112,-.008],
    [.563,.136,.119,-.004],[.574,.14,.12,-.004],[.597,.118,.116,-.004],
    [.61,.111,.112,-.004],[.643,.104,.107,-.003],[.658,.099,.101,-.001],
    [.664,.096,.098,.001]],0,72)
  const neck=group(chest,'Neck',0,.606,.014)
  const nape=section(neck,'skin',[
    [-.041,.078,.08,-.009],[-.006,.083,.089,-.008],[.028,.085,.088,-.006],
    [.064,.082,.084,-.004],[.096,.077,.079,-.002],[.13,.071,.073,0],
    [.15,.065,.067,-.006],[.167,.049,.054,.004],[.175,.02,.034,.012]
  ],.00135,52)
  const skin=nape.material=nape.material.clone()
  skin.fragmentShader=skin.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    float jaw=smoothstep(.029,.094,weave.y)*smoothstep(-.034,.042,weave.z);
    float tendon=abs(abs(weave.x)-.067-.27*(weave.y-.05));
    ink*=1.-.69*jaw-.14*(1.-smoothstep(.001,.018,tendon));
    gl_FragColor=vec4(ink,1.);`)
  const head=makeHead(neck)
  head.scale.set(.856,.822,.852)
  const arms=[arm(chest,1),arm(chest,-1)]
  root.scale.set(.947,1,.923)
  const legs=[leg(root,1),leg(root,-1)]
  return {root,chest,neck,head,arms,legs}
}
export type Hero=ReturnType<typeof makeHero>
