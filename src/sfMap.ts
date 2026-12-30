import * as T from 'three'
import type {CityLight} from './cityLight'
import data from './sfData.json'
import {aerialShader,aerialUniforms} from './aerial'
import {atmosphere,weatherTexture} from './sfSky'
import {roadDetail} from './sfStreets'
import regionHeights from './bayHeights.json'
import {vegetation} from './sfTrees'

// World coordinates are east and south, compressed by 3.8 around 37.77, -122.447.
// The offline generator quantizes vertices and footprints to 1/8 of a game unit.
const {half,step}=data
const extent=half*2, stride=extent/step+1
function unpack(encoded:string){
  const bytes=atob(encoded)
  const array=new Int16Array(bytes.length/2)
  for(let i=0;i<array.length;i++)array[i]=bytes.charCodeAt(2*i)|(bytes.charCodeAt(2*i+1)<<8)
  return array
}
function paths(encoded:string){
  const raw=unpack(encoded),items:number[][]=[]
  for(let i=0;i<raw.length;){
    const n=raw[i++],row=[raw[i++]/8]
    for(let j=0;j<n;j++)row.push(raw[i++]/8)
    items.push(row)
  }
  return items
}

const height=unpack(data.heights), trees=unpack(data.trees)
const coast=paths(data.land), parks=paths(data.parks), lakes=paths(data.lakes)
export const roads:number[][]=paths(data.roads)
export const streetcar:number[]=paths(data.streetcar)[0]
export const lots:number[][]=[]
const parcels=unpack(data.lots)
for(let i=0;i<parcels.length;i+=5)
  lots.push([parcels[i]/8,parcels[i+1]/8,parcels[i+2]/8,parcels[i+3]/8,parcels[i+4]/4000])

// Sample the same diagonal split as PlaneGeometry so vehicles follow the exact
// rendered hill slopes and cross intersections without hovering or clipping.
export function ground(x:number,z:number):number{
  const u=(x+half)/step,v=(z+half)/step
  if(u<0||v<0||u>=stride-1||v>=stride-1)return 0
  const a=Math.floor(u),b=Math.floor(v),i=a+b*stride
  const s=u-a,t=v-b
  const h=s+t<=1?height[i]*(1-s-t)+height[i+1]*s+height[i+stride]*t
    :height[i+stride+1]*(s+t-1)+height[i+1]*(1-t)+height[i+stride]*(1-s)
  return Math.max(0,h*.25)
}

type Ctx=CanvasRenderingContext2D
function path(ctx:Ctx,line:number[]){
  ctx.moveTo(line[1],line[2])
  for(let i=3;i<line.length;i+=2)ctx.lineTo(line[i],line[i+1])
}
function region(ctx:Ctx,polys:number[][],color:string,edge?:string,width=1){
  ctx.beginPath()
  for(const line of polys){path(ctx,line);ctx.closePath()}
  ctx.fillStyle=color;ctx.fill('evenodd')
  if(edge){ctx.lineWidth=width;ctx.strokeStyle=edge;ctx.stroke()}
}
function stroke(ctx:Ctx,width:number,color:string,extra=0,multiplier=1){
  ctx.beginPath()
  for(const line of roads)if(line[0]===width)path(ctx,line)
  ctx.strokeStyle=color;ctx.lineWidth=width*multiplier+extra;ctx.stroke()
}

// Keep the mini-map north up. Its vector paths share the road and coastline
// coordinates with flight, traffic, and fast travel.
export function paintMap(ctx:Ctx){
  const size=ctx.canvas.width
  ctx.save()
  ctx.setTransform(size/extent,0,0,size/extent,size*.5,size*.5)
  ctx.lineJoin='round';ctx.lineCap='round'
  ctx.fillStyle='#1b4461';ctx.fillRect(-half,-half,extent,extent)
  region(ctx,coast,'#758b8f','#4c8b9f',18)
  region(ctx,coast,'#8e9b9b','#cbdbcb',6)
  region(ctx,parks,'#3c725f')
  region(ctx,lakes,'#1b4461')
  stroke(ctx,5.5,'#bfc7bd',-.8)
  for(const width of [8,10])stroke(ctx,width,'#ffdc92',.9)
  ctx.restore()
}

function streetTexture(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=2048
  const ctx=canvas.getContext('2d',{alpha:false})!
  ctx.setTransform(canvas.width/extent,0,0,canvas.height/extent,canvas.width*.5,canvas.height*.5)
  ctx.lineJoin='round';ctx.lineCap='round'
  ctx.fillStyle='#cfb890';ctx.fillRect(-half,-half,extent,extent)
  region(ctx,coast,'#999563','#d2bb98',10)
  ctx.fillStyle='#a69e91'
  for(const [x,z,w,d] of lots)ctx.fillRect(x-w*.8,z-d*.8,w*1.6,d*1.6)
  region(ctx,parks,'#637747')
  region(ctx,lakes,'#336370','#748675',1.4)
  for(const w of [5.5,8,10])stroke(ctx,w,'#bcb8ad',2.12)
  for(const w of [5.5,8,10])stroke(ctx,w,'#575b60')
  const texture=new T.CanvasTexture(canvas)
  texture.flipY=false;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
  return texture
}

