import * as T from 'three'

// Project the skyline onto the ground along the light direction. The light-space
// depth changes only when a façade breaks, so the city needs no shadow render pass.
export function cityLight(){
  const size=1024, px=size/448
  const data=new Uint8Array(size*size)
  const depth=new T.DataTexture(data,size,size,T.RedFormat)
  const pilot=new T.Vector3()
  const origin=new T.Vector2()
  const uniforms={origin:{value:origin},skyline:{value:depth},pilot:{value:pilot}}
  function box(cx:number,cz:number,halfX:number,halfZ:number,bottom:number,top:number){
    cx-=origin.x;cz-=origin.y
    const x0=cx-halfX,x1=cx+halfX,z0=cz-halfZ,z1=cz+halfZ
    const left=Math.max(0,Math.floor((x0+.5*bottom+224)*px))
    const right=Math.min(size,Math.ceil((x1+.5*top+224)*px))
    const back=Math.max(0,Math.floor((z0-.375*top+224)*px))
    const front=Math.min(size,Math.ceil((z1-.375*bottom+224)*px))
    for(let j=back;j<front;j++){
      const z=(j+.5)/px-224
      const lo=Math.max(bottom,(z0-z)/.375),hi=Math.min(top,(z1-z)/.375)
      const start=Math.max(left,Math.ceil((x0+.5*lo+224)*px-.5))
      const end=Math.min(right,Math.floor((x1+.5*hi+224)*px+.5))
      for(let i=start;i<end;i++){
        const x=(i+.5)/px-224
        const d=Math.round(Math.min(hi,2*(x-x0))*1.5)
        const k=j*size+i
        if(d>data[k])data[k]=d
      }
    }
  }
  return {uniforms,origin,pilot,box,clear(){data.fill(0)},upload(){depth.needsUpdate=true}}
}
export type CityLight=ReturnType<typeof cityLight>
