import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mix, sound, engine } from '../src/audio.js'
import { createRadio } from '../src/car-radio.js'
import { exposure, bayExposure, streetExposure } from '../src/acoustics.js'
import { createCableLine, stepCableLine } from '../src/cable-line.js'
import { seaLionCycle, seaLionCalls, seaLionSplashes } from '../src/sea-lion-cues.js'
import { gullPosition } from '../src/gulls.js'
import { districtWeather } from '../src/weather.js'

// Observe the graph and scheduled values without a browser or audio device.
function param(){
  const set=function(value){
    assert.ok(Number.isFinite(value))
    this.value=value
  }
  return {setValueAtTime:set, setTargetAtTime:set, linearRampToValueAtTime:set}
}
const node=props=>({connect(to){to.input=this;this.output=to},...props})
class Audio {
  state='suspended'
  sampleRate=48000
  currentTime=0
  destination={}
  panners=[]
  samples=[]
  oscillators=[]
  filters=[]
  sources=[]
  async suspend(){this.state='suspended'}
  async resume(){this.state='running'}
  createGain(){return node({gain:param()})}
  createDynamicsCompressor(){return node({threshold:param()})}
  createPeriodicWave(){return {}}
  createStereoPanner(){
    const pan=param()
    this.panners.push(pan)
    return node({pan})
  }
  createBiquadFilter(){
    const frequency=param()
    this.filters.push(frequency)
    return node({frequency,gain:param()})
  }
  createOscillator(){
    const voice=node({frequency:param(),setPeriodicWave(){},start(t){this.when=t},stop(t){this.end=t}})
    this.oscillators.push(voice)
    return voice
  }
  createBufferSource(){
    const source=node({playbackRate:param(),stop(){this.stopped=true},start:when=>{
      source.when=when
      if(!source.loop)this.samples.push(source.buffer)
    }})
    this.sources.push(source)
    return source
  }
  createBuffer(channels,length,rate){
    const data=Array.from({length:channels},()=>new Float32Array(length))
    return {duration:length/rate,numberOfChannels:channels,getChannelData:i=>data[i]}
  }
}

function device(t){
  const mock={}
  globalThis.document={hidden:false,addEventListener(name,fn){
    if(name==='visibilitychange')mock.visibility=fn
  }}
  globalThis.AudioContext=class extends Audio {constructor(){super(); mock.audio=this}}
  t.after(()=>{delete globalThis.AudioContext; delete globalThis.document})
  return mock
}

test('clip audio takes a temporary tap after volume and never disconnects the speakers',async t=>{
  const mock=device(t)
  const {clipAudio}=await import('../src/audio.js?clip')
  assert.equal(clipAudio(),undefined)
  const {audio}=mock,master=audio.destination.input
  let taps=0,stopped=0
  const track={stop(){stopped++}}
  const dest={stream:{getAudioTracks(){return [track]}}}
  audio.createMediaStreamDestination=()=>dest
  master.connect=node=>{assert.equal(node,dest);taps++}
  master.disconnect=node=>{assert.equal(node,dest);taps--}
  const clip=clipAudio()
  assert.equal(clip.track,track)
  assert.equal(taps,1)
  clip.close()
  clip.close()
  assert.equal(taps,0)
  assert.equal(stopped,1)
  assert.equal(audio.destination.input,master)
  master.connect=()=>{throw Error('unavailable')}
  assert.equal(clipAudio(),undefined)
  assert.equal(stopped,2)
})