const declarations=`
  ${atmosphere}
  varying vec3 world;
  uniform sampler2D skyline;
  uniform sampler2D weather;
  uniform vec2 origin;
  float obstruction(vec3 p){
    #ifdef LOCAL_SHADOW
      vec2 uv=(p.xz-origin+vec2(.5,-.375)*p.y)/448.+.5;
      float edge=max(abs(uv.x-.5),abs(uv.y-.5));
      float caster=texture2D(skyline,uv).r*170.;
      return smoothstep(.88,1.42,caster-p.y)*(1.-smoothstep(.418,.495,edge));
    #else
      return 0.;
    #endif
  }
`

// Share terrain vertices and normals across patches. Separate index lists
// let the renderer skip hills behind the camera without seams at the edges.
function terrainPatches(parent:T.Group,mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>,span:number){
  const g=mesh.geometry,idx=g.index!,pos=g.getAttribute('position')
  const chunks=new Map<number,{indices:number[],bounds:T.Box3}>()
  const stop=Math.min(idx.count,g.drawRange.count)
  const point=new T.Vector3()
  for(let i=0;i<stop;i+=3){
    const first=idx.getX(i)
    const key=Math.floor(pos.getX(first)/span)+Math.floor(pos.getZ(first)/span)*128
    let chunk=chunks.get(key)
    if(!chunk){chunk={indices:[],bounds:new T.Box3()};chunks.set(key,chunk)}
    for(let n=i;n<i+3;n++){
      const k=idx.getX(n)
      chunk.indices.push(k)
      chunk.bounds.expandByPoint(point.fromBufferAttribute(pos,k))
    }
  }
  for(const {indices,bounds} of chunks.values()){
    const piece=new T.BufferGeometry()
    piece.setAttribute('position',pos);piece.setAttribute('normal',g.getAttribute('normal'))
    piece.setIndex(indices)
    piece.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
    const tile=new T.Mesh(piece,mesh.material)
    tile.name=mesh.name;tile.onBeforeRender=mesh.onBeforeRender
    parent.add(tile)
  }
}

export function terrain(parent:T.Group,light?:CityLight){
  const geometry=new T.PlaneGeometry(extent,extent,stride-1,stride-1)
  geometry.rotateX(-Math.PI/2)
  const position=geometry.getAttribute('position')
  for(let i=0;i<height.length;i++)position.setY(i,height[i]*.25)
  geometry.computeVertexNormals()
  const triangles=geometry.index!.array
  let visible=0
  for(let i=0;i<triangles.length;i+=3){
    const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
    if(height[a]<0&&height[b]<0&&height[c]<0)continue
    triangles[visible++]=a;triangles[visible++]=b;triangles[visible++]=c
  }
  geometry.setDrawRange(0,visible)
  const detail=roadDetail(parent,roads,streetcar,ground,light)
  const shader=new T.ShaderMaterial({
    defines:light?{LOCAL_SHADOW:1}:{},
    uniforms:{...light?.uniforms,...aerialUniforms(),...detail.uniforms,
      weather:{value:weatherTexture()},streets:{value:streetTexture()}},
    vertexShader:`varying vec3 world,up;
      void main(){
        up=normal;world=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      ${declarations}
      ${aerialShader}
      varying vec3 up;
      uniform sampler2D streets,nearRoad,cityRoad;
      uniform vec2 roadOrigin,cityOrigin;
      uniform float span,citySpan;
      void main(){
        float d=distance(world,cameraPosition);
        vec2 p=world.xz;
        vec3 base=texture2D(streets,p/${extent}.+.5).rgb;
        vec4 photo=aerial(p);
        float green=smoothstep(.012,.057,base.g-base.b);
        float farView=smoothstep(26.,186.,d);
        vec3 tex=mix(base,photo.rgb,photo.a*(.58+.27*max(green,farView)));
        vec2 midUV=(p-cityOrigin)/citySpan+.5;
        vec4 roadMid=texture2D(cityRoad,midUV);
        float radiusMid=max(abs(midUV.x-.5),abs(midUV.y-.5));
        float midWeight=(1.-smoothstep(.392,.494,radiusMid))*(1.-smoothstep(220.,323.,d));
        tex=mix(tex,roadMid.rgb,roadMid.a*midWeight);
        vec2 uv=(p-roadOrigin)/span+.5;
        vec4 road=texture2D(nearRoad,uv);
        float radius=max(abs(uv.x-.5),abs(uv.y-.5));
        float nearWeight=(1.-smoothstep(.279,.49,radius))*(1.-smoothstep(27.,63.,d));
        tex=mix(tex,road.rgb,road.a*nearWeight);
        vec4 grain=texture2D(weather,p*.093);
        float soil=texture2D(weather,p*.0082).r;
        float noise=texture2D(weather,p*.548).a;
        float grainAmount=.743+.46*grain.r+.44*(grain.a-.5)+.274*(noise-.5);
        tex*=mix(grainAmount,.79+.39*soil,smoothstep(8.,115.,d));
        float pavement=smoothstep(.16,.34,road.r)*nearWeight*road.a;
        vec2 joints=abs(fract(p*vec2(.729,.46))-.5);
        vec2 aa=max(fwidth(p),vec2(.001));
        float seam=1.-min(smoothstep(.004,.013+aa.x,joints.x),smoothstep(.004,.013+aa.y,joints.y));
        tex*=1.-.32*seam*pavement*(1.-smoothstep(.012,.19,max(aa.x,aa.y)));
        float beach=1.-smoothstep(.24,1.34,world.y);
        tex=mix(tex,vec3(.38,.294,.194)*grainAmount,beach*.71);
        vec3 n=normalize(up+vec3(grain.g-.5,0.,grain.b-.5)*.048);
        float lit=max(0.,dot(n,baySun));
        float shadow=obstruction(world);
        vec3 ink=tex*(vec3(.294,.378,.481)+vec3(.915,.788,.617)*lit*(1.-shadow));
        gl_FragColor=vec4(airPerspective(ink,world),1.);
        #include <colorspace_fragment>
      }`
  })
  const land=new T.Mesh(geometry,shader)
  land.name='San Francisco hills, streets and waterfront'
  land.onBeforeRender=(_renderer,_scene,camera)=>detail.refresh(camera.position)
  terrainPatches(parent,land,540)
  horizon(parent)
  ocean(parent,light)
  vegetation(parent,trees,ground,light)
}

