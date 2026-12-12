function portableSong(data){
  const encoded=data.slice(data.indexOf(',')+1)
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded).buffer
  const binary=atob(encoded)
  const bytes=new Uint8Array(binary.length)
  for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
  return bytes.buffer
}

async function fetchSong(url,signal){
  const response=await fetch(url,{signal})
  if(!response.ok)throw Error('Radio track unavailable')
  return response.arrayBuffer()
}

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
  function display(text){
    changed(text??(enabled?tracks[track].name:'Radio off'),enabled)
  }
  function stop(){
    if(!source)return
    const now=bus.context.currentTime
    offset=(offset+Math.max(0,now-started))%buffer.duration
    level.gain.setTargetAtTime(0,now,.008)
    source.stop(now+.045)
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
      const bytes=data.startsWith('data:')?portableSong(data):await fetchSong(data,signal)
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
    level=ctx.createGain()
    level.gain.value=0
    level.connect(bus)
    source=ctx.createBufferSource()
    analyser=null
    sampled=-1
    source.buffer=buffer
    source.connect(level)
    started=ctx.currentTime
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
