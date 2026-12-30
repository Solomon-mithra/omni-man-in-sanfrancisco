import * as T from 'three'

// Linear-light sky shared by the background, façades, sea and terrain. The
// sun direction is the inverse of the projection used by the skyline atlas.
export const atmosphere=`
  const vec3 baySun=vec3(-.42399915,.84799830,.31799936);
  vec3 skyRadiance(vec3 ray){
    float y=max(0.,ray.y);
    float forwardLight=max(0.,dot(ray,baySun));
    float horizon=exp(-8.24*y);
    vec3 blue=mix(vec3(.014,.073,.266),vec3(.197,.448,.837),exp(-3.31*y));
    // Warm marine haze is strongest to the west. Shared by the water and glass.
    float west=smoothstep(-.52,.82,-ray.x);
    vec3 haze=mix(vec3(.754,.79,.864),vec3(1.22,.643,.341),west);
    vec3 sky=mix(blue,haze,horizon);
    sky+=vec3(.21,.057,.024)*west*exp(-15.*abs(y-.103));
    sky+=vec3(.094,.073,.055)*pow(forwardLight,4.);
    sky+=vec3(.46,.384,.274)*pow(forwardLight,54.);
    sky+=vec3(2.3,1.89,1.33)*pow(forwardLight,850.);
    return sky;
  }
  vec3 airPerspective(vec3 rgb,vec3 world){
    vec3 sight=world-cameraPosition;
    float d=max(.001,length(sight));
    vec3 ray=sight/d;
    float height=max(0.,.5*(cameraPosition.y+world.y));
    float seaLayer=exp(-height*.008);
    float fogDistance=max(0.,d-24.);
    float density=.000197+.000128*seaLayer+.00027*smoothstep(370.,1680.,d);
    // A cool, low marine layer gathers toward the Pacific.
    float marine=smoothstep(420.,2010.,-.5*(cameraPosition.x+world.x));
    density+=marine*.000222*seaLayer;
    vec3 scatter=vec3(.434,.565,.755)+vec3(.255,.091,.015)*marine*seaLayer;
    scatter+=vec3(.163,.139,.105)*pow(max(0.,dot(ray,baySun)),4.);
    scatter+=vec3(.34,.096,.03)*smoothstep(-.59,.91,-ray.x)*exp(-12.*abs(ray.y));
    scatter=mix(scatter,skyRadiance(ray),smoothstep(850.,5150.,d));
    float haze=1.-exp(-density*fogDistance);
    haze=mix(haze,1.,smoothstep(4200.,5530.,d));
    return mix(rgb,scatter,haze);
  }
`

// Periodic noise atlas. Red holds octave-weighted density, green and blue
// are slopes for normal mapping, alpha holds fine unfiltered grain.
let atlas:T.DataTexture|undefined
export function weatherTexture(){
  if(atlas)return atlas
  const n=256,mask=n-1
  let seed=34875
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const texels=new Uint8Array(n*n*4)
  const field=new Float32Array(n*n)
  const waves=new Float32Array(n*n)
  const ease=(v:number)=>v*v*(3-2*v)
  for(let cells=4,weight=.53;cells<=n;cells*=2,weight*=.49){
    const nodes=Float32Array.from({length:cells*cells},()=>random())
    for(let y=0;y<n;y++){
      const row=y*cells/n, iy=Math.floor(row),fy=ease(row-iy)
      const down=((iy+1)%cells)*cells,up=iy*cells
      for(let x=0;x<n;x++){
        const col=x*cells/n,ix=Math.floor(col),j=(ix+1)%cells,fx=ease(col-ix)
        const a=nodes[up+ix]*(1-fx)+nodes[up+j]*fx
        const b=nodes[down+ix]*(1-fx)+nodes[down+j]*fx
        const value=a+(b-a)*fy
        field[y*n+x]+=weight*value
        if(cells<=64)waves[y*n+x]+=weight*value
      }
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x
    const sx=waves[y*n+((x+1)&mask)]-waves[y*n+((x-1)&mask)]
    const sy=waves[((y+1)&mask)*n+x]-waves[((y-1)&mask)*n+x]
    texels[4*i]=Math.round(Math.min(255,field[i]*255))
    texels[4*i+1]=T.MathUtils.clamp(128+2550*sx,0,255)
    texels[4*i+2]=T.MathUtils.clamp(128+2550*sy,0,255)
    texels[4*i+3]=Math.floor(random()*256)
  }
  atlas=new T.DataTexture(texels,n,n,T.RGBAFormat)
  atlas.magFilter=T.LinearFilter;atlas.minFilter=T.LinearMipmapLinearFilter
  atlas.wrapS=atlas.wrapT=T.RepeatWrapping
  atlas.generateMipmaps=true;atlas.needsUpdate=true
  return atlas
}

export function sky(parent:T.Group):void{
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{weather:{value:weatherTexture()},clock:{value:0}},
    vertexShader:`
      varying vec3 viewRay;
      void main(){
        viewRay=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      ${atmosphere}
      varying vec3 viewRay;
      uniform sampler2D weather;
      uniform float clock;
      float clouds(vec2 p){
        vec2 twist=texture2D(weather,p*.39).gb-.5;
        vec2 q=p+.035*twist;
        return .79*texture2D(weather,q).r+.21*texture2D(weather,q*3.91).r;
      }
      void main(){
        vec3 ray=normalize(viewRay);
        float horizon=smoothstep(.004,.118,ray.y);
        vec3 sky=skyRadiance(ray);
        if(ray.y>0.){
          float spread=max(.046,ray.y);
          vec2 p=(ray.xz/spread)*.37+cameraPosition.xz*.000392;
          p+=vec2(-.00104,.00032)*clock;
          float cover=clouds(p);
          float west=smoothstep(.24,.88,-ray.x);
          float threshold=.582-west*.061+.034*ray.y;
          float alpha=smoothstep(threshold-.053,threshold+.126,cover);
          float sunCover=clouds(p+baySun.xz*.038);
          float shine=clamp(.75+4.4*(cover-sunCover)-.86*cover,.04,1.);
          vec3 cloud=mix(vec3(.333,.379,.568),vec3(1.24,1.024,.82),shine);
          float forwardLight=max(0.,dot(ray,baySun));
          cloud+=vec3(.45,.12,.024)*west*(1.-smoothstep(.04,.44,ray.y));
          cloud+=vec3(.43,.377,.293)*pow(forwardLight,6.)*(1.-alpha*.53);
          // Wisps above the lower bank and a soft rim on sun-facing edges.
          float cirrus=texture2D(weather,p*vec2(.49,1.88)+.41).r;
          sky=mix(sky,vec3(1.,.755,.632),horizon*.22*smoothstep(.48,.72,cirrus));
          sky=mix(sky,cloud,alpha*horizon*.966);
          sky+=vec3(4.4,3.76,2.9)*smoothstep(.999916,.999974,forwardLight)*(1.-.92*alpha);
        }
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  })
  const dome=new T.Mesh(new T.BoxGeometry(2,2,2),material)
  dome.name='Pacific daylight'
  dome.frustumCulled=false
  // Fill just the unoccupied background pixels after opaque city geometry.
  dome.renderOrder=900
  dome.onBeforeRender=()=>{material.uniforms.clock.value=performance.now()*.001}
  const sun=new T.DirectionalLight(0xffddad,2.32)
  sun.position.set(-.5,1,.375).normalize()
  parent.add(dome,sun,new T.HemisphereLight(0xe5f1ff,0x948777,1.61))
}
