import {audioBytes} from './sound-data.js'

// Decode one record at a time. A paused car keeps its place in the song
// without a running source. Reuse the game's audio context and master bus.
export function createRadio(tracks,getBus,changed){
  let bus,level,source,buffer,loading
  let analyser,bins,sampled=-1
  const bands=new Float32Array(20)
  // Only the Cabrillo driver's view needs a spectrum. Tap the recording
  // before its gain so a change in speaker volume won't change the dial.
  function spectrum(reduced){
    if(!source)return null
    if(reduced){
      bands.fill(0)
      sampled=-1
      return bands
    }
    if(!analyser){
      analyser=bus.context.createAnalyser()
      analyser.fftSize=1024
      analyser.minDecibels=-77
      analyser.maxDecibels=-19
      bins=new Uint8Array(analyser.frequencyBinCount)
      source.connect(analyser)
    }
    const now=bus.context.currentTime
    if(now-sampled>=.05){
      sampled=now
      analyser.getByteFrequencyData(bins)
      // Group adjacent bins into progressively wider bands up to ~16 kHz.
      let first=1
      for(let i=0;i<bands.length;i++){
        const end=Math.max(first+1,Math.round(16000*analyser.fftSize/bus.context.sampleRate*1.32**(i+1-bands.length)))
        let peak=0
        for(let j=first;j<end&&j<bins.length;j++)peak=Math.max(peak,bins[j])
        bands[i]=peak/255
        first=end
      }
    }
    return bands
  }
  let enabled=false,audible=false,track=0,offset=0,started=0,volume=0
  let releaseEnd=0
  function display(text){
    changed(text??(enabled?tracks[track].name:'Radio off'),enabled)
  }
  function stop(){
    if(!source)return
    const now=bus.context.currentTime
    offset=(offset+Math.max(0,now-started))%buffer.duration
    if(now>started){
      level.gain.setTargetAtTime(0,now,.008)
      releaseEnd=now+.045
      source.stop(releaseEnd)
    }else source.stop(now)
    source=null
  }
  function select(i){
    stop()
    loading?.abort()
    track=i%tracks.length
    offset=0
    buffer=null
    display()
    play()
  }
  function failed(){
    enabled=false
    display('Radio unavailable')
  }
  async function load(){
    const index=track
    loading=new AbortController()
    const {signal}=loading
    try{
      const data=tracks[index].src
      const request=audioBytes(data,signal)
      const bytes=request instanceof ArrayBuffer?request:await request
      if(signal.aborted)return
      const decoded=await bus.context.decodeAudioData(bytes)
      if(!signal.aborted)buffer=decoded
    }catch{
      if(!signal.aborted)failed()
    }finally{
      loading=null
      play()
    }
  }
  function play(){
    if(!enabled||!audible||source||loading)return
    if(!buffer)return void load()
    const ctx=bus.context
    // Decode can finish during an interruption, before the next mix.
    if(ctx.state!=='running'){
      audible=false
      return
    }
    level=ctx.createGain()
    level.gain.value=0
    level.connect(bus)
    source=ctx.createBufferSource()
    analyser=null
    sampled=-1
    source.buffer=buffer
    source.connect(level)
    // A rapid return can beat the previous source's scheduled stop.
    started=Math.max(ctx.currentTime,releaseEnd)
    level.gain.setTargetAtTime(volume,started,.018)
    const playing=source,output=level
    source.onended=()=>{
      playing.disconnect()
      output.disconnect()
      if(playing!==source)return
      source=null
      select(track+1)
    }
    source.start(started,offset)
  }
  function tune(next=false){
    const destination=getBus()
    if(!destination){
      stop()
      return failed()
    }
    bus=destination
    if(next&&enabled)return select(track+1)
    enabled=!enabled
    if(enabled)play()
    else{
      stop()
      loading?.abort()
      buffer=null
    }
    display()
  }
  function update(active,gain){
    if(volume!==gain){
      volume=gain
      if(source)level.gain.setTargetAtTime(volume,bus.context.currentTime,.04)
    }
    if(active===audible)return
    audible=active
    if(active)play()
    else stop()
  }
  display()
  return {tune,update,spectrum}
}