test('local audio follows the listener, wheel contacts and tab lifecycle',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const mock=device(t)
  const p={x:0,z:74,y:51}, ride={p,a:0}
  const cars=Array.from({length:20},(_,i)=>({auto:8,p:{x:4+i,z:74}}))
  const state={p,cars,ride:null,yaw:0,speed:0,time:0,focus:true,volume:.65}
  const tick=time=>{
    state.time=time
    audio.currentTime=time
    mix(state)
  }
  mix(state)
  engine(-1)
  sound('step')
  assert.equal(mock.audio,undefined)
  sound('unlock')
  const {audio,visibility}=mock
  tick(0)
  const master=audio.destination.input.gain
  assert.equal(master.value,.65)
  assert.equal(audio.oscillators.length,5)
  const traffic=audio.panners.filter(pan=>pan.value>.8)
  assert.equal(traffic.length,4)
  state.yaw=Math.PI
  tick(.1)
  assert.ok(traffic.every(pan=>pan.value<-.8))

  const surfaces=new Set()
  for(const [x,z] of [[0,0],[10,10],[-30,-30],[22,-30],[0,-340]]){
    p.x=x
    p.z=z
    tick(state.time+.2)
    sound('step')
    surfaces.add(audio.samples.at(-1))
  }
  assert.equal(surfaces.size,5)
  p.x=3
  p.z=74
  state.ride=ride
  state.speed=12
  tick(2)
  const hits=audio.samples.length
  p.z=72
  tick(2.16)
  assert.equal(audio.samples.length,hits+1)
  p.z=70
  tick(2.32)
  assert.equal(audio.samples.length,hits+2)
  assert.equal(audio.samples.at(-1),audio.samples.at(-2))
  assert.ok(audio.filters.some(hz=>hz.value===920))
  state.ride=null
  tick(5)
  assert.ok(!audio.filters.some(hz=>hz.value===920))
  p.z=-340
  tick(10)
  assert.equal(audio.oscillators.filter(voice=>!voice.end).length,5)

  document.hidden=true
  visibility()
  assert.equal(master.value,0)
  assert.equal(audio.state,'running')
  t.mock.timers.tick(50)
  assert.equal(audio.state,'suspended')
  document.hidden=false
  visibility()
  tick(11)
  assert.equal(master.value,.65)
  state.focus=false
  tick(12)
  assert.equal(master.value,0)
  state.focus=true
  state.volume=0
  tick(13)
  const muted=audio.samples.length
  sound('step')
  assert.equal(audio.samples.length,muted)
})

test('radio waits for a running mix and resumes at the held offset without another frame',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const mock=device(t)
  const mixer=await import('../src/audio.js?radio')
  const p={x:0,y:51,z:74}
  const state={p,ride:{p,a:0},cars:[],speed:0,time:0,yaw:0,focus:true,volume:.65}
  const radio=createRadio([{name:'Test',src:'data:audio/mpeg;base64,AA=='}],mixer.radioBus,()=>{})
  const refresh=()=>radio.update(mixer.mix(state),.5)
  mixer.onAudioChange(refresh)
  refresh()
  assert.equal(mock.audio,undefined)
  radio.tune()
  const {audio,visibility}=mock
  const master=audio.destination.input
  master.input.context=audio
  audio.decodeAudioData=async()=>({duration:60})
  const starts=[]
  const create=audio.createBufferSource.bind(audio)
  audio.createBufferSource=()=>{
    const s=create()
    s.start=(when,offset)=>starts.push([when,offset,master.gain.value])
    return s
  }
  refresh()
  await Promise.resolve()
  assert.deepEqual(starts,[[0,0,.65]])
  audio.currentTime=7
  state.focus=false
  refresh()
  document.hidden=true
  visibility()
  t.mock.timers.tick(50)
  assert.equal(audio.state,'suspended')
  // Focus and a render arrive before the browser finishes resuming.
  let requests=0
  audio.resume=async()=>{requests++}
  document.hidden=false
  state.focus=true
  visibility()
  refresh()
  assert.equal(requests,1)
  assert.equal(mixer.audioSuspended(),true)
  assert.equal(master.gain.value,0)
  assert.equal(starts.length,1)
  audio.currentTime=8.5
  audio.state='running'
  audio.onstatechange()
  assert.equal(mixer.audioSuspended(),false)
  assert.deepEqual(starts[1],[8.5,7,.65])
  refresh()
  assert.equal(starts.length,2)

  audio.currentTime=10
  audio.state='interrupted'
  audio.onstatechange()
  assert.equal(requests,2)
  assert.equal(master.gain.value,0)
  state.volume=0
  audio.state='running'
  audio.onstatechange()
  assert.equal(starts.length,2)
  state.volume=.4
  audio.currentTime=12
  refresh()
  assert.deepEqual(starts[2],[12,8.5,.4])

  document.hidden=true
  refresh()
  visibility()
  document.hidden=false
  visibility()
  t.mock.timers.tick(100)
  assert.equal(audio.state,'running')
  assert.deepEqual(starts[3],[12,8.5,.4])
})

