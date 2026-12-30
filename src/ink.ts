import * as T from 'three'

export const V=T.Vector3
export type Section=[y:number,rx:number,rz:number,z?:number,x?:number,power?:number]
export type Point=[number,number,number]
export type XY=[number,number]
export type Parent=T.Object3D
export type Tone=keyof typeof palette
const palette={
  skin: [0x874539,0xc38670,0xf4c4a2,0xffd7b7],
  warm: [0x673635,0x995848,0xcc856c,0xe69e82],
  ink:  [0x180f17,0x1b1116,0x20181a,0x211b1b],
  blue: [0x131d37,0x1a4771,0x3e85aa,0x68cceb],
  gloss:[0x271f20,0x352d2e,0x45393a,0x564b47],
  ear:  [0x5a2d3d,0x9c534a,0xd5856e,0xefaa83],
  hair: [0x13101a,0x211d25,0x2a262c,0x403b40],
  silver:[0x575270,0x9490a9,0xd9d4d9,0xf8eee8],
  ice:  [0x122335,0x5a7284,0xc7dce6,0xfffefa],
  fold: [0x183344,0x537384,0x9eb3c2,0xc6d6db],
  red:  [0x270918,0x761329,0xc4132d,0xee3d41],
  darkred:[0x380f22,0x831829,0xc32f38,0xfe725e],
  seam: [0x322438,0x523144,0x734350,0x8b5953],
  alloy:[0x181d30,0x425370,0x7998bb,0xc9e3f4],
  armor:[0x080f1c,0x172639,0x284361,0x5a768b],
  joint:[0x060815,0x0c1322,0x192637,0x263a56],
  brass:[0x783323,0xc36e21,0xffb032,0xffec9a],
  beacon:[0x29d9e9,0x4dedff,0x98f6ff,0xffffff],
  black:[0x050c1c,0x050c1c,0x050c1c,0x050c1c],
  white:[0xdfeaff,0xfff9dc,0xfffef4,0xffffff],
}
const shades=new Map<string,T.ShaderMaterial>()
export function color(tone:Tone) {
  if(!shades.has(tone)){
    const p=palette[tone].map(n=>new T.Color(n))
    const mat=new T.ShaderMaterial({
      name:tone,defines:{
        FABRIC:Number(['ice','fold','red','darkred'].includes(tone)),
        SKIN:Number(['skin','warm','ear'].includes(tone)),
        HAIR:Number(tone==='hair'),
        GLOSS:Number(['ice','alloy','armor','brass','red'].includes(tone)),
        SCARLET:Number(tone==='red'),
      },uniforms:{c0:{value:p[0]},c1:{value:p[1]},c2:{value:p[2]},c3:{value:p[3]}},
      side:T.DoubleSide,
      vertexShader:`
      varying vec3 n, eye, weave;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        weave=position;eye=-(v.xyz*mat3(viewMatrix));
        n=(normalMatrix*normal)*mat3(viewMatrix);
        gl_Position=projectionMatrix*v;
      }`,
      fragmentShader:`
      uniform vec3 c0,c1,c2,c3;
      varying vec3 n, eye, weave;
      void main(){
        vec3 N=normalize(n), E=normalize(eye);
        if(dot(N,E)<0.) N=-N;
        // Give the hero a soft key from screen right and a narrow warm
        // backlight on the opposite side, even as the pilot changes heading.
        vec3 toCamera=vec3(0.,0.,1.)*mat3(viewMatrix);
        vec3 across=vec3(1.,0.,0.)*mat3(viewMatrix);
        vec3 up=vec3(0.,1.,0.);
        vec3 sun=normalize(.58*toCamera+.55*across+.93*up);
        vec3 softbox=normalize(E+.23*up);
        float light=dot(N,sun);
        #if SKIN == 1
          light=.69*light+.33*dot(N,softbox)-.015;
        #elif FABRIC == 1
          light=.83*light+.18*dot(N,softbox)-.086;
        #endif
        float edge=dot(N,E);
        float rim=dot(N,normalize(-.88*across+.48*up-.41*toCamera));
        // Keep the broad colour fills of the face clear of fabric highlights.
        #if SKIN == 1
          vec3 shadow=mix(c0,c1,smoothstep(-.65,.1,light));
          vec3 lit=mix(c2,c3,.65*smoothstep(.13,.9,light));
          vec3 ink=mix(shadow,lit,.78*smoothstep(.075,.12,light)+.22*smoothstep(-.1,.38,light));
        #elif HAIR == 1
          vec3 ink=mix(c0,c1,smoothstep(-.42,.25,light));
          ink=mix(ink,c2,.7*smoothstep(.51,.67,light));
        #else
        vec3 ink=mix(c0,c1,.46*smoothstep(-.6,.09,light)+.54*smoothstep(-.26,-.215,light));
        float band=.50*smoothstep(.044,.147,light)+.50*smoothstep(-.19,.62,light);
        ink=mix(ink,c2,band);
        ink=mix(ink,c3,.194*smoothstep(.625,.702,light)+.60*smoothstep(.486,1.,light));
        ink*=mix(vec3(.86,.96,1.14),vec3(1.075,1.,.937),smoothstep(.05,.16,light));
        #if GLOSS == 1
          float spec=pow(max(0.,dot(N,normalize(E+sun+.41*up))),22.);
          ink+=vec3(.062,.061,.058)*spec;
          #if SCARLET == 1
            ink+=vec3(.108,.052,.042)*pow(spec,2.);
          ink+=vec3(.018,.002,.009)*(1.-smoothstep(-.48,.26,light));
          #endif
        #endif
        #if FABRIC == 1
          // Crossed screens fade under minification to avoid moire during flight.
          vec2 tex=vec2(weave.x+weave.z+weave.y,weave.y-weave.x-weave.z)*94.;
          float k=1.-smoothstep(.2,.62,max(fwidth(tex.x),fwidth(tex.y)));
          float dots=1.-smoothstep(.16,.42,length(fract(tex)-.5));
          float sparkle=pow(max(dot(N,normalize(E+sun)),0.),5.);
          ink*=1.+.106*k*(dots-.22)*smoothstep(-.12,.72,light);
          ink+=vec3(.022,.017,.015)*k*dots*sparkle;
          float fresnel=pow(1.-clamp(edge,0.,1.),2.);
          ink+=vec3(.059,.087,.118)*fresnel*smoothstep(-.71,.39,light);
          ink+=vec3(.16,.092,.046)*smoothstep(.23,.85,rim)*(1.-smoothstep(.10,.45,edge));
        #endif
        ink=mix(ink,c3,smoothstep(.38,.88,rim)*(1.-smoothstep(.06,.45,edge))*.84);
        float key=smoothstep(.38,.8,rim)*(1.-smoothstep(.09,.35,edge));
        #if FABRIC == 1
          ink+=key*vec3(.43,.205,.078);
        #endif
        ink*=.71+.29*smoothstep(.016,.152,edge);
        #endif
        gl_FragColor=vec4(ink,1.);
        #include <colorspace_fragment>
      }`
    })
    shades.set(tone,mat)
  }
  return shades.get(tone)!
}
// City scales the complete rig to its map. Contours use a world-space
// extrusion, so share one scale with every outline in the same render.
const inkScale={value:1}
export function setInkScale(factor:number){inkScale.value=factor}
const edgeMat=new Map<number,T.ShaderMaterial>()
function stroke(w:number) {
  if(!edgeMat.has(w)) edgeMat.set(w,new T.ShaderMaterial({
    side:T.BackSide,uniforms:{thickness:{value:w},inkScale},
    vertexShader:`uniform float thickness,inkScale;
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      vec3 n=normalize(normalMatrix*normal);
      v.xyz+=n*thickness*inkScale;
      v.z-=thickness*inkScale*.36;
      gl_Position=projectionMatrix*v;
    }`,
    fragmentShader:`void main(){gl_FragColor=vec4(0.009,0.006,0.018,1.);
    #include <colorspace_fragment>
    }`
  }))
  return edgeMat.get(w)!
}
export function group(root:Parent,name:string,x=0,y=0,z=0){
  const g=new T.Group()
  g.name=name; g.position.set(x,y,z); root.add(g);return g
}
export function solid(root:Parent,g:T.BufferGeometry,t:Tone,line=.0034){
  const m=new T.Mesh(g,color(t))
  m.name=t;root.add(m)
  if(line>0){const ink=new T.Mesh(g,stroke(line));ink.name='contour';m.add(ink)}
  return m
}
const sphere=new T.SphereGeometry(1,20,14)
export function oval(root:Parent,t:Tone,p:Point,r:Point,line=.002){
  const m=solid(root,sphere,t,line)
  m.position.set(...p);m.scale.set(...r);return m
}
export function section(root:Parent,t:Tone,rows:Section[],line=.0034,segments=32,openEnd?:'top'|'bottom') {
  const coords:number[]=[],idx:number[]=[]
  const pow=(x:number,e:number)=>Math.sign(x)*Math.pow(Math.abs(x),e)
  for(let i=0;i<rows.length;i++){
    const [y,w,d,z=0,x=0,k=2.3]=rows[i]
    for(let j=0;j<segments;j++){
      const a=j*Math.PI*2/segments
      coords.push(x+w*pow(Math.sin(a),2/k),y,z+d*pow(Math.cos(a),2/k))
      if(i>0){
        const a0=(i-1)*segments+j,b=(i-1)*segments+(j+1)%segments
        idx.push(a0,b,a0+segments,b,b+segments,a0+segments)
      }
    }
  }
  // End caps have a hard crease. Keep their normals off the curved walls.
  const last=coords.length-3*segments
  if(openEnd!=='bottom'){
    const bottom=coords.length/3
    coords.push(...coords.slice(0,3*segments))
    for(let j=1;j<segments-1;j++)idx.push(bottom,bottom+j+1,bottom+j)
  }
  if(openEnd!=='top'){
    const top=coords.length/3
    coords.push(...coords.slice(last,last+3*segments))
    for(let j=1;j<segments-1;j++)idx.push(top,top+j,top+j+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));g.setIndex(idx);g.computeVertexNormals()
  return solid(root,g,t,line)
}
// The costume and facial markings follow the curved surface, including between corners.
export function front(rows:Section[],x:number,y:number) {
  let i=1
  while(i<rows.length-1 && rows[i][0]<y)i++
  const a=rows[i-1],b=rows[i],u=T.MathUtils.clamp((y-a[0])/(b[0]-a[0]),0,1)
  const at=(r:Section)=>{
    const k=r[5]??2.3
    return (r[3]??0)+r[2]*Math.pow(Math.max(0,1-Math.pow(Math.abs((x-(r[4]??0))/r[1]),k)),1/k)
  }
  return T.MathUtils.lerp(at(a),at(b),u)
}
export function patch(root:Parent,t:Tone,points:XY[],surface:(x:number,y:number)=>number,steps=5){
  const contour=points.map(([x,y])=>new T.Vector2(x,y))
  const coords:number[]=[],idx:number[]=[]
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(contour,[])){
    for(let i=0;i<=steps;i++){
      const start=coords.length/3
      for(let j=0;j<=steps-i;j++){
        const z=contour[a].clone().multiplyScalar((steps-i-j)/steps).addScaledVector(contour[b],i/steps).addScaledVector(contour[c],j/steps)
        coords.push(z.x,z.y,surface(z.x,z.y))
        if(i+j<steps){
          const q=start+j,r=q+steps-i+1
          idx.push(q,r,q+1)
          if(i+j<steps-1)idx.push(q+1,r,r+1)
        }
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));g.setIndex(idx);g.computeVertexNormals()
  return solid(root,g,t,0)
}
export function pen(root:Parent,t:Tone,points:Point[],radius=.002){
  const path=new T.CatmullRomCurve3(points.map(p=>new V(...p)))
  return solid(root,new T.TubeGeometry(path,points.length*3,radius,5,false),t,0)
}
