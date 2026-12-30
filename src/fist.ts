import * as T from 'three'
import {group,pen,section,solid,V} from './ink'
import type {Parent,Point} from './ink'

// The local X axis points toward the back of the glove. Keep the thumb on
// the inside as the wrist turns, with the index knuckle leading the fist.
function curl(hand:Parent,path:Point[],width:number[],depth:number[]){
  const curve=new T.CatmullRomCurve3(path.map(p=>new V(...p)))
  const coords:number[]=[],index:number[]=[]
  const rows=(path.length-1)*4,n=16
  for(let i=0;i<=rows;i++){
    const pos=curve.getPoint(i/rows),tangent=curve.getTangent(i/rows)
    const outward=tangent.clone().cross(new V(0,0,1)).normalize()
    const across=outward.clone().cross(tangent).normalize()
    const ix=Math.min(path.length-2,Math.floor(i/4)), f=i/4-ix
    const w=T.MathUtils.lerp(width[ix],width[ix+1],f), d=T.MathUtils.lerp(depth[ix],depth[ix+1],f)
    const shaped=(a:number)=>Math.sign(a)*Math.pow(Math.abs(a),.69)
    for(let j=0;j<n;j++){
      const a=2*Math.PI*j/n
      const p=pos.clone().addScaledVector(across,shaped(Math.cos(a))*w).addScaledVector(outward,shaped(Math.sin(a))*d)
      coords.push(p.x,p.y,p.z)
      if(i>0){
        const v=(i-1)*n+j,r=(i-1)*n+(j+1)%n
        index.push(v,r,v+n,r,r+n,v+n)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return solid(hand,g,'red',.00084)
}
export function makeFist(elbow:Parent,s:number){
  const wrist=group(elbow,'Wrist',0,-.279)
  const hand=group(wrist,'Clenched glove')
  hand.scale.x=s
  // The deep side of the palm faces the thigh. The back of the glove
  // runs almost uninterrupted from the cuff to the first finger joints.
  const palm=section(hand,'red',[
    [-.113,.017,.041,.006,.002,2.45],[-.102,.034,.057,.008,.002,2.65],
    [-.088,.045,.062,.004,.004,2.9],[-.07,.046,.065,.004,.004,2.8],
    [-.049,.044,.062,.003,.002,2.6],[-.026,.04,.055,.001,.001,2.45],
    [-.008,.039,.046,.001,0,2.3],[.009,.04,.043,.001,0,2.3],
    [.026,.038,.039,0,0,2.3],[.036,.033,.033,0,0,2.3]
  ],.00128,64)
  const joints=[.048,.015,-.016,-.045]
  const rise=[.005,0,.007,.019]
  const radii=[.0167,.0171,.0157,.0144]
  const falloff=(u:number)=>Math.exp(-u*u)
  const points=palm.geometry.getAttribute('position')
  for(let j=0;j<points.count;j++){
    const x=points.getX(j),y=points.getY(j),z=points.getZ(j)
    if(x<0)continue
    let ridge=0
    for(let i=0;i<4;i++){
      const line=(z-joints[i]*(.98+.18*(y+.09)/-.09))/radii[i]
      ridge+=falloff(line)*(.009*falloff((y+.088-rise[i])/.019)+.0027*falloff((y+.051)/.032))
    }
    points.setX(j,x+ridge*T.MathUtils.smoothstep(x,.007,.026))
  }
  palm.geometry.computeVertexNormals()
  const back=palm.material=palm.material.clone()
  back.fragmentShader=back.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
    float ridges=abs(fract((weave.z-.015)*31.2)-.5);
    float tendons=smoothstep(.024,.047,weave.x)*(1.-smoothstep(.014,.047,abs(weave.y+.071)));
    ink*=1.-.245*tendons*(1.-smoothstep(.016,.159,ridges));
    ink+=vec3(.066,.009,.009)*tendons*smoothstep(.213,.478,ridges);
    gl_FragColor=vec4(ink,1.);`)
  // Each folded finger points into the palm after a second, tighter bend.
  // A lower middle knuckle and shorter pinky keep the outer edge curved.
  for(let i=0;i<4;i++){
    const z=joints[i],dy=rise[i],w=radii[i],offset=[.002,.006,.002,-.005][i]
    const finger=curl(hand,[
      [.019,-.051+dy,z*.79],[.033+offset,-.082+dy,z*.95],
      [.035+offset,-.097+dy,z],[.025+offset,-.113+dy,z],
      [.002,-.121+dy,z],[-.025,-.12+dy,z*.96],[-.043,-.111+dy,z*.94],
      [-.047,-.094+dy,z*.899],[-.039,-.08+dy,z*.863],[-.021,-.072+dy,z*.812]
    ],[.43,.92,1,.993,.976,.953,.923,.906,.81,.2].map(a=>a*w),
       [.37,.91,1.05,1.036,1.01,.967,.937,.913,.82,.18].map(a=>a*w))
    const joint=finger.material=finger.material.clone()
    joint.fragmentShader=joint.fragmentShader.replace('gl_FragColor=vec4(ink,1.);',`
      float a=abs(weave.x+.018+weave.z*.042);
      float bend=smoothstep(.093,.121,-weave.y);
      ink*=1.-.282*bend*(1.-smoothstep(.001,.0063,a));
      ink*=.79+.21*smoothstep(-.05,.018,weave.x);
      gl_FragColor=vec4(ink,1.);`)
    if(i<3){
      const mid=(z+joints[i+1])*.5
      pen(hand,'seam',[[.04+offset,-.096+dy,mid],[.034,-.112+dy,mid],[.014,-.127+dy,mid],[-.018,-.13+dy,mid]],.00103)
    }
  }
  // Thumb pad grows out of the palm, then folds over the middle phalanx
  // of the index finger. The tip rests just over the middle finger.
  section(hand,'red',[
    [-.098,.011,.017,.038,-.033],[-.079,.022,.025,.044,-.028],
    [-.056,.026,.027,.044,-.024],[-.038,.021,.023,.038,-.02],
    [-.019,.012,.015,.027,-.017]
  ],0,28)
  curl(hand,[[-.018,-.025,.028],[-.031,-.041,.054],[-.044,-.059,.06],
    [-.056,-.075,.055],[-.067,-.092,.041],[-.068,-.098,.023],[-.066,-.1,.009],[-.058,-.099,.001]],
    [.007,.022,.022,.02,.018,.0165,.012,.001],
    [.008,.021,.022,.02,.018,.017,.012,.001])
  pen(hand,'seam',[[-.028,-.041,.07],[-.038,-.056,.079],[-.053,-.07,.074],[-.061,-.084,.058]],.00109)
  return wrist
}

// Separate palm and curled fingers for grabs, knifehand strikes and claps.
// Fingers fan around the palm with a shorter little finger and opposed thumb.
export function makeOpenHand(wrist:T.Group,s:number){
  const palm=group(wrist,'Open glove')
  palm.visible=false
  palm.scale.x=s
  section(palm,'red',[
    [-.11,.021,.05,0,0,3],[-.089,.032,.066,0,0,3],
    [-.052,.039,.062,0,.001,2.5],[-.013,.042,.052,0,0],[.028,.041,.044,0,0]
  ],.00135)
  const fingers:T.Group[]=[]
  for(let i=0;i<4;i++){
    const knuckle=group(palm,'Knuckle',0,-.085-i*.001,.047-i*.031)
    const q=[.97,1,.92,.76][i]
    knuckle.scale.set(q**.5,q,q**.5)
    section(knuckle,'red',[[-.062,.015,.014],[-.037,.019,.016],[-.012,.02,.017],[.014,.015,.014]],.0012,14)
    const tip=group(knuckle,'Finger',0,-.053)
    section(tip,'red',[[-.067,.004,.005,-.001,-.012],[-.062,.012,.011,0,-.01],[-.042,.014,.014,0,-.003],[-.019,.016,.014],[.007,.015,.014]],.001,14)
    fingers.push(knuckle)
  }
  curl(palm,[[-.005,-.016,.022],[-.019,-.037,.054],[-.036,-.055,.075],[-.055,-.079,.084],[-.073,-.091,.078],[-.08,-.094,.075]],
    [.015,.026,.022,.019,.016,.002],[.009,.023,.022,.017,.013,.001])
  const closed=wrist.children[0]
  return function(amount:number){
    palm.visible=amount>.18;closed.visible=!palm.visible
    if(!palm.visible)return
    fingers.forEach((f,i)=>{
      f.rotation.x=(1.35-i)*.113*amount
      f.rotation.z=-.54*(1-amount)-.065*i
      f.children[1].rotation.z=-.11-(1-amount)*1.3
    })
  }
}