test('building edges soften sound, while garden walls and pier barriers stay open',()=>{
  const bay=x=>bayExposure({x,z:-240})
  assert.equal(bay(30),0)
  assert.ok(bay(30)<bay(15)&&bay(15)<bay(0))
  assert.equal(bayExposure({x:0,z:-350}),1)
  assert.ok(streetExposure({x:0,z:60})>streetExposure({x:0,z:30}))
  assert.equal(exposure({x:5,z:32},34,3),0)
  assert.equal(exposure({x:5,z:32},5,-9),1)
  assert.equal(exposure({x:17,z:-10},17,-50),1)
  assert.equal(exposure({x:0,z:-350},-27,-352),1)
})

test('street, garden and boat playback follow the simulation clock and actual vessel data',async t=>{
  const mock=device(t)
  const mixer=await import('../src/audio.js?local')
  mixer.sound('unlock')
  const {audio}=mock
  const p={x:5,z:32,y:0}, car={auto:8,p:{x:34,z:3}}
  const state={p,cars:[car],ride:null,yaw:0,speed:0,focus:true}
  const tick=time=>{
    audio.currentTime=time
    mixer.mix({...state,time})
  }
  tick(0)
  const muffled=audio.filters.findLast(f=>f.value===280)
  assert.ok(muffled)
  car.p={x:5,z:-9}
  tick(.15)
  assert.ok(muffled.value>1000)
  p.x=30
  p.z=-240
  tick(.3)
  const bay=audio.filters.find(f=>f.value===275)
  assert.ok(bay)
  p.x=0
  tick(.45)
  assert.ok(bay.value>10000)

  p.x=-30
  p.z=-30
  for(let i=6;i<=29;i++)tick(i/10)
  const garden=new Set(audio.samples)
  assert.equal(garden.size,2)
  const count=audio.samples.length
  // Use a berth farther down the promenade to isolate the boat from wildlife.
  p.x=-200
  p.z=-297
  const cutter={x:-227,z:-299,size:1,type:'cutter',speed:0,phase:0}
  state.boats=[cutter]
  for(let i=30;i<=47;i++)tick(i/10)
  assert.equal(audio.samples.length,count+1)
  assert.ok(!garden.has(audio.samples.at(-1)))
  const clink=audio.sources.at(-1)
  assert.ok(clink.output.output.pan.value<-.8)
  state.focus=false
  tick(4.71)
  state.focus=true
  tick(4.72)
  assert.equal(audio.samples.length,count+1)
  state.yaw=Math.PI
  for(let i=48;i<=93;i++)tick(i/10)
  assert.equal(audio.samples.length,count+3)
  assert.notEqual(audio.samples.at(-2),clink.buffer)
  assert.equal(audio.samples.at(-1),clink.buffer)
  assert.ok(audio.sources.at(-1).output.output.pan.value>.8)
  cutter.x=-100
  for(let i=94;i<=141;i++)tick(i/10)
  assert.equal(audio.samples.length,count+3)

  cutter.x=-227
  cutter.type='launch'
  cutter.speed=4.6
  tick(14.3)
  const propeller=audio.oscillators.at(-1)
  assert.ok(propeller.output.gain.value>0)
  cutter.speed=0
  tick(14.5)
  assert.equal(propeller.output.gain.value,0)
})

test('local samples repeat across loads, and small speed changes hold the higher gear',async t=>{
  const mock=device(t)
  async function run(id){
    const mixer=await import('../src/audio.js?run='+id)
    mixer.sound('unlock')
    const {audio}=mock
    const pitch=speed=>{
      mixer.engine(speed)
      return audio.oscillators[0].frequency.value
    }
    const low=pitch(9.95), high=pitch(10)
    assert.ok(high<low)
    assert.ok(Math.abs(pitch(9.95)-high)<1)
    assert.ok(pitch(8.4)>high)
    mixer.sound('step')
    const source=audio.sources.at(-1)
    return {
      noise:audio.sources[0].buffer.getChannelData(0).slice(0,256),
      step:source.buffer.getChannelData(0),
      rate:source.playbackRate.value
    }
  }
  assert.deepEqual(await run(1),await run(2))
})

