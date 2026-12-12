import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mix, sound, engine } from '../src/audio.js'

// Observe the graph and scheduled values without a browser or audio device.
function param(){
  const set=function(value){
    assert.ok(Number.isFinite(value))
    this.value=value
  }
  return {setValueAtTime:set, setTargetAtTime:set, linearRampToValueAtTime:set}
}
const node=props=>({connect(to){to.input=this},...props})
class Audio {
  state='suspended'
  sampleRate=48000
  currentTime=0
  destination={}
  panners=[]
  samples=[]
  oscillators=[]
  filters=[]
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
    const voice=node({frequency:param(),setPeriodicWave(){},start(){},stop(t){this.end=t}})
    this.oscillators.push(voice)
    return voice
  }
  createBufferSource(){
    const source=node({playbackRate:param(),start:()=>{
      if(!source.loop)this.samples.push(source.buffer)
    }})
    return source
  }
  createBuffer(channels,length,rate){
    const data=new Float32Array(length)
    return {duration:length/rate,getChannelData:()=>data}
  }
}

test('local audio follows the listener, wheel contacts and tab lifecycle',t=>{
  let audio, visibility
  globalThis.document={hidden:false,addEventListener(name,fn){
    if(name==='visibilitychange')visibility=fn
  }}
  globalThis.AudioContext=class extends Audio {constructor(){super(); audio=this}}
  t.after(()=>{delete globalThis.AudioContext; delete globalThis.document})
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
  assert.equal(audio,undefined)
  sound('unlock')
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
