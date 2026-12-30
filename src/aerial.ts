import * as T from 'three'
import NW from './assets/aerial/00.jpg?inline'
import NE from './assets/aerial/01.jpg?inline'
import SW from './assets/aerial/10.jpg?inline'
import SE from './assets/aerial/11.jpg?inline'

// The four USDA NAIP exports use the same geographic bounds as the elevation
// lattice. Keep them separate so no single texture exceeds 2880 pixels.
let shared:Record<string,T.IUniform>|undefined
export function aerialUniforms(){
  if(shared)return shared
  const loader=new T.TextureLoader()
  const empty=new T.DataTexture(new Uint8Array([0,0,0,0]),1,1)
  empty.needsUpdate=true
  const uniforms:Record<string,T.IUniform>={}
  ;[NW,NE,SW,SE].forEach((url,i)=>{
    const entry:T.IUniform={value:empty}
    uniforms['ortho'+i]=entry
    if(typeof Image==='undefined')return
    loader.load(url,t=>{
      t.colorSpace=T.SRGBColorSpace
      t.flipY=false;t.anisotropy=4
      entry.value=t
    })
  })
  return shared=uniforms
}
export const aerialShader=`
  uniform sampler2D ortho0,ortho1,ortho2,ortho3;
  vec4 aerial(vec2 xz){
    vec2 grid=clamp(xz/2160.+1.,.00001,1.99999);
    vec2 st=fract(grid),dx=dFdx(grid),dy=dFdy(grid);
    if(grid.y<1.)return grid.x<1.?textureGrad(ortho0,st,dx,dy):textureGrad(ortho1,st,dx,dy);
    return grid.x<1.?textureGrad(ortho2,st,dx,dy):textureGrad(ortho3,st,dx,dy);
  }
  vec3 orthophoto(vec2 p){return aerial(p).rgb;}
`