async function tramScene(t,id){
  const mock=device(t)
  const mixer=await import('../src/audio.js?tram='+id)
  mixer.sound('unlock')
  const {audio}=mock
  const tram=createCableLine()
  const state={p:{x:-1.6,y:51,z:74},yaw:0,tram,ride:null,speed:0,cars:[],focus:true}
  function tick(time){
    audio.currentTime=time
    mixer.mix({...state,time})
  }
  // Only the fundamental is counted, so the other partials can vary.
  const strikes=()=>audio.oscillators.filter(o=>o.end&&o.frequency.value===732)
  return {audio,state,tram,tick,strikes}
}

test('Hyde bell follows actual station crossings and departure, including a delay',async t=>{
  const {tram,tick,strikes}=await tramScene(t,'route')
  tick(0)
  // Hold the car at its first light through two of the former timed bells.
  for(let frame=1;frame<=60*62;frame++){
    const time=frame/60
    stepCableLine(tram,1/60,time,[],null,null,()=>time<35?'red':'north')
    tick(time)
    if(time===34)assert.equal(strikes().length,0)
    if(tram.stopped)assert.equal(strikes().length,1)
  }
  const bells=strikes()
  assert.equal(bells.length,3)
  assert.ok(bells[0].when>35)
  assert.ok(Math.abs(bells[2].when-bells[1].when-.31)<.017)
})

test('tram sounds track both axles, center aboard, and fade with distance',async t=>{
  const {state,tram,audio,tick}=await tramScene(t,'ride')
  state.p={x:6,y:51,z:70}
  tram.p.set(-3,51,70)
  tick(0)
  const rope=audio.oscillators.at(-1)
  const body=rope.output.output, range=body.output.output, position=range.output
  const outside=body.gain.value
  assert.ok(position.pan.value<-.8)
  state.yaw=Math.PI
  tram.p.z=70.2
  tick(.1)
  assert.ok(position.pan.value>.8)
  assert.equal(audio.samples.length,1)
  tram.p.z=72
  tick(.51)
  tram.p.z=74
  tick(.97)
  assert.equal(audio.samples.length,2)
  assert.equal(audio.samples[0],audio.samples[1])
  tram.riding=true
  tick(1)
  assert.equal(position.pan.value,0)
  assert.ok(body.gain.value>outside)
  const aboard=range.gain.value
  tram.riding=false
  state.p.z=32
  tick(1.2)
  assert.ok(range.gain.value>0&&range.gain.value<aboard*.3)
  state.p.z=-70
  tick(1.4)
  assert.equal(range.gain.value,0)
})

test('muting drops the second strike and returning to a moving tram stays quiet',async t=>{
  const {state,tram,tick,strikes}=await tramScene(t,'mute')
  tram.stopped=true
  tram.velocity=0
  tick(0)
  tram.stopped=false
  tick(.1)
  assert.equal(strikes().length,1)
  state.volume=0
  tick(.2)
  state.volume=1
  tick(.3)
  tick(.5)
  assert.equal(strikes().length,1)
  state.tram=null
  tick(.6)
  state.tram=tram
  tick(.7)
  assert.equal(strikes().length,1)
})

async function pierScene(t,id){
  const mock=device(t)
  const mixer=await import('../src/audio.js?pier='+id)
  mixer.sound('unlock')
  const {audio}=mock
  const p={x:0,y:.15,z:-359}
  const state={p,yaw:0,ride:null,speed:0,cars:[],focus:true}
  const tick=time=>{
    audio.currentTime=time
    mixer.mix({...state,time})
  }
  return {p,state,tick,audio,sound:mixer.sound,visibility:mock.visibility}
}