// Real elevations around the city, from the Marin Headlands across to the East
// Bay. The inner rim shares all its vertices with the fine collision lattice.
function horizon(parent:T.Group){
  const outer=regionHeights.half,spacing=regionHeights.step
  const samples=atob(regionHeights.samples),sideLength=2*outer/spacing+1
  const geometry=new T.PlaneGeometry(outer*2,outer*2,sideLength-1,sideLength-1)
  geometry.rotateX(-Math.PI/2)
  const positions=geometry.getAttribute('position')
  for(let i=0;i<samples.length;i++){
    const x=Math.round(positions.getX(i)),z=Math.round(positions.getZ(i))
    let h=samples.charCodeAt(i)||-2
    if(Math.max(Math.abs(x),Math.abs(z))===half){
      h=height[(x+half)/step+(z+half)/step*stride]*.25
    }
    positions.setY(i,h)
  }
  const index=geometry.index!.array
  const vertices=Array.from(positions.array),faces:number[]=[]
  const onEdge=(i:number)=>Math.max(Math.abs(positions.getX(i)),Math.abs(positions.getZ(i)))===half
  // Subdivide any coarse edge touching the central DEM to share its 12-unit
  // spacing. This closes the seam along the northern and southern ridges.
  function join(a:number,b:number,c:number){
    const strideRatio=spacing/step
    let previous=a
    for(let j=1;j<strideRatio;j++){
      const x=T.MathUtils.lerp(positions.getX(a),positions.getX(b),j/strideRatio)
      const z=T.MathUtils.lerp(positions.getZ(a),positions.getZ(b),j/strideRatio)
      const h=height[(x+half)/step+(z+half)/step*stride]*.25
      const next=vertices.length/3
      vertices.push(x,h,z)
      faces.push(previous,next,c)
      previous=next
    }
    faces.push(previous,b,c)
  }
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2]
    const x=(positions.getX(a)+positions.getX(b)+positions.getX(c))/3
    const z=(positions.getZ(a)+positions.getZ(b)+positions.getZ(c))/3
    if(Math.max(Math.abs(x),Math.abs(z))<half)continue
    if(onEdge(a)&&onEdge(b))join(a,b,c)
    else if(onEdge(b)&&onEdge(c))join(b,c,a)
    else if(onEdge(c)&&onEdge(a))join(c,a,b)
    else if(Math.max(positions.getY(a),positions.getY(b),positions.getY(c))>0)faces.push(a,b,c)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  const edge=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{weather:{value:weatherTexture()}},
    vertexShader:`varying vec3 world,n;
      void main(){world=position;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      ${declarations}
      varying vec3 n;
      void main(){
        float light=max(.0,dot(normalize(n),baySun));
        float scrub=texture2D(weather,world.xz*.0058).r;
        float foliage=texture2D(weather,world.xz*.0327).r;
        vec3 surface=mix(vec3(.049,.087,.061),vec3(.268,.217,.118),smoothstep(.36,.71,scrub));
        vec3 ink=surface*(.37+light*.74)*(.416+1.18*foliage);
        gl_FragColor=vec4(airPerspective(ink,world),1.);
        #include <colorspace_fragment>
      }`
  }))
  edge.name='Marin and East Bay terrain'
  terrainPatches(parent,edge,1620)
}

