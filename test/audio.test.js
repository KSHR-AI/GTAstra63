import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mix, sound, engine } from '../src/audio.js'
import { exposure, bayExposure, streetExposure } from '../src/acoustics.js'
import { createCableLine, stepCableLine } from '../src/cable-line.js'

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
    const source=node({playbackRate:param(),start:()=>{
      if(!source.loop)this.samples.push(source.buffer)
    }})
    this.sources.push(source)
    return source
  }
  createBuffer(channels,length,rate){
    const data=new Float32Array(length)
    return {duration:length/rate,getChannelData:()=>data}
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

test('local audio follows the listener, wheel contacts and tab lifecycle',t=>{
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

test('street, garden and pier playback follow the simulation clock and actual vessel data',async t=>{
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
  p.x=0
  p.z=-350
  const cutter={x:-27,z:-352,size:1,type:'cutter',speed:0,phase:0}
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
  cutter.x=-240
  for(let i=94;i<=141;i++)tick(i/10)
  assert.equal(audio.samples.length,count+3)

  cutter.x=-27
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