test('dock cues repeat in sync with the wildlife at both update rates',async t=>{
  for(const fps of [30,60]){
    const {p,tick,audio}=await pierScene(t,fps)
    for(let i=0;i<=fps*seaLionCycle*2;i++)tick(i/fps)
    const sources=audio.sources.filter(s=>!s.loop)
    assert.equal(new Set(audio.samples).size,3)
    for(const buffer of new Set(audio.samples)){
      const data=buffer.getChannelData(0)
      const peak=Math.max(...data.map(Math.abs))
      assert.ok(peak>.05&&peak<.3)
    }
    for(const [duration,cues] of [[.38,seaLionCalls],[.74,seaLionSplashes]]){
      const events=sources.filter(s=>s.buffer.duration===duration)
      assert.equal(events.length,2*cues.length)
      events.forEach((source,i)=>{
        const [phase,x,z]=cues[i%cues.length]
        const travel=Math.hypot(x-p.x,z-p.z,p.y)/343
        const time=phase+Math.floor(i/cues.length)*seaLionCycle+travel
        assert.ok(Math.abs(source.when-time)<=1/fps)
      })
    }
  }
})

test('calls follow listener yaw, distance and shelter, then stop on mute and inland',async t=>{
  const {p,tick,state,audio,visibility}=await pierScene(t,'mute')
  tick(1.2)
  tick(1.31)
  const bark=audio.sources.at(-1)
  const filter=bark.output, level=filter.output.gain, side=filter.output.output.pan
  const close=level.value
  assert.ok(side.value>.8)
  state.yaw=Math.PI
  tick(1.38)
  assert.ok(side.value<-.8)
  p.z=-285
  tick(1.41)
  assert.ok(level.value<close*.4)
  Object.assign(p,{x:30,z:-250})
  tick(1.44)
  assert.ok(filter.frequency.value<700&&level.value<.01)
  state.volume=0
  tick(1.46)
  assert.equal(bark.stopped,true)
  Object.assign(p,{x:0,z:-359})
  tick(1.95)
  state.volume=1
  tick(2)
  assert.equal(audio.samples.length,1)
  tick(2.3)
  tick(2.53)
  assert.equal(audio.samples.length,2)
  document.hidden=true
  visibility()
  assert.equal(audio.sources.at(-1).stopped,true)
  document.hidden=false
  visibility()
  p.z=-175
  for(let i=26;i<=300;i++)tick(i/10)
  assert.equal(audio.samples.length,2)
})

test('a gull follows its rendered flight path and timber support rows change footfalls',async t=>{
  const {tick,p,sound,audio}=await pierScene(t,'gull')
  tick(3.4)
  tick(3.48)
  const bird=audio.sources.at(-1)
  const side=bird.output.output.output.pan
  for(const time of [3.53,3.82]){
    tick(time)
    const {x,y,z}=gullPosition(0,time)
    const expected=.9*(x-p.x)/Math.hypot(x-p.x,y-p.y,z-p.z)
    assert.ok(Math.abs(side.value-expected)<.001)
  }
  const steps=new Set()
  for(const [i,z] of [-299,-300,-302.5].entries()){
    p.z=z
    tick(5+i*.2)
    sound('step')
    steps.add(audio.samples.at(-1))
  }
  assert.equal(steps.size,3)
})

async function rainScene(t,id){
  const mock=device(t)
  const mixer=await import('../src/audio.js?rain='+id)
  const weather={rain:{value:0},wet:{value:0},time:{value:0}}
  const p={x:0,z:60,y:0}
  const state={p,weather,yaw:0,cars:[],speed:0,focus:true}
  mixer.sound('unlock')
  const {audio}=mock
  const count=audio.sources.length
  const loops=()=>audio.sources.slice(count).filter(s=>s.loop&&!s.stopped)
  const tick=time=>{
    audio.currentTime=time
    mixer.mix({...state,time})
  }
  return {weather,p,state,tick,loops,audio,visibility:mock.visibility}
}