function ocean(parent:T.Group,light?:CityLight){
  const levels=new Uint8Array(height.length)
  for(let i=0;i<height.length;i++)levels[i]=height[i]<0?0:255
  const mask=new T.DataTexture(levels,stride,stride,T.RedFormat)
  mask.magFilter=mask.minFilter=T.LinearFilter;mask.needsUpdate=true
  const water=new T.Mesh(new T.PlaneGeometry(16000,16000).rotateX(-Math.PI/2),new T.ShaderMaterial({
    defines:light?{LOCAL_SHADOW:1}:{},
    uniforms:{...light?.uniforms,coast:{value:mask},clock:{value:0},weather:{value:weatherTexture()}},
    vertexShader:`varying vec3 world;
      void main(){world=position;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
    fragmentShader:`
      ${declarations}
      uniform sampler2D coast;
      uniform float clock;
      void main(){
        vec3 eye=normalize(cameraPosition-world);
        vec2 q=world.xz;
        float t=clock;
        // Four differently oriented wave bands avoid repeating the same
        // wavelets and filter down to a broad swell in the distance.
        vec4 swell=texture2D(weather,q*.0037+vec2(.0021,-.00037)*t);
        vec4 chop=texture2D(weather,q*vec2(.021,.052)+vec2(-.009,.018)*t);
        vec4 ripple=texture2D(weather,mat2(.084,-.081,.042,.194)*q+vec2(.036,.017)*t);
        vec4 micro=texture2D(weather,mat2(.21,.116,-.236,.4)*q+vec2(.047,-.011)*t);
        vec2 slope=(swell.gb-.5)*.147+(chop.gb-.5)*.237+(ripple.gb-.5)*.213+(micro.gb-.5)*.182;
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        float facing=max(0.,dot(n,eye));
        vec3 reflected=reflect(-eye,n);
        reflected.y=abs(reflected.y);
        float shore=texture2D(coast,q/${extent+step}.+.5).r;
        shore*=1.-smoothstep(${half-2}.,${half+38}.,max(abs(q.x),abs(q.y)));
        float shallow=smoothstep(.0,.35,shore);
        float fresnel=.026+.85*pow(1.-facing,4.54);
        vec3 waterColor=mix(vec3(.009,.055,.105),vec3(.013,.136,.164),smoothstep(.12,.84,swell.r));
        waterColor=mix(waterColor,vec3(.05,.239,.216),shallow*.78);
        // Break up the hard edge of long bridge shadows with the wave slopes.
        float occlusion=obstruction(world+vec3(slope.x,0.,slope.y)*3.1);
        vec3 reflectedSky=skyRadiance(reflected);
        float glint=pow(max(0.,dot(reflected,baySun)),490.);
        float reflectedStructure=0.;
        if(distance(cameraPosition,world)<350.){
          // Project a few points on the reflected ray into the live obstruction
          // atlas, allowing collapsing spans to change their reflection as well.
          reflectedStructure=.32*obstruction(world+reflected*4.8)+.3*obstruction(world+reflected*11.)
            +.26*obstruction(world+reflected*22.)+.12*obstruction(world+reflected*49.);
          vec3 metal=mix(vec3(.076,.085,.104),vec3(.294,.058,.021),step(q.x,-490.)*step(q.y,-1060.));
          reflectedSky=mix(reflectedSky,metal,min(.71,reflectedStructure*1.47));
        }
        vec3 ink=mix(waterColor*(.64+.63*chop.r),reflectedSky,fresnel);
        ink+=vec3(2.29,1.954,1.493)*glint;
        ink*=mix(vec3(1.),vec3(.39,.526,.593),occlusion*.72);
        float cap=smoothstep(.772,.952,chop.r*.61+ripple.r*.32+micro.a*.18);
        float breaker=smoothstep(.26,.41,shore+chop.r*.153+.083*sin(.61*q.x+t*1.73));
        float foam=max(cap*.34,breaker*smoothstep(.349,.779,ripple.r+.21*micro.a));
        ink=mix(ink,vec3(.784,.837,.842),foam);
        gl_FragColor=vec4(airPerspective(ink,world),1.);
        #include <colorspace_fragment>
      }`
  }))
  water.onBeforeRender=()=>{water.material.uniforms.clock.value=performance.now()*.001}
  water.name='Pacific and San Francisco Bay'
  parent.add(water)
}
