// Geographic export with a shared coordinate system for roofs, ground and map.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFile,writeFile} from 'node:fs/promises'
const url='https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage'
const bounds=[2160*3.8/88000,2160*3.8/111000]
const lon=-122.447,lat=37.77
for(let j=0;j<2;j++)await Promise.all([0,1].map(async i=>{
  const west=lon+(i-1)*bounds[0],south=lat-j*bounds[1]
  const bbox=[west,south,west+bounds[0],south+bounds[1]].map(n=>n.toFixed(10)).join(',')
  const remote=new URL(url)
  remote.search=new URLSearchParams({bbox,bboxSR:4326,imageSR:4326,size:'2880,2880',format:'jpg',compressionQuality:87,adjustAspectRatio:false,f:'image'})
  const tmp=process.env.TMPDIR+'/skybreak-tile'+j+i+'.jpg'
  await promisify(execFile)('curl',['-fsSL','--max-time','110','--retry','2',String(remote),'-o',tmp])
  const bytes=await readFile(tmp)
  if(bytes[0]!==255||bytes[1]!==216)throw Error('Unexpected response: '+bytes.subarray(0,190))
  await writeFile(new URL('../src/assets/aerial/'+j+i+'.jpg',import.meta.url),bytes)
  console.log(j,i,bytes.length)
}))
