import {createServer} from 'vite'
import assert from 'node:assert/strict'

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  appType:'custom',optimizeDeps:{noDiscovery:true}})
try{
  const {buildingInfo,buildingCount,building}=await server.ssrLoadModule('/src/sfBuildings.ts')
  const {ground}=await server.ssrLoadModule('/src/sfMap.ts')
  const {piers,replacedByPiers}=await server.ssrLoadModule('/src/sfPiers.ts')
  const blocks=[],labels=new Set()
  let boxes=0,count=0,overwater=0,replacements=0,channels=0
  piers((parts,name)=>{
    labels.add(name)
    count++;boxes+=parts.length
    assert.ok(parts.length)
    assert.ok(parts.some(p=>p[1]-p[4]*.5<=.001),name+' needs at least one submerged pile or hull')
    for(const p of parts){
      assert.ok(p.every(Number.isFinite)&&Math.min(p[3],p[4],p[5])>0,name+' has a degenerate part')
      if(p[1]-p[4]*.5<=1.4&&p[1]+p[4]*.5>=0)blocks.push(p)
    }
  })
  assert.ok(boxes<4501)
  for(const label of ['Pier 39','Pier 27 Cruise Terminal','Pier 15 · Exploratorium','Ferry Building wharf','Pier 38'])
    assert.ok(labels.has(label),label)
  function supported(x,z){
    return blocks.some(([u,,v,w,,d,,,yaw=0])=>{
      const dx=x-u,dz=z-v,c=Math.cos(yaw),s=Math.sin(yaw)
      return Math.abs(dx*c-dz*s)<=w/2+.08&&Math.abs(dx*s+dz*c)<=d/2+.08
    })
  }
  for(let i=0;i<buildingCount;i++){
    const {x,z,width,height}=buildingInfo(i)
    const replaced=replacedByPiers(x,z,width,height)
    if(replaced)replacements++
    if(ground(x,z)>0)continue
    overwater++
    assert.ok(replaced,'Unreplaced offshore building '+i)
    if(supported(x,z))continue
    // Composite survey envelopes can straddle an open channel. Check both
    // halves of the actual footprint separately, rather than filling the gap.
    const ring=building(i).rings[0]
    const sides=new Set()
    for(let k=0;k<ring.length;k+=2)
      if(supported(ring[k],ring[k+1]))sides.add(ring[k+1]>z)
    assert.equal(sides.size,2,'Missing supporting deck for '+i)
    channels++
  }
  console.log({boxes,assemblies:count,replacements,overwater,channels})
}finally{await server.close()}
