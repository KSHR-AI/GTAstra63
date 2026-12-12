import {test} from 'node:test'
import assert from 'node:assert/strict'
import {engineRPM,nextGear} from '../src/vehicle-audio.js'
import {createTraction} from '../src/vehicle-motion.js'
import {mix,sound} from '../src/audio.js'

test('roadster gears hold through small speed changes and shift near the 7600 rpm mark',()=>{
  assert.equal(engineRPM(3,0),880)
  let gear=0
  for(const cut of [11.5,19,26,34]){
    const before=engineRPM(3,cut-.01,gear,0,1)
    assert.ok(before>7500&&before<=7800)
    assert.equal(nextGear(3,cut-.01,gear),gear)
    assert.equal(nextGear(3,cut,gear),gear+1)
    gear++
    assert.equal(nextGear(3,cut-.4,gear),gear)
    assert.equal(nextGear(3,cut-2,gear),gear-1)
    assert.ok(engineRPM(3,cut,gear)<before-1000)
  }
  assert.equal(nextGear(3,-12,gear),0)
  assert.ok(engineRPM(3,42)>7400)
  for(const speed of [-12,42,54])assert.ok(engineRPM(3,speed,undefined,1,1)<=7800)
})

// Observe the actual mixer's parameter ramps, including the stereo wind
// and rain loops routed separately from the driver oscillator.
function param(){
  return {setTargetAtTime(value,time,seconds){
    assert.ok(Number.isFinite(value)&&seconds>0)
    this.value=value
  }}
}
const node=fields=>({connect(output){this.output=output},...fields})
class Device{
  state='running'
  destination={}
  sampleRate=48000
  currentTime=0
  tones=[]
  sources=[]
  createGain(){return node({gain:param()})}
  createBiquadFilter(){return node({frequency:param(),gain:param(),Q:param()})}
  createStereoPanner(){return node({pan:param()})}
  createDynamicsCompressor(){return node({threshold:param()})}
  createPeriodicWave(_,partials){return partials}
  createBuffer(channels,length,rate){
    const data=Array.from({length:channels},()=>new Float32Array(length))
    return {duration:length/rate,getChannelData:i=>data[i]}
  }
  createOscillator(){
    const source=node({frequency:param(),setPeriodicWave(wave){this.wave=wave},start(){}})
    this.tones.push(source)
    return source
  }
  createBufferSource(){
    const source=node({playbackRate:param(),start(){},stop(){this.stopped=true}})
    this.sources.push(source)
    return source
  }
}

test('the six responds to pedals, lift and shifts and keeps the cockpit open to wind and rain',t=>{
  const audio=new Device()
  globalThis.AudioContext=class {constructor(){return audio}}
  globalThis.document={hidden:false,addEventListener(){}}
  t.after(()=>{delete globalThis.AudioContext;delete globalThis.document})
  sound('unlock')
  const ride={variant:3,a:0,obj:{rotation:{x:0}}}, slide=createTraction()
  const state={p:{x:20,y:0,z:60},ride,slide,inside:true,yaw:0,focus:true,cars:[]}
  function tick(speed,throttle=0,brake=false,dt=.05,handbrake=false){
    slide.step(ride,speed,0,throttle,0,brake,handbrake,0,1/60)
    audio.currentTime+=dt
    mix({...state,time:audio.currentTime,speed})
  }
  const [motor]=audio.tones
  const tone=motor.output, volume=tone.output.gain
  const wind=audio.sources.filter(s=>Math.abs(s.output.output.output.pan?.value)===.77)
  assert.equal(wind.length,2)
  tick(0)
  assert.equal(motor.frequency.value*120,engineRPM(3,0,0,.05))
  assert.ok(motor.wave[6]>motor.wave[3]&&motor.wave[6]>motor.wave[18])
  const intake=audio.sources[0].output.output.gain
  const scrub=audio.sources.at(-1).output.output.gain
  const idle=volume.value, quiet=intake.value, cutoff=tone.frequency.value
  const count=audio.sources.length
  tick(11.2,1)
  assert.ok(volume.value>idle*2&&intake.value>quiet*8&&tone.frequency.value>cutoff*5)
  const pulling=volume.value, induction=intake.value, pitch=motor.frequency.value
  tick(11.6,1)
  assert.ok(motor.frequency.value<pitch&&volume.value<pulling*.5&&intake.value<induction*.4)
  const dip=volume.value
  tick(11.6,1,false,0)
  assert.equal(volume.value,dip)
  tick(13,1,false,.2)
  assert.ok(volume.value>dip*2)
  tick(12.5)
  assert.ok(intake.value>quiet&&intake.value<induction)
  assert.equal(scrub.value,0)
  tick(9.5,0,true)
  assert.ok(scrub.value>0&&motor.frequency.value*120>engineRPM(3,9.5))
  for(let i=0;i<40;i++)tick(42,1)
  assert.ok(volume.value>=pulling*.95)
  assert.equal(audio.sources.length,count)
  assert.equal(audio.tones.length,5)
  const rush=wind.map(s=>s.output.output.gain.value)
  state.inside=false
  tick(42,1)
  wind.forEach((s,i)=>assert.ok(s.output.output.gain.value<rush[i]*.4))
  state.inside=true
  for(let i=0;i<8;i++)tick(18,0,false,.05,true)
  const squeal=audio.sources.slice(count).map(s=>s.output.output.gain)
  assert.equal(squeal.length,2)
  assert.ok(squeal.every(level=>level.value>0))
  slide.reset()
  state.weather={wet:{value:0},rain:{value:1},time:{value:0}}
  for(let i=0;i<5;i++)tick(0)
  assert.ok(squeal.every(level=>level.value===0))
  const rain=()=>audio.sources.slice(count+2).filter(s=>s.loop&&!s.stopped)
  assert.equal(rain().length,3) // fine, large and wiper
  assert.ok(rain().some(s=>s.output.output.output.pan?.value>0))
  const fine=rain()[0].output.output.gain, outside=fine.value
  state.ride={variant:2,a:0}
  tick(0)
  assert.equal(rain().length,4) // roof
  assert.ok(fine.value<outside*.4)
  state.ride=ride
  tick(0)
  assert.equal(rain().length,3)
  state.focus=false
  tick(0)
  assert.equal(rain().length,0)
  for(const level of [volume,intake,scrub])assert.equal(level.value,0)
})
