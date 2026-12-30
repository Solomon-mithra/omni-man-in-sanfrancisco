import * as T from 'three'

// Exact support point along the world Y axis, including toe tips when a
// rotating or folded limb reaches the floor before the rest of the body.
export function deckClearance(root:T.Object3D,parts:T.Object3D[]){
  const surfaces:T.Mesh[]=[]
  for(const part of parts)part.traverse(o=>{
    if(o instanceof T.Mesh&&o.name!=='contour')surfaces.push(o)
  })
  return ()=>{
    root.updateWorldMatrix(true,true)
    let low=0
    for(const mesh of surfaces){
      const m=mesh.matrixWorld.elements
      const pos=mesh.geometry.attributes.position.array
      for(let i=0;i<pos.length;i+=3){
        const y=pos[i]*m[1]+pos[i+1]*m[5]+pos[i+2]*m[9]+m[13]
        low=Math.min(y-.007,low)
      }
    }
    if(low<0){
      root.position.y-=low
      root.updateWorldMatrix(false,true)
    }
  }
}
