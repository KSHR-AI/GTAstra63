import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cityHour,clockRate,cycleMix} from '../src/city-time.js'
import {morningWeight} from '../src/morning-audio.js'
import {daylight} from '../src/daylight.js'

// Exercise the whole mixer, including the visibility handler and the
// exterior lowpass shared by pedestrians and drivers.
async function scene(t,name){
  const {mix,sound}=await import('../src/audio.js?morning='+name)
  const set=function(value){assert.ok(Number.isFinite(value));this.value=value}
  const param=()=>({setTargetAtTime:set,setValueAtTime:set,linearRampToValueAtTime:set})
  const node=props=>({connect(to){this.output=to},...props})
  const sources=[]
  let clock,visibility
  globalThis.document={hidden:false,addEventListener(event,fn){if(event==='visibilitychange')visibility=fn}}
  globalThis.AudioContext=class{
    constructor(){clock=this}
    sampleRate=48000
    destination={}
    currentTime=0
    state='running'
    async suspend(){this.state='suspended'}
    async resume(){this.state='running'}
    createPeriodicWave(){return {}}
    createDynamicsCompressor(){return node({threshold:param()})}
    createStereoPanner(){return node({pan:param()})}
    createGain(){return node({gain:param()})}
    createBiquadFilter(){return node({frequency:param(),gain:param()})}
    createOscillator(){return node({frequency:param(),start(){},stop(){},setPeriodicWave(){}})}
    createBufferSource(){
      const s=node({playbackRate:param(),start(when){this.when=when},stop(end){this.end=end}})
      sources.push(s)
      return s
    }
    createBuffer(count,length,rate){
      const tracks=Array.from({length:count},()=>new Float32Array(length))
      return {length,duration:length/rate,getChannelData:i=>tracks[i]}
    }
  }
  t.after(()=>{
    delete globalThis.AudioContext
    delete globalThis.document
    daylight('afternoon')
    clockRate.value=1
  })
  sound('unlock')
  const p={x:-1.6,y:53,z:74},rain={value:0}
  const state={p,cars:[],yaw:0,speed:0,focus:true,weather:{rain,wet:{value:0},time:{value:0}}}
  cycleMix.value=1
  const tick=(time,hour=5.9+time*clockRate.value/60)=>{
    cityHour.value=hour
    state.time=clock.currentTime=state.weather.time.value=time
    mix(state)
  }
  const birds=()=>sources.filter(s=>s.buffer.duration===1.12)
  const bells=()=>sources.filter(s=>s.buffer.duration===6.4)
  return {p,state,tick,birds,bells,visibility,rain}
}

test('the chorus fades in before sunrise and is absent in fixed modes and at midday',async t=>{
  const {tick,birds,bells}=await scene(t,'fixed')
  assert.equal(morningWeight(4),0)
  assert.ok(morningWeight(5.4)<morningWeight(6)&&morningWeight(5.4)>0)
  assert.ok(morningWeight(8)<morningWeight(6)&&morningWeight(8)>0)
  assert.equal(morningWeight(10),0)
  cycleMix.value=0
  for(let i=0;i<150;i++)tick(i/10)
  cycleMix.value=1
  for(let i=150;i<300;i++)tick(i/10,12)
  assert.equal(birds().length+bells().length,0)
})

test('the two hill bells travel together once at six, with no catch-up or replay',async t=>{
  const {p,tick,bells,state}=await scene(t,'bells')
  tick(0,5.6)
  tick(.1,6.1)
  tick(.2,5.99)
  tick(1,6.01)
  assert.equal(bells().length,0)
  for(let i=11;i<=60;i++)tick(i/10)
  const [peal]=bells()
  assert.ok(Math.abs(peal.when-6-Math.hypot(136-p.x,356-p.z)/343)<.001)
  const pan=peal.output.output.pan
  assert.ok(pan.value>0)
  state.yaw=Math.PI
  tick(6.1)
  assert.ok(pan.value<0)
  state.focus=false
  tick(6.2)
  assert.ok(peal.end<peal.when)
  state.focus=true
  for(let i=63;i<=90;i++)tick(i/10,5.99+(i-63)/600)
  assert.equal(bells().length,1)
})

test('street trees follow yaw, shelter, rain, cabin filtering and visibility',async t=>{
  const {p,tick,birds,state,visibility,rain}=await scene(t,'street')
  for(let i=0;i<=17;i++)tick(i/10)
  const [west]=birds()
  const pan=west.output.output.pan, volume=west.output.gain
  const cabin=west.output.output.output.frequency
  const dry=volume.value
  assert.ok(pan.value<0&&dry>.4)
  assert.equal(cabin.value,17000)
  state.yaw=Math.PI
  rain.value=1
  tick(1.8)
  assert.ok(pan.value>0&&volume.value<dry*.2)
  state.ride={p,a:0,variant:0}
  state.inside=true
  tick(1.9)
  assert.ok(cabin.value<2000)
  state.volume=0
  tick(2)
  assert.ok(west.end<2.04)
  state.volume=1
  state.ride=null
  state.yaw=0
  rain.value=0
  for(let i=21;i<=36;i++)tick(i/10)
  const east=birds()[1]
  assert.ok(east.output.output.pan.value>.8)
  Object.assign(p,{x:20,z:90})
  tick(3.7)
  assert.equal(east.output.gain.value,0)
  document.hidden=true
  visibility()
  assert.ok(east.end<3.74)
})

test('fast and held clocks preserve bird phrasing and skip distant trees',async t=>{
  async function phrases(rate,fps){
    const {p,tick,birds,bells}=await scene(t,'rate'+rate)
    clockRate.value=rate
    const sky=daylight('cycle',5.5)
    for(let i=0;i<=fps*18;i++){
      if(i)sky.step(1/fps,rate)
      tick(i/fps,cityHour.value)
    }
    assert.equal(bells().length,rate===12?1:0)
    const calls=birds()
    assert.ok(calls.length>=5)
    assert.equal(new Set(calls.map(call=>call.buffer)).size,3)
    for(const {buffer} of [...calls,...bells()]){
      const data=buffer.getChannelData(0)
      const peak=data.reduce((max,x)=>Math.max(max,Math.abs(x)),0)
      assert.ok(peak>.015&&peak<.065)
      assert.ok(Math.abs(data[0])+Math.abs(data.at(-1))<.0001)
    }
    p.z=-350
    for(let i=181;i<300;i++)tick(i/10,6.3)
    assert.equal(birds().length,calls.length)
    return calls.map(call=>call.playbackRate.value)
  }
  const held=await phrases(0,30)
  assert.deepEqual(await phrases(12,60),held)
})