test('sliding tires soften in the cabin, hiss on wet roads and release on exit or mute',async t=>{
  const {weather,state,tick,loops,p,visibility}=await rainScene(t,'slide')
  state.ride={p,a:0,variant:0}
  state.speed=18
  tick(0)
  assert.equal(loops().length,0)
  state.slide={gripLoss:.85,lock:.8,slip:.53,yawRate:1}
  tick(.1)
  const [ring,hiss]=loops().map(source=>source.output)
  assert.equal(loops().length,2)
  const tone=ring.output.gain, edge=hiss.output.gain
  const dry=tone.value, bright=edge.value, pitch=ring.frequency.value
  weather.wet.value=1
  tick(.2)
  assert.ok(tone.value<dry*.4&&ring.frequency.value<pitch)
  assert.ok(edge.value>bright)
  weather.wet.value=0
  state.inside=true
  tick(.3)
  assert.ok(tone.value>0&&tone.value<dry*.6)
  assert.ok(edge.value>0&&edge.value<bright*.4)
  const quiet=()=>{
    assert.equal(tone.value,0)
    assert.equal(edge.value,0)
  }
  state.ride=null
  tick(.4)
  quiet()
  state.ride={p,a:0,variant:0}
  tick(.5)
  assert.ok(tone.value>0)
  state.focus=false
  tick(.6)
  quiet()
  state.focus=true
  tick(.7)
  assert.equal(loops().length,2)
  assert.ok(tone.value>0)
  document.hidden=true
  visibility()
  quiet()
})

test('dry weather creates no sources, then sparse splashes build over fine stereo rain',async t=>{
  const {weather,p,tick,loops,audio,state}=await rainScene(t,'street')
  const before=audio.sources.length
  tick(0)
  weather.wet.value=1
  tick(.1)
  assert.equal(audio.sources.length,before)
  weather.rain.value=.25
  tick(.2)
  tick(.3)
  const [fine,large]=loops()
  const fineGain=fine.output.output.gain, largeGain=large.output.output.gain
  const quiet=fineGain.value, ratio=largeGain.value/quiet
  weather.rain.value=1
  tick(.4)
  assert.ok(fineGain.value>quiet)
  assert.ok(largeGain.value/fineGain.value>ratio*3)
  const pavement=largeGain.value
  const high=large.output.frequency.value
  const pitch=large.playbackRate.value
  p.x=150
  p.z=90
  tick(.5)
  assert.ok(largeGain.value<pavement*.7)
  p.x=0
  p.z=-340
  tick(.6)
  assert.ok(largeGain.value>pavement&&large.output.frequency.value<high)
  assert.ok(large.playbackRate.value<pitch)
  for(let i=7;i<=200;i++)tick(i/10)
  assert.deepEqual(loops(),[fine,large])
  for(const source of loops()){
    const left=source.buffer.getChannelData(0),right=source.buffer.getChannelData(1)
    let peak=0,energy=0,diff=0
    for(let i=0;i<left.length;i++){
      peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]))
      diff+=(left[i]-right[i])**2
      energy+=left[i]**2+right[i]**2
    }
    assert.ok(peak>.2&&peak<1)
    assert.ok(diff/energy>.025)
  }
  weather.rain.value=0
  tick(21)
  assert.equal(loops().length,0)
  weather.rain.value=1
  tick(22)
  assert.equal(loops()[0].buffer,fine.buffer)
  assert.equal(loops()[1].buffer,large.buffer)
  const outside=loops()[0].output.output.gain
  const open=outside.value
  state.tram=createCableLine()
  state.tram.riding=true
  state.tram.p.set(p.x,p.y,p.z)
  tick(23)
  assert.ok(outside.value<open)
  assert.equal(loops().filter(s=>s.buffer.numberOfChannels===2).length,3)
})

