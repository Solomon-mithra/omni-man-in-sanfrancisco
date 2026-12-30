import data from './sfBuildings.json'

export type BuildingInfo={
  id:number
  /** Center of the minimum-area oriented rectangle, in game units. */
  x:number
  z:number
  /** Area-weighted centroid of the full footprint. */
  cx:number
  cz:number
  width:number
  depth:number
  /** Radians about the +Y axis in Three.js. The long side is local X. */
  yaw:number
  /** Height above local ground, in game units. */
  height:number
  name?:string
  stories?:number
  facade?:string
}
export type Building=BuildingInfo & {
  /** Absolute x,z pairs. Exterior first, then any courtyards. No repeated end vertex. */
  rings:number[][]
}

async function decompress(s:string){
  const encoded=atob(s)
  const bytes=new Uint8Array(encoded.length)
  for(let i=0;i<bytes.length;i++)bytes[i]=encoded.charCodeAt(i)
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const bytesByColumn=new Uint8Array(await new Response(stream).arrayBuffer())
  const records=new Uint8Array(bytesByColumn.length)
  const count=data.count
  for(let column=0;column<header;column++){
    const offset=column*count
    for(let i=0;i<count;i++)records[i*header+column]=bytesByColumn[offset+i]
  }
  const words=(records.length-vertices)/2
  for(let i=0;i<words;i++){
    records[vertices+i*2]=bytesByColumn[vertices+i]
    records[vertices+i*2+1]=bytesByColumn[vertices+words+i]
  }
  // The offset column stores differences to improve compression.
  const view=new DataView(records.buffer)
  let offset=0
  for(let i=20;i<vertices;i+=header){
    offset+=view.getUint32(i,true)
    view.setUint32(i,offset,true)
  }
  return records.buffer
}

// Keep the decoded binary in memory. A citywide pass reads fixed records without
// allocating coordinate arrays for buildings outside the detailed render range.
export const buildingCount:number=data.count
const header=24,vertices=header*buildingCount
const view=new DataView(await decompress(data.packed))
const towers:Record<number,Pick<BuildingInfo,'name'|'stories'|'facade'>>=data.towers
const cells=new Map<number,[number,number]>()
const cellSize:number=data.cell
for(const [key,start,end] of data.bins)cells.set(key,[start,end])

export function buildingInfo(i:number):BuildingInfo{
  if(i<0||i>=buildingCount||!Number.isInteger(i))throw new RangeError('Unknown building')
  const p=i*header
  const x=view.getFloat32(p,true),z=view.getFloat32(p+4,true)
  const meta=towers[i]
  return {id:i,x,z,cx:x+view.getInt16(p+8,true)/256,cz:z+view.getInt16(p+10,true)/256,
    width:view.getUint16(p+12,true)/128,depth:view.getUint16(p+14,true)/128,
    yaw:view.getInt16(p+16,true)/10000,height:view.getUint16(p+18,true)/380,
    name:meta?.name,stories:meta?.stories,facade:meta?.facade}
}

export function building(i:number):Building{
  const info=buildingInfo(i)
  let p=vertices+view.getUint32(i*header+20,true)
  const rings:number[][]=[]
  const count=view.getUint16(p,true);p+=2
  for(let r=0;r<count;r++){
    const n=view.getUint16(p,true);p+=2
    const ring=new Array<number>(2*n)
    for(let k=0;k<2*n;k+=2){
      ring[k]=info.x+view.getInt16(p,true)/64
      ring[k+1]=info.z+view.getInt16(p+2,true)/64
      p+=4
    }
    rings.push(ring)
  }
  return {...info,rings}
}

/** Indices of all oriented centers within the supplied horizontal radius. */
export function nearbyBuildings(x:number,z:number,radius:number):number[]{
  if(!Number.isFinite(x+z+radius)||radius<0)return []
  const hits:number[]=[]
  const xmin=Math.max(-127,Math.floor((x-radius)/cellSize))
  const xmax=Math.min(127,Math.floor((x+radius)/cellSize))
  const zmin=Math.max(-127,Math.floor((z-radius)/cellSize))
  const zmax=Math.min(127,Math.floor((z+radius)/cellSize))
  for(let v=zmin;v<=zmax;v++)for(let u=xmin;u<=xmax;u++){
    const range=cells.get(u+256*v)
    if(!range)continue
    for(let i=range[0];i<range[1];i++){
      const dx=view.getFloat32(i*header,true)-x,dz=view.getFloat32(i*header+4,true)-z
      if(dx*dx+dz*dz<=radius*radius)hits.push(i)
    }
  }
  return hits
}
