import * as T from 'three'
import {covers,sectionScale} from './buildingContacts'
import {cameraCutaway} from './facade'
import {atmosphere} from './sfSky'
import type {FrameAxes} from './fracture'
import {furnish,type Fitting} from './furniture'

type Partition={across:boolean,line:number,left:number,right:number,door:number}
export type FloorPlan=ReturnType<typeof floorPlan>
export const doorHalfWidth=.157,doorHeight=.688

// One floor plan per building. Local X/Z follow the damage grid and Y is a
// fraction of a story. The same plan is instanced up the whole facade.
export function floorPlan(f:FrameAxes){
  const {b,w,d,c,s,ny,dy}=f
  let rings=b.rings.map(ring=>{
    const local:number[]=[]
    for(let i=0;i<ring.length;i+=2){
      const x=ring[i]-b.x,z=ring[i+1]-b.z
      local.push(c*x-s*z,s*x+c*z)
    }
    return local
  })
  if(b.name==='Transamerica Pyramid')rings=[[-7.5,-7.5,7.5,-7.5,7.5,7.5,-7.5,7.5]]
  if(b.name==='Salesforce Tower'){
    const ring:number[]=[]
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16+f.yaw
      ring.push(7.89*Math.cos(a),7.89*Math.sin(a))
    }
    rings=[ring]
  }
  const fittings:Fitting[]=[],partitions:Partition[]=[]
  const anchors:number[]=[]
  let anchorX=0,anchorZ=0,pivot=0
  const vertices:number[]=[],finish:number[]=[],indices:number[]=[]
  function point(x:number,y:number,z:number,kind:number,door=0){
    vertices.push(x,y,z)
    finish.push(kind,door)
    anchors.push(anchorX,pivot,anchorZ)
  }
  const contours=rings.map(ring=>{
    const path:T.Vector2[]=[]
    for(let i=0;i<ring.length;i+=2)path.push(new T.Vector2(ring[i],ring[i+1]))
    return path
  })
  const triangles=T.ShapeUtils.triangulateShape(contours[0],contours.slice(1))
  const floor=.04,ceiling=.94
  for(const y of [floor,ceiling]){
    const start=vertices.length/3
    for(const path of contours)for(const p of path)point(p.x,y,p.y,y===floor?0:1)
    for(const [a,b,c] of triangles)indices.push(start+a,start+b,start+c)
  }
  const slabCount=indices.length
  function box(x:number,z:number,width:number,depth:number,lo:number,hi:number,kind:number){
    const i=vertices.length/3
    for(const y of [lo,hi]){
      point(x-width/2,y,z-depth/2,kind);point(x+width/2,y,z-depth/2,kind)
      point(x+width/2,y,z+depth/2,kind);point(x-width/2,y,z+depth/2,kind)
    }
    for(let j=0;j<4;j++){
      const a=i+j,b=i+(j+1)%4
      indices.push(a,b,b+4,a,b+4,a+4)
    }
    if(hi<ceiling)indices.push(i+4,i+5,i+6,i+4,i+6,i+7)
    if(lo>floor)indices.push(i,i+1,i+2,i,i+2,i+3)
  }

  // Intersect each partition with all rings in pairs. This also divides
  // walls on opposite sides of a courtyard or an L-shaped setback.
  const cols=Math.min(8,Math.max(1,Math.round(w/2.1))),rows=Math.min(8,Math.max(1,Math.round(d/1.9)))
  const dx=w/cols,dz=d/rows
  function partition(across:boolean,line:number,step:number,length:number){
    const hits:number[]=[],a=across?0:1,t=1-a
    for(const r of rings)for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){
      if((r[i+t]>line)===(r[j+t]>line))continue
      hits.push(r[i+a]+(line-r[i+t])*(r[j+a]-r[i+a])/(r[j+t]-r[i+t]))
    }
    hits.sort((x,y)=>x-y)
    for(let k=0;k<hits.length-1;k+=2){
      const lo=hits[k]+.018,hi=hits[k+1]-.018
      for(let u=-length/2;u<hi;u+=step){
        const left=Math.max(lo,u),right=Math.min(hi,u+step)
        if(right-left<.13)continue
        const door=right-left>.72?left+(right-left)*.32:left-1
        partitions.push({across,line,left,right,door})
        const i=vertices.length/3
        for(const y of [floor,ceiling])for(const p of [left,right]){
          point(across?p:line,y,across?line:p,across?2:3,p-door)
        }
        indices.push(i,i+1,i+2,i+1,i+2,i+3)
      }
    }
  }
  for(let j=1;j<rows;j++)partition(true,j*dz-d/2,dx,w)
  for(let i=1;i<cols;i++)partition(false,i*dx-w/2,dz,d)
  const wallCount=indices.length
  function fits(x:number,z:number,rx:number,rz:number){
    if(!covers(rings,x,z))return false
    // Reject any boundary crossing the furnishing, including recessed windows
    // and very narrow courtyards that four corner samples could miss.
    for(const r of rings)for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){
      if(Math.min(r[i],r[j])>x+rx||Math.max(r[i],r[j])<x-rx||
         Math.min(r[i+1],r[j+1])>z+rz||Math.max(r[i+1],r[j+1])<z-rz)continue
      const a=r[i+1]-r[j+1],b=r[j]-r[i]
      if(Math.abs((x-r[i])*a+(z-r[i+1])*b)<=Math.abs(a)*rx+Math.abs(b)*rz)return false
    }
    return true
  }
  for(let i=1;i<cols;i++)for(let j=1;j<rows;j++){
    const x=i*dx-w/2,z=j*dz-d/2
    if(fits(x,z,.08,.08))box(x,z,.135,.135,floor,ceiling,4)
  }
  if(dx>1&&dz>.8)for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const x=(i+.61)*dx-w/2,z=(j+.48)*dz-d/2
    if(!fits(x,z,.34,.34))continue
    for(const item of furnish(x,z,b.height<4||(i+3*j+b.id)%5===0)){
      fittings.push(item)
      anchorX=item.x;anchorZ=item.z;pivot=item.model.pivot
      for(const [u,v,w,d,lo,hi,finish] of item.model.parts){
        box(anchorX+u,anchorZ+v,w,d,lo,hi,finish)
      }
    }
  }
  const scales:number[]=[]
  for(let k=0;k<ny;k++){
    const y=k*dy
    // Leave antennae above the occupied envelope clear.
    if(b.name==='Transamerica Pyramid'&&y>=50.7||b.name==='181 Fremont'&&y+dy>b.height*.951)break
    const hi=sectionScale(b,y+dy)
    // A stepped setback needs the smaller outline across the whole level.
    scales.push(b.name==='555 California Street'?hi:sectionScale(b,y),hi)
  }
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('anchor',new T.Float32BufferAttribute(anchors,3))
  g.setAttribute('finish',new T.Float32BufferAttribute(finish,2))
  g.setAttribute('taper',new T.InstancedBufferAttribute(new Float32Array(scales),2))
  g.setIndex(indices)
  g.userData={slabCount,wallCount,roomSize:new T.Vector2(dx,dz)}
  g.instanceCount=scales.length/2
  g.boundingSphere=new T.Sphere(new T.Vector3(0,ny/2,0),Math.hypot(w,d,ny)/2+.1)
  return Object.assign(g,{fittings,partitions})
}

