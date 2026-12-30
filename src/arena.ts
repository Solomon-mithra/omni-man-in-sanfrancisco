import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {group} from './ink'

export function arena(scene:T.Scene){
  const level=group(scene,'Summit')
  const drama={value:0}
  const sky=new T.Mesh(new T.SphereGeometry(200,48,28),new T.ShaderMaterial({
    uniforms:{drama},side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;
    void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
    varying vec3 dir;uniform float drama;
    float rand(vec2 p){return fract(sin(dot(p,vec2(13.71,87.11)))*15731.3);}
    float cloud(vec2 p){
      vec2 i=floor(p),t=fract(p);t=t*t*(3.-2.*t);
      return mix(mix(rand(i),rand(i+vec2(1.,0.)),t.x),mix(rand(i+vec2(0.,1.)),rand(i+1.),t.x),t.y);
    }
    void main(){
      vec3 d=normalize(dir);
      float height=smoothstep(-.13,.42,d.y);
      vec3 col=mix(vec3(.99,.762,.64),vec3(.147,.42,.78),pow(height,.65));
      col+=vec3(.18,.22,.23)*(1.-smoothstep(.01,.26,abs(d.y-.015)));
      float sun=length(d-normalize(vec3(-.39,.145,-1.)));
      col+=vec3(.86,.44,.21)*exp(-sun*4.)+vec3(.9,.68,.41)*(1.-smoothstep(.07,.072,sun));
      vec2 uv=vec2(atan(d.x,-d.z)*4.,d.y*17.);
      float m=.60*cloud(uv)+.26*cloud(uv*2.4)+.14*cloud(uv*6.);
      float haze=smoothstep(.012,.18,d.y)*(1.-smoothstep(.38,.62,d.y));
      col=mix(col,vec3(1.,.935,.835),haze*(.25*smoothstep(.51,.52,m)+.28*smoothstep(.6,.625,m)+.31*smoothstep(.63,.65,m)));
      col=mix(col,vec3(.21,.012,.025)+col*vec3(1.,.155,.09),drama);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  }))
  level.add(sky)
  const plane=new T.Mesh(new T.PlaneGeometry(21.6,21.6),new T.ShaderMaterial({
    uniforms:{drama},vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform float drama;varying vec2 p;
      float stripe(float x,float w){return 1.-smoothstep(w,w+max(.001,fwidth(x)),abs(x));}
      void main(){
        vec2 q=p/1.48+vec2(0.,.5);
        vec2 g=abs(fract(q+.5)-.5);
        float seam=min(g.x,g.y),rad=length(p);
        vec2 cell=floor(q);
        float variation=fract(sin(dot(cell,vec2(3.174,72.93)))*1234.35);
        vec3 c=mix(vec3(.17,.239,.32),vec3(.215,.296,.375),variation);
        c*=1.-.69*stripe(seam,.0038);
        c+=vec3(.082)*stripe(seam-.008,.0018);
        c*=1.-.7*stripe(length(g-.047),.006);
        float paint=stripe(rad-3.96,.018)+.67*stripe(rad-4.08,.004);
        paint+=stripe(rad-3.83,.041)*step(.61,fract(atan(p.y,p.x)*15.279));
        paint+=stripe(abs(p.x)-.092,.025)*step(4.,abs(p.y));
        c=mix(c,vec3(.74,.817,.81),clamp(paint,0.,.84));
        c=mix(c,vec3(.82,.46,.13),stripe(abs(p.y)-5.26,.04));
        c*=1.-.25*smoothstep(2.,7.,rad);
        c+=vec3(.21,.18,.16)*exp(-abs(p.x+.4*p.y+2.)*.8)*smoothstep(-1.,5.,p.y);
        c=mix(c,c*vec3(.81,.26,.29),drama);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  plane.rotation.x=-Math.PI/2
  level.add(plane)
  const blocks:T.BufferGeometry[]=[]
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,angle=0,windows=0)=>{
    const b=new T.BoxGeometry(w,h,d)
    b.rotateY(angle);b.translate(x,y,z)
    const tint=new T.Color(c),colors=[],tags=[]
    for(let i=0;i<24;i++){colors.push(tint.r,tint.g,tint.b);tags.push(windows)}
    b.setAttribute('color',new T.Float32BufferAttribute(colors,3));b.setAttribute('windows',new T.Float32BufferAttribute(tags,1));blocks.push(b)
  }
  let seed=17653
  function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
  for(let layer=0;layer<4;layer++){
    for(let j=0;j<72;j++){
      const a=j*Math.PI/36+rnd()*.048,r=17+layer*11+rnd()*8
      const x=r*Math.sin(a),z=r*Math.cos(a)
      const crown=(rnd()**2*6-1.1+layer*.3)*(1+layer*.37)
      const w=1.1+rnd()*2.3,d=1.2+rnd()*2.5
      const tint=[0x566e89,0x7188a3,0x6c83a2,0x617993,0x425473][Math.floor(5*rnd())]
      box(x,crown-12,z,w,24,d,tint,0,1)
      box(x,crown+.08,z,w*1.04,.16,d*1.04,0xb6c7d2)
      if(rnd()<.68){
        box(x,crown+.34,z,w*.74,.6,d*.73,tint,0,1)
        box(x,crown+.78,z,w*.42,.35,d*.4,0x97a6bf)
        if(rnd()<.46)box(x,crown+1.6,z,.062,2,.062,0x58637e)
      }
    }
  }
  for(let j=0;j<4;j++){
    const a=j*Math.PI/2,c=Math.cos(a),s=Math.sin(a)
    const beam=(x:number,y:number,z:number,w:number,h:number,d:number,col:number)=>box(c*x+s*z,y,-s*x+c*z,w,h,d,col,a)
    beam(0,.066,-8,16,.132,.35,0x33475a)
    beam(0,.14,-8,16,.026,.35,0x97a6b3)
    beam(0,.23,-8,16,.045,.04,0x2e4159)
    beam(0,.45,-8,16,.045,.055,0x354963)
    beam(0,.48,-8,16,.013,.056,0xdfe7ea)
    for(let i=-4;i<=4;i++){
      beam(i*2,.23,-8,.065,.54,.087,0x26374b)
      beam(i*2,.52,-8,.08,.026,.091,0xffb552)
      beam(i*2,.008,-6.26,1.8,.014,.045,0xced8d2)
    }
    for(const k of [-1,1]){
      for(let n=0;n<7;n++)beam(k*(6.1+n*.14),.011,-6,.06,.014,.24,0xffc65a)
      beam(k*7,.31,-7.3,.82,.62,.97,0x263952)
      beam(k*7,.66,-7.3,.84,.07,.99,0x728da5)
      beam(k*7,.52,-6.8,.72,.055,.025,0x91eaff)
    }
  }
  const buildings=new T.Mesh(mergeGeometries(blocks),new T.ShaderMaterial({
    vertexColors:true,uniforms:{drama},
    vertexShader:`attribute float windows;varying vec3 base,v,n;varying float facade;
    void main(){base=color;v=position;n=normal;facade=windows;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float drama; varying vec3 base,v,n;varying float facade;
      void main(){
        vec3 c=base*(.58+.43*dot(n,vec3(-.69,.8,.28)));
        if(facade>.5&&n.y==0.){
          vec2 cell=vec2((v.x+v.z)*4.,v.y*3.);
          float open=step(.29,fract(cell.x))*step(.34,fract(cell.y));
          float lit=step(.84,fract(sin(dot(floor(cell),vec2(92.58,9.37)))*345.67));
          c=mix(c,mix(vec3(.035,.088,.14),vec3(.92,.63,.34),lit),open*.51);
          c+=.036*step(.81,fract(cell.x*.25));
        }
        float haze=1.-exp(-max(0.,length(v.xz)-9.)*.034);
        c=mix(c,vec3(.69,.78,.89),haze);
        c=mix(c,vec3(.038,.006,.021)+c*vec3(.56,.08,.115),drama);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  level.add(buildings)
  for(const b of blocks)b.dispose()
  function shadow(){
    const m=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
      uniforms:{alpha:{value:1}},transparent:true,depthWrite:false,
      vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 u;uniform float alpha;
      void main(){float d=length(u-.5);
      float f=.44*(1.-smoothstep(.05,.48,d))+.19*(1.-smoothstep(.22,.245,d));
      gl_FragColor=vec4(.027,.063,.12,f*alpha);}`
    }))
    m.rotation.x=-Math.PI/2;level.add(m)
    return (p:T.Vector3)=>{
      m.position.set(p.x+.09,.007,p.z-.026)
      m.scale.set(1.58+p.y*.24,.73+p.y*.24,1)
      m.material.uniforms.alpha.value=Math.min(1,2.05/Math.max(.1,p.y))
    }
  }
  const a=shadow(),b=shadow()
  return {level,drama,update:(p:T.Vector3,q:T.Vector3)=>{a(p);b(q)}}
}