test('wet glass follows the rendered sweep, roof patter stops on exit and spray follows road wetness',async t=>{
  const {state,p,weather,tick,loops}=await rainScene(t,'car')
  weather.rain.value=weather.wet.value=1
  tick(0)
  tick(.1)
  const [fine,large]=loops()
  const outdoor=fine.output.output.gain.value
  state.ride={p,a:0,variant:0}
  state.inside=true
  tick(.2)
  const roof=loops().find(s=>s!==fine&&s!==large&&s.buffer.numberOfChannels===2)
  const blade=loops().find(s=>s.buffer.numberOfChannels===1)
  const pan=blade.output.output.output.pan
  const low=blade.output.frequency.value
  assert.ok(roof.output.output.gain.value>0)
  assert.ok(fine.output.output.gain.value<outdoor*.4)
  assert.ok(pan.value>.4)
  weather.time.value=1.45/4
  tick(.3)
  assert.ok(Math.abs(pan.value)<.001&&blade.output.frequency.value>low*4)
  weather.time.value=1.45/2
  state.speed=8
  tick(.4)
  assert.ok(pan.value<-.4)
  const spray=loops().at(-1)
  const slow=spray.output.output.gain.value
  state.speed=22
  tick(.5)
  assert.ok(spray.output.output.gain.value>slow*2)
  state.inside=false
  tick(.6)
  assert.ok(roof.stopped&&blade.stopped)
  assert.ok(fine.output.output.gain.value>outdoor*.95)
  weather.rain.value=0
  state.speed=-8
  tick(.7)
  assert.deepEqual(loops(),[spray])
  state.speed=0
  tick(.8)
  assert.equal(loops().length,0)
})

test('passing tires brighten on wet streets and hidden or muted tabs stop rain',async t=>{
  const {audio,state,p,weather,tick,loops,visibility}=await rainScene(t,'visibility')
  state.cars.push({p:{x:3,z:60},auto:9})
  tick(0)
  const tires=audio.sources.find(s=>s.output.frequency?.value===1400&&s.output.output.gain.value>0)
  const dry=tires.output.output.gain.value
  weather.wet.value=1
  tick(.1)
  assert.ok(tires.output.frequency.value>1400&&tires.output.output.gain.value>dry)
  weather.wet.value=0
  tick(.2)
  assert.equal(tires.output.frequency.value,1400)
  assert.equal(tires.output.output.gain.value,dry)
  weather.rain.value=1
  state.ride={p,a:0,variant:0}
  state.inside=true
  tick(.3)
  tick(.4)
  tick(.5)
  assert.equal(loops().length,4)
  state.volume=0
  tick(.6)
  assert.equal(loops().length,0)
  state.volume=1
  tick(.7)
  assert.equal(loops().length,4)
  document.hidden=true
  visibility()
  assert.equal(loops().length,0)
  document.hidden=false
  visibility()
  tick(.8)
  assert.equal(loops().length,4)
  state.focus=false
  tick(.9)
  assert.equal(loops().length,0)
})

test('rain clears before roads dry and fog alone produces no falling droplets',async t=>{
  const {state,p,tick,loops}=await rainScene(t,'transition')
  const climate=state.weather=districtWeather('rain')
  state.ride={p,a:0}
  state.inside=true
  state.speed=14
  tick(0)
  tick(.05)
  tick(.1)
  assert.equal(loops().length,5)
  climate.transition('clear')
  for(let i=1;i<=50;i++){
    climate.step(.1,i/10)
    tick(.1+i/10)
    if(i===20)assert.equal(loops().length,1)
  }
  assert.equal(loops().length,0)
  climate.transition('fog',true)
  tick(6)
  assert.equal(loops().length,1)
  state.ride=null
  tick(7)
  assert.equal(loops().length,0)
})

async function cafeScene(t,id){
  const mock=device(t)
  const mixer=await import('../src/audio.js?coffee='+id)
  const p={x:8,y:50,z:90}
  const state={p,yaw:0,cars:[],speed:0,focus:true,baristaTime:0}
  mixer.sound('unlock')
  const {audio}=mock
  const tick=(time,audioTime=time)=>{
    audio.currentTime=audioTime
    mixer.mix({...state,time})
  }
  const sounds=seconds=>audio.sources.filter(s=>!s.loop&&Math.abs(s.buffer.duration-seconds)<.001)
  const radio=()=>sounds(8/3+1.2)
  return {audio,p,state,tick,sounds,radio,visibility:mock.visibility,sound:mixer.sound}
}

