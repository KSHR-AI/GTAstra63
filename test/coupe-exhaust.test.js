import {test} from 'node:test'
import assert from 'node:assert/strict'
import {exhaustBuffer} from '../src/coupe-exhaust.js'

function buffer(channels,length,sampleRate){
  const data=Array.from({length:channels},()=>new Float32Array(length))
  return {getChannelData:i=>data[i],duration:length/sampleRate,sampleRate,length}
}

test('the exhaust loop varies between cycles and crosses its seam without a pressure step',()=>{
  const render=()=>exhaustBuffer({createBuffer:buffer}).getChannelData(0)
  const samples=render()
  assert.deepEqual(samples,render())
  assert.ok(samples.byteLength<=144000)
  let peak=0, total=0, power=0
  for(const x of samples){
    peak=Math.max(peak,Math.abs(x))
    total+=x
    power+=x*x
  }
  assert.ok(peak<1&&power/samples.length>.01)
  assert.ok(Math.abs(total/samples.length)<1e-6)
  assert.ok(Math.abs(samples.at(-1)-samples[0])<.01)
  const cycle=samples.length/24
  assert.notDeepEqual(samples.slice(0,cycle),samples.slice(cycle,cycle*2))
})

// Trace the actual graph through the shared mixer, including the automatic
// handoff between traffic, driver, passenger compartment and street.
async function device(t){
  const param=()=>({setTargetAtTime(value,when,tau){
    assert.ok(Number.isFinite(value)&&tau>0)
    this.value=value
  }})
  const node=fields=>({...fields,connect(dest){this.output=dest},start(){}})
  const sources=[], tones=[]
  const audio={
    state:'running',destination:{},currentTime:0,sampleRate:48000,
    createBuffer:buffer,createPeriodicWave:()=>({}),
    createBiquadFilter:()=>node({frequency:param(),gain:param(),Q:param()}),
    createStereoPanner:()=>node({pan:param()}),
    createGain:()=>node({gain:param()}),
    createDynamicsCompressor:()=>node({threshold:param()}),
    createOscillator(){
      const tone=node({frequency:param(),setPeriodicWave(){},stop(){}})
      tones.push(tone)
      return tone
    },
    createBufferSource(){
      const source=node({playbackRate:param(),stop(){}})
      sources.push(source)
      return source
    }
  }
  globalThis.AudioContext=class {constructor(){return audio}}
  globalThis.document={hidden:false,addEventListener(){}}
  t.after(()=>{delete globalThis.AudioContext; delete globalThis.document})
  const {sound,mix}=await import('../src/audio.js?'+t.name)
  sound('unlock')
  const p={x:5,y:0,z:65}
  const state={p,ride:{p,variant:0,a:0},yaw:0,speed:0,slide:{throttle:0,brake:0},focus:true,cars:[]}
  function tick(time,speed=0,pedal=0){
    audio.currentTime=time
    state.slide.throttle=pedal
    mix({...state,time,speed})
  }
  const pipe=sources.find(s=>s.loop&&s.buffer.sampleRate===24000)
  return {state,tick,sound,sources,tones,rate:pipe.playbackRate,level:pipe.output.output.gain,hz:pipe.output.frequency}
}

test('the parked starter catches once, resumes without cranking and releases on exit',async t=>{
  const {state,tick,sound,rate,level,sources}=await device(t)
  sound('enter')
  tick(0)
  assert.equal(level.value,0)
  for(let i=1;i<=18;i++)tick(i/10)
  assert.equal(level.value,0)
  state.focus=false
  tick(1.9)
  state.focus=true
  tick(2)
  assert.equal(level.value,0)
  sound('close')
  tick(2.1)
  assert.ok(level.value>0&&rate.value<.25)
  tick(2.35)
  const catchRate=rate.value
  for(let i=24;i<=30;i++)tick(i/10)
  assert.ok(catchRate>1.5*rate.value)
  state.focus=false
  tick(3.1)
  assert.equal(level.value,0)
  state.focus=true
  tick(3.2)
  assert.ok(level.value>0&&rate.value>.4)
  const ride=state.ride, count=sources.length
  for(let i=0;i<100;i++){
    state.ride=null
    tick(4+i)
    assert.equal(level.value,0)
    state.ride=ride
    tick(4.1+i,10,1)
    assert.ok(level.value>0)
  }
  assert.equal(sources.length,count)
  state.ride={...ride,variant:1}
  tick(104,10,1)
  assert.equal(level.value,0)
})

test('pedal, shifts, lift, cabin and speed limit each change the exhaust independently',async t=>{
  const {state,tick,rate,level,hz}=await device(t)
  tick(0,9)
  const coast=level.value
  tick(.1,9,1)
  const pull=level.value, pitch=rate.value
  assert.ok(pull>2*coast)
  tick(.2,10,1)
  const dip=level.value
  assert.ok(dip<pull*.4&&rate.value<pitch)
  tick(.2,10,1)
  assert.equal(level.value,dip)
  tick(.45,11,1)
  const bright=hz.value, outside=level.value
  state.inside=true
  tick(.45,11,1)
  assert.ok(hz.value<bright*.6&&level.value<outside*.75)
  tick(.55,11)
  const lift=level.value
  for(let i=6;i<=20;i++)tick(i/10,11)
  assert.ok(lift>level.value*1.4)
  tick(2.1,8)
  assert.ok(rate.value>1.3)
  tick(5,39,1)
  const peaks=[]
  for(let i=1;i<=60;i++){
    tick(5+i/60,39,1)
    peaks.push(level.value)
  }
  assert.ok(Math.max(...peaks)>1.08*Math.min(...peaks))
})

test('a close lateral pass lifts low tread noise even at equal distance, then settles',async t=>{
  const {state,tick,sources}=await device(t)
  state.ride=null
  const car={auto:12,p:{x:7,z:64}}
  state.cars.push(car)
  tick(0)
  const tire=sources.find(s=>s.output.frequency?.value===1400&&s.output.output.gain.value>0)
  const quiet=tire.output.output.gain.value
  car.p.z=66
  tick(.1)
  assert.ok(tire.output.frequency.value<1400&&tire.output.output.gain.value>quiet*1.5)
  tick(.2)
  assert.equal(tire.output.output.gain.value,quiet)
})

test('an immediate drive away skips cranking and a muted close never replays',async t=>{
  const {state,tick,sound,rate,level}=await device(t)
  sound('enter')
  tick(0)
  sound('close')
  tick(.1,1,1)
  assert.ok(rate.value>.5&&level.value>.15)
  const ride=state.ride
  state.ride=null
  tick(.2)
  state.ride=ride
  sound('enter')
  tick(.3)
  state.volume=0
  tick(.4)
  sound('close')
  tick(.5)
  state.volume=1
  tick(.6)
  assert.ok(rate.value>.4&&rate.value<.5&&level.value>0)
})

test('a passenger boarding at a stop never silences or restarts the driver’s engine',async t=>{
  const {state,tick,sound,rate,level}=await device(t)
  tick(0)
  const idle=level.value
  for(const start of [1,4]){
    state.volume=start===1?1:0
    tick(start)
    sound('enter')
    state.volume=1
    tick(start+.1)
    assert.equal(level.value,idle)
    sound('close')
    tick(start+1.3)
    assert.equal(level.value,idle)
    assert.ok(rate.value>.4&&rate.value<.5)
  }
})
