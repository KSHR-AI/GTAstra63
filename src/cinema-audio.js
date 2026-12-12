import {palomaDoor,palomaRoom} from './paloma-layout.js'
import {reelSeconds} from './screening.js'
import {audioBytes} from './sound-data.js'

// Open the recording only on approach. Let the audio clock drive a continuous
// loop. Seek on a restart, focus change or large drift, never on a film cut.
export function createCinemaAudio(context,output,{gain,lowpass,target}){
  let buffer,loading=false,retry=0,source,level,filter,epoch
  async function load(){
    loading=true
    try{
      const data=document.querySelector('#palomaScore').content.firstElementChild.getAttribute('src')
      buffer=await context.decodeAudioData(await audioBytes(data))
    }catch{
      retry=context.currentTime+12
    }finally{
      loading=false
    }
  }
  function stop(){
    if(!source)return
    const now=context.currentTime
    target(level.gain,0,.008)
    const nodes=[source,filter,level]
    source.onended=()=>nodes.forEach(node=>node.disconnect())
    source.stop(now+.045)
    source=null
  }
  return (p,cinema)=>{
    const room=cinema?.active?1:p?palomaRoom(p.x,p.z):0
    const door=p&&room<1?palomaDoor(p.x,p.z)*(1-room):0
    if(!cinema||!p||(!room&&!door)){
      stop()
      return room
    }
    const now=context.currentTime
    if(!buffer){
      if(!loading&&now>=retry)load()
      return room
    }
    const elapsed=cinema.seconds
    const drift=(now-epoch-elapsed)%reelSeconds
    if(source&&Math.min(Math.abs(drift),reelSeconds-Math.abs(drift))>.24)stop()
    if(!source){
      level=gain(output)
      filter=lowpass(level,600+room*16000)
      source=context.createBufferSource()
      source.buffer=buffer
      source.loop=true
      source.loopEnd=reelSeconds
      source.connect(filter)
      epoch=now-elapsed
      source.start(now,elapsed)
    }
    target(filter.frequency,600+room*16000,.105)
    target(level.gain,cinema.active?.9:.11*door+.56*room,.09)
    return room
  }
}