test('Sunset Coffee is local, the door rings once per swing, and tile replaces sidewalk steps',async t=>{
  const {audio,p,state,tick,sounds,radio,sound}=await cafeScene(t,'door')
  const count=audio.sources.length
  tick(0)
  assert.equal(audio.sources.length,count)
  const street=audio.filters.find(f=>f.value===17000)
  p.x=10.2
  for(let i=1;i<8;i++)tick(i*.04)
  assert.equal(radio().length,1)
  const speaker=radio()[0].output
  const volume=speaker.output.gain, side=speaker.output.output.pan
  const faint=volume.value, muffled=speaker.frequency.value
  assert.ok(faint>0&&side.value>.6)
  sound('step')
  const concrete=audio.samples.at(-1)
  p.x=13.4
  tick(.4)
  p.x=14.3
  tick(.5)
  const threshold=street.value
  p.x=15.8
  tick(.7)
  assert.ok(volume.value>faint*8&&speaker.frequency.value>muffled*3)
  assert.ok(street.value<threshold&&threshold<17000)
  sound('step')
  assert.notEqual(audio.samples.at(-1),concrete)
  state.yaw=Math.PI
  tick(.8)
  assert.ok(side.value<-.5)
  assert.equal(sounds(1.18).length,1)
  p.x=19
  tick(1)
  p.x=17
  tick(1.2)
  assert.equal(sounds(1.18).length,2)
  p.x=6
  tick(1.4)
  assert.equal(volume.value,0)
  assert.equal(street.value,17000)
  assert.ok(radio()[0].stopped)
  assert.ok(sounds(1.18).every(source=>source.stopped))
})

test('barista sounds follow the cup, the room screens out rain and a muted return stays quiet',async t=>{
  const {audio,state,p,tick,sounds,radio,visibility}=await cafeScene(t,'counter')
  state.weather=districtWeather('rain')
  tick(0)
  tick(.1)
  const rain=audio.sources.find(s=>s.loop&&s.buffer.numberOfChannels===2)
  const outdoor=rain.output.output.gain.value
  p.x=18
  tick(.2)
  assert.ok(rain.output.output.gain.value<outdoor*.4)
  state.baristaTime=.56
  tick(.3)
  tick(.4)
  assert.equal(sounds(.85).length,1)
  state.baristaTime=1.4
  tick(.5)
  assert.equal(sounds(.43).length,1)
  tick(.6)
  assert.equal(radio().length,1)
  state.volume=0
  tick(.7)
  assert.ok(radio()[0].stopped)
  state.volume=1
  tick(1)
  assert.equal(sounds(.43).length,1)
  assert.equal(sounds(1.18).length,0)
  document.hidden=true
  visibility()
  assert.ok(radio().at(-1).stopped)
  document.hidden=false
  visibility()
  state.ride={a:0,p}
  for(let i=1;i<15;i++)tick(1+i/10)
  assert.equal(radio().length,2)
})

test('the full jazz arrangement loops in time with alternate solos and bounded peaks',async t=>{
  const {p,tick,radio,sounds}=await cafeScene(t,'chart')
  p.x=17
  for(let i=0;i<90*20;i++)tick(i/20)
  const bars=radio()
  assert.ok(bars.length>=33)
  assert.ok(sounds(1.95).length>=6)
  assert.equal(sounds(1.18).length,0)
  for(let i=1;i<bars.length;i++){
    assert.ok(Math.abs(bars[i].when-i*8/3)<.001)
    const data=bars[i].buffer.getChannelData(0)
    let peak=0
    for(const value of data)peak=Math.max(peak,Math.abs(value))
    assert.ok(peak>.1&&peak<.9)
  }
  const data=i=>bars[i].buffer.getChannelData(0)
  assert.notDeepEqual(data(0),data(16))
  assert.deepEqual(data(0),data(32))
  // The audio thread ran ahead while rendering stalled. A skipped minute
  // must not be queued back into the speaker as simultaneous notes.
  tick(90,150)
  assert.equal(radio().length,bars.length+1)
})

test('one impatient bell between draws, no repeat on pause or late arrival',async t=>{
  const {state,tram,tick,strikes}=await tramScene(t,'incident')
  tick(0)
  tram.warningAt=.05
  tick(.15)
  tick(.15)
  tick(.2)
  assert.equal(strikes().length,1)
  state.focus=false
  tick(.25)
  tram.warningAt=.3
  state.focus=true
  tick(.35)
  tick(.4)
  assert.equal(strikes().length,1)
})