const vertex=`
  attribute vec2 taper,finish;
  attribute vec3 anchor;
  #ifdef FRACTURE
    uniform vec3 grid,cellSize;
    flat out vec2 furnitureCell;
  #endif
  uniform vec2 roomSize,halfSize;
  varying vec3 local,world;
  varying vec2 surface,room;
  void main(){
    local=position;
    // A whole object belongs to one cell, including parts over its boundary.
    float scale=mix(taper.x,taper.y,finish.x>4.5?anchor.y:position.y);
    #ifdef FRACTURE
      furnitureCell=floor(anchor.xz*scale/cellSize.xz+grid.xz*.5+.0001);
    #endif
    local.xz*=scale;
    local.y+=float(gl_InstanceID);
    surface=finish;
    room=(position.xz+halfSize)/roomSize;
    vec4 p=modelMatrix*vec4(local,1.);
    world=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`
const fragment=`
  ${atmosphere}
  ${cameraCutaway}
  varying vec3 local,world;
  varying vec2 surface,room;
  #ifdef FRACTURE
    flat in vec2 furnitureCell;
    uniform sampler2D broken;
    uniform vec3 basePoint,grid,cellSize;
    uniform vec2 limits;
    uniform float crushLine;
    bool cut(vec3 cell){
      ivec3 g=ivec3(clamp(floor(cell),vec3(0.),grid-1.));
      return texelFetch(broken,ivec2(g.x,g.z+g.y*int(grid.z)),0).r>.0059;
    }
  #endif
  void main(){
    keepCameraClear(world);
    float kind=surface.x,y=fract(local.y),level=floor(local.y);
    #ifdef FRACTURE
      float restY=basePoint.y+local.y*cellSize.y;
      if(restY<limits.x||restY>limits.y||world.y<crushLine)discard;
      vec2 grit=vec2(tileHash(floor(local.xz*22.)),tileHash(floor(local.zx*13.)))-.5;
      vec3 q=vec3((local.xz+grit*.061)/cellSize.xz+grid.xz*.5,level).xzy;
      if(kind>4.5)q.xz=furnitureCell;
      // A slab bridges two stories. Remove both skins wherever a cut
      // passes vertically through it, keeping the floor of a horizontal tunnel.
      if(cut(q)){
        if(kind>1.5||cut(q+vec3(0.,kind<.5?-1.:1.,0.)))discard;
      }
    #endif
    float seed=tileHash(vec2(level,17.));
    vec3 accent=mix(vec3(.065,.136,.17),vec3(.24,.121,.065),step(.64,seed));
    vec2 tiles=local.xz/.3125;
    vec2 uv=abs(fract(tiles)-.5),aa=min(fwidth(tiles),vec2(.3));
    float grain=tileHash(floor(tiles)+level);
    vec2 st=fract(room);
    float edgeShade=smoothstep(.36,.5,max(abs(st.x-.5),abs(st.y-.5)));
    vec3 rgb;
    if(kind<.5){
      // Mottled carpet tiles and pools of light from the panel fixtures.
      rgb=mix(vec3(.057,.066,.082),vec3(.112,.096,.081),seed)*(.86+.24*grain);
      rgb*=1.+.23*cos(tiles.x*1.571)*cos(tiles.y*1.571);
      rgb*=1.-.37*edgeShade-.55*(1.-smoothstep(.05,.265,length(st-vec2(.61,.5))));
    }else if(kind<1.5){
      vec2 seam=smoothstep(.484-aa,.50+aa,uv);
      rgb=vec3(.254,.245,.226)*(.92+.13*grain)*(1.-.44*max(seam.x,seam.y));
      rgb*=1.-.26*edgeShade;
      vec2 panel=mod(floor(tiles),4.);
      if(panel.x==0.&&panel.y==0.&&grain>.23&&max(uv.x,uv.y)<.425)
        rgb=mix(vec3(1.4,1.16,.76),vec3(.84,1.04,1.23),seed);
    }else if(kind<3.5){
      float edge=max(abs(surface.y)-${doorHalfWidth},y-${doorHeight});
      if(edge<0.)discard;
      rgb=kind<2.5?vec3(.37,.347,.296):mix(vec3(.24,.262,.263),accent,.62);
      if(y<.30)rgb=mix(rgb,accent,.63);
      if(edge<.026||y<.095||y>.89)rgb=vec3(.036,.044,.05);
      rgb*=.62+.38*smoothstep(.04,.275,min(y,.98-y));
    }else if(kind<4.5)rgb=vec3(.134,.136,.144);
    else if(kind<5.5)rgb=vec3(.33,.19,.095);
    else if(kind<6.5)rgb=vec3(.044,.052,.062);
    else if(kind<7.5)rgb=mix(vec3(.038,.104,.142),vec3(.103,.32,.42),seed);
    else rgb=accent*1.3;
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    // After a partial collapse the last surviving ceiling can become
    // the roof. Show weathered concrete on the back of its light panels.
    if(kind>.5&&kind<1.5&&n.y>0.)rgb=vec3(.162,.148,.132)*(.65+.5*grain);
    rgb*=mix(vec3(.81,.89,1.),vec3(1.,.895,.735),seed)*(.78+.19*abs(n.y)+.17*n.x);
    gl_FragColor=vec4(airPerspective(rgb,world),1.);
    #include <colorspace_fragment>
  }`

export function interiorProgram(damaged:boolean){
  return {defines:damaged?{FRACTURE:1}:{},side:T.DoubleSide,vertexShader:vertex,fragmentShader:fragment} as const
}
export function interiorMesh(f:FrameAxes,geometry:T.InstancedBufferGeometry,uniforms:Record<string,T.IUniform>){
  const {roomSize,wallCount,slabCount}=geometry.userData
  const material=new T.ShaderMaterial({
    ...interiorProgram(!!uniforms.broken),
    uniforms:{...uniforms,roomSize:{value:roomSize},halfSize:{value:new T.Vector2(f.w/2,f.d/2)}}})
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Building interior'
  mesh.position.set(f.b.x,f.base,f.b.z)
  mesh.rotation.y=f.yaw
  mesh.scale.y=f.dy
  const radius=Math.hypot(f.w,f.d)/2
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    const p=camera.position,dist=Math.hypot(p.x-f.b.x,p.z-f.b.z)-radius
    geometry.setDrawRange(0,dist>215?slabCount:dist>42?wallCount:Infinity)
  }
  // Let opaque exterior walls reject hidden rooms before shading them.
  mesh.renderOrder=1
  return mesh
}
