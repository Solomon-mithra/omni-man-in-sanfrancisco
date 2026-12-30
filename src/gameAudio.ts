import wind from './assets/sound/wind.mp3?inline'
import rush from './assets/sound/rush.mp3?inline'
import glass from './assets/sound/glass.mp3?inline'
import wall from './assets/sound/wall.mp3?inline'
import collapse from './assets/sound/collapse.mp3?inline'

const clips={wind,rush,glass,wall,collapse}
type Clip=keyof typeof clips
// One contact can fracture dozens of panels and several floors in one frame.
// Limit each kind independently so an interior hit never masks the exit wall.
const intervals={launch:.55,facade:.65,interior:.29,collapse:2.4,landing:.8,bridge:.65,vehicle:.27,wave:.65}
type Cue=keyof typeof intervals
export interface FlightSound {
  flight(speed:number,inside:boolean):void
  hit(cue:Cue,power?:number):void
  reset():void
}

export function gameAudio(){
  let ctx:AudioContext|undefined,output:DynamicsCompressorNode
  let air:AudioBufferSourceNode,level:GainNode
  const buffers=new Map<Clip,Promise<AudioBuffer|undefined>>()
  const playing=new Set<AudioBufferSourceNode>()
  const next=new Map<Cue,number>()
  let paused=false,epoch=0,flying=false,boost=false,variation=0,windLevel=0

  // Browsers require an input gesture to start audio, including in the offline file.
  function unlock(){
    if(!ctx){
      if(typeof AudioContext==='undefined')return
      try{ctx=new AudioContext({latencyHint:'interactive'})}catch{return}
      const audio=ctx
      output=audio.createDynamicsCompressor()
      output.threshold.value=-10
      output.knee.value=8
      output.ratio.value=8
      output.attack.value=.003
      output.release.value=.17
      output.connect(audio.destination)
      level=audio.createGain()
      level.gain.value=0
      level.connect(output)
      air=audio.createBufferSource()
      air.loop=true
      air.connect(level)
      for(const name of Object.keys(clips) as Clip[]){
        buffers.set(name,fetch(clips[name]).then(r=>r.arrayBuffer())
          .then(data=>audio.decodeAudioData(data)).catch(()=>undefined))
      }
      void buffers.get('wind')!.then(buffer=>{
        if(buffer){air.buffer=buffer;air.start()}
      })
    }
    if(!paused&&ctx.state!=='running')void ctx.resume().catch(()=>{})
  }

  function setPaused(value:boolean){
    if(paused===value)return
    paused=value
    if(ctx)void (paused?ctx.suspend():ctx.resume()).catch(()=>{})
  }

  async function play(name:Clip,rate:number,gain:number){
    const audio=ctx,session=epoch
    const buffer=await buffers.get(name)
    if(!audio||!buffer||session!==epoch||paused)return
    const voice=audio.createBufferSource(),volume=audio.createGain()
    voice.buffer=buffer
    voice.playbackRate.value=rate
    volume.gain.value=gain
    voice.connect(volume).connect(output)
    playing.add(voice)
    voice.onended=()=>{playing.delete(voice);voice.disconnect();volume.disconnect()}
    voice.start()
  }

  function hit(cue:Cue,power=17){
    if(!ctx||paused)return
    // A wide opening can keep shedding glass while the player crosses the room.
    if(cue==='facade'&&ctx.currentTime<(next.get(cue)??0))cue='interior'
    if(ctx.currentTime<(next.get(cue)??0))return
    next.set(cue,ctx.currentTime+intervals[cue])
    const strength=Math.min(1,.25+power/22)
    switch(cue){
      case 'launch': void play('rush',boost ? .85 : .63,boost ? .74 : .56);break
      case 'facade':
        next.set('interior',ctx.currentTime+.22)
        void play('glass',variation++%2 ? .94 : 1.1,1.4*strength)
        void play('wall',variation%2 ? 1 : .83,1.08*strength)
        break
      case 'interior': void play('wall',variation++%2 ? 1.31 : .96,.48*strength);break
      case 'collapse': void play('collapse',.81,.87);break
      case 'landing': void play('wall',.75,.94);break
      case 'bridge': void play('wall',.81,1.1);void play('collapse',1.53,.46);break
      case 'vehicle': void play('glass',1.19,1.24);void play('wall',1.2,.8);break
      case 'wave': void play('rush',.53,.7);void play('wall',.73,.9);break
    }
  }

  function flight(speed:number,inside:boolean){
    if(!ctx||paused)return
    const fast=speed>(boost?26:38)
    const moving=speed>(flying?2:5)
    const launch=!inside&&((moving&&!flying)||(fast&&!boost))
    flying=moving;boost=fast
    if(launch)hit('launch')
    const pace=Math.min(1,speed/85)
    const amplitude=speed<.6?0:Math.min(1,speed/13)*(.54+pace*.68)*(inside ? .32 : 1)
    if(amplitude===windLevel)return
    windLevel=amplitude
    level.gain.setTargetAtTime(amplitude,ctx.currentTime,.08)
    air.playbackRate.setTargetAtTime(.86+pace*.64,ctx.currentTime,.1)
  }

  function reset(){
    epoch++;flying=boost=false;variation=windLevel=0
    next.clear()
    for(const voice of playing)voice.stop()
    playing.clear()
    if(ctx){
      level.gain.cancelScheduledValues(ctx.currentTime)
      level.gain.setValueAtTime(0,ctx.currentTime)
    }
  }
  return {unlock,setPaused,flight,hit,reset}
}
