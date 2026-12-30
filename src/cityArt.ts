import {sky,atmosphere,weatherTexture} from './sfSky'
import {facade} from './facade'
import * as T from 'three'
import type {CityLight} from './cityLight'

export function randomSequence(n:number){
  let seed=n
  return ()=>{seed=seed*16807%2147483647;return seed/2147483647}
}
export const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export type Part=[x:number,y:number,z:number,w:number,h:number,d:number,color:number,style?:number]
export const dayLight=v(-.38,.86,.3).normalize()

// Only the active prefix is rewritten. Uploading the entire capacity for an
// empty debris pool costs more bandwidth than rendering the traffic itself.
export function uploadPrefix(a:T.BufferAttribute,n:number){
  a.clearUpdateRanges()
  if(!n)return
  if(n<a.count)a.addUpdateRange(0,n*a.itemSize)
  a.needsUpdate=true
}
export class Batch{
  mesh:T.InstancedMesh<T.BufferGeometry,T.ShaderMaterial>
  data:T.InstancedBufferAttribute
  count=0
  private pivot=new T.Object3D()
  private color=new T.Color()
  constructor(parent:T.Group,light:CityLight,capacity:number,windows=false,cube:T.BufferGeometry=new T.BoxGeometry(),shared?:T.ShaderMaterial){
    this.data=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4)
    cube.setAttribute('params',this.data)
    const shader=shared??new T.ShaderMaterial({
      uniforms:{...light.uniforms,weatherField:{value:weatherTexture()}},defines:{WINDOWS:Number(windows)},
      vertexShader:`
        attribute vec4 params;
        varying vec3 n,world,base,local; varying vec2 side;
        varying vec4 info;
        void main(){
          base=instanceColor;
          n=normalize(mat3(instanceMatrix)*normal);
          info=params;
          local=position;side=abs(normal.x)>.5?vec2(position.z,params.z):vec2(position.x,params.x);
          vec4 p=instanceMatrix*vec4(position,1.);
          world=p.xyz;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        varying vec3 n,world,base,local; varying vec2 side;
        varying vec4 info;
        ${atmosphere}
        ${facade}
        void main(){
          keepCameraClear(world);
          vec3 N=normalize(n);
          float shade=shadowAt(world);
          vec3 ink=base*surfaceLight(N,shade);
          vec3 eye=normalize(cameraPosition-world);
          float gloss=pow(max(.0,dot(reflect(-eye,N),baySun)),35.);
          #if WINDOWS==1
            if(info.w==9.&&abs(N.y)<.25){
              vec2 q=vec2(side.x*side.y,local.y*info.y);
              float radius=length(q);
              float angle=atan(q.x,q.y);
              vec3 face=mix(vec3(.77,.72,.568),vec3(.071,.083,.091),smoothstep(.987,1.022,radius));
              if(radius<.965&&radius>.785&&cos(angle*12.)>.87)face*=.079;
              if((abs(q.x-.354*q.y)<.045&&q.y>-.09&&radius<.83)||
                (abs(q.y+.146*q.x)<.046&&q.x<.05&&radius<.55)||radius<.086)face*=.063;
              ink=mix(face,base,smoothstep(1.126,1.167,radius))*surfaceLight(N,shade);
            }else if(info.w>.5&&abs(N.y)<.25){
              float bottom=world.y-(local.y+.5)*info.y;
              ink=exterior(world,N,bottom,info.y,max(1.,floor(info.y+.44)),info.w,
                floor(base.r*215.),base);
            }else if(info.w< -1.5){
              float n=texture2D(weatherField,world.xz*.22).a;
              ink*=.71+.39*n;
            }else{
              vec3 edges=(.5-abs(local)+.5*step(.4999,abs(local)))*info.xyz;
              float nearest=min(edges.x,min(edges.y,edges.z));
              ink*=.63+.37*smoothstep(.0,.025,nearest);
              ink+=vec3(.149,.118,.093)*gloss*(1.-shade);
              float grain=texture2D(weatherField,world.xz*.16+world.y*.08).a;
              ink*=.925+.15*grain;
            }
          #else
            ink+=gloss*vec3(.214,.235,.259);
            if(info.w==6.){
              float spoke=cos(atan(local.y,local.z)*7.);
              ink*=.65+.52*smoothstep(-.4,.25,spoke);
            }
            if(info.w==5.){
              vec3 refl=reflect(-eye,N);
              ink=mix(ink,skyRadiance(refl),.15+.4*pow(1.-abs(dot(N,eye)),3.));
            }
          #endif
          if(info.w== -4.){
            vec2 uv=vec2(world.x-world.z*.73,world.y+world.z*.61);
            float chip=tileHash(floor(uv*37.))*.29+tileHash(floor(uv*14.))*.24;
            ink*=.74+chip;
          }
          if(info.w<-.5&&info.w> -1.5)ink=base*1.69;
          ink=airPerspective(ink,world);
          gl_FragColor=vec4(ink,1.);
          #include <colorspace_fragment>
        }`
    })
    const mesh=this.mesh=new T.InstancedMesh(cube,shader,capacity)
    mesh.count=0;mesh.frustumCulled=false;mesh.setColorAt(0,this.color)
    parent.add(mesh)
  }
  put(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,style=0,ry=0,rx=0,rz=0){
    const i=this.count++
    const o=this.pivot
    o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(rx,ry,rz,'YXZ');o.updateMatrix()
    this.mesh.setMatrixAt(i,o.matrix)
    this.mesh.setColorAt(i,this.color.setHex(tint))
    this.data.setXYZW(i,w,h,d,style)
    return i
  }
  remove(i:number){
    this.mesh.instanceMatrix.array[i*16+13]=-6200
    this.mesh.instanceMatrix.needsUpdate=true
  }
  finish(){
    if(this.count>this.mesh.instanceMatrix.count)throw Error('City geometry exceeded its allocated capacity')
    this.mesh.count=this.count
    this.mesh.instanceMatrix.needsUpdate=true;this.mesh.instanceColor!.needsUpdate=true;this.data.needsUpdate=true
  }
}
export const landscape=sky
