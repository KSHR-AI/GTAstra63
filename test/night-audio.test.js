import {test} from 'node:test'
import assert from 'node:assert/strict'
import {night} from '../src/daylight.js'

// Only record the destinations and scheduled audio clock values. All
// events still pass through the actual mix, weather and visibility gates.
async function street(t,id){
  const {mix,sound}=await import('../src/audio.js?evening='+id)
  const param=()=>({
    setTargetAtTime(v){assert.ok(Number.isFinite(v));this.value=v},
    setValueAtTime(v){this.value=v},linearRampToValueAtTime(v){this.value=v}
  })
  const node=values=>({connect(to){this.output=to},...values})
  const sources=[]
  let clock,visibility
  globalThis.document={hidden:false,addEventListener(name,fn){if(name==='visibilitychange')visibility=fn}}
  globalThis.AudioContext=class{
    constructor(){
      clock=this
      this.destination={}
      this.sampleRate=48000
      this.currentTime=0
      this.state='running'
    }
    async suspend(){this.state='suspended'}
    async resume(){this.state='running'}
    createGain(){return node({gain:param()})}
    createStereoPanner(){return node({pan:param()})}
    createDynamicsCompressor(){return node({threshold:param()})}
    createBiquadFilter(){return node({frequency:param(),gain:param()})}
    createPeriodicWave(){return {}}
    createOscillator(){return node({frequency:param(),setPeriodicWave(){},start(){},stop(){}})}
    createBufferSource(){
      const source=node({playbackRate:param(),start(when){this.when=when},stop(end){this.end=end}})
      sources.push(source)
      return source
    }
    createBuffer(count,length,rate){
      const tracks=Array.from({length:count},()=>new Float32Array(length))
      return {length,duration:length/rate,getChannelData:i=>tracks[i]}
    }
  }
  t.after(()=>{
    delete globalThis.AudioContext
    delete globalThis.document
    night.value=0
  })
  sound('unlock')
  const p={x:0,y:24,z:-45.7}
  const weather={rain:{value:0},wet:{value:0},time:{value:0},mist:{value:0}}
  const state={p,weather,focus:true,cars:[],yaw:0,speed:0}
  const tick=time=>{
    clock.currentTime=weather.time.value=state.time=time
    mix(state)
  }
  const cues=seconds=>sources.filter(s=>!s.loop&&Math.abs(s.buffer.duration-seconds)<.001)
  return {sources,p,state,tick,cues,visibility}
}

test('the dusk transition softens the city, fades songbirds and introduces terrace calls',async t=>{
  const {p,sources,tick,cues}=await street(t,'dusk')
  p.z=-60
  tick(0)
  const city=sources.find(s=>s.loop&&s.output.frequency.value===400)
  const volume=city.output.output.gain
  const noon=volume.value
  p.z=-45.7
  for(let i=1;i<=120;i++)tick(i/10)
  assert.ok(cues(.43).length>=2)
  assert.equal(cues(.72).length,0)
  assert.equal(cues(3.4).length,0)
  const birds=cues(.43).length
  p.z=-60
  night.value=.5
  tick(12.2)
  const twilight=volume.value
  night.value=1
  tick(12.4)
  assert.ok(noon>twilight&&twilight>volume.value)
  assert.ok(city.output.frequency.value<400)
  p.z=-45.7
  for(let i=125;i<=245;i++)tick(i/10)
  assert.equal(cues(.43).length,birds)
  assert.ok(cues(.72).length>=5)
  assert.equal(new Set(cues(.72).map(s=>s.buffer)).size,1)
  assert.equal(cues(3.4).length,0)
  p.z=-60
  night.value=0
  tick(25)
  assert.equal(volume.value,noon)
  assert.equal(city.output.frequency.value,400)
})

test('opposite hillside crickets follow yaw, recede in rain and stop on mute',async t=>{
  const {state,p,tick,cues}=await street(t,'terrace')
  night.value=1
  tick(.5)
  tick(.7)
  const [west]=cues(.72)
  const pan=west.output.output.pan, level=west.output.gain, dry=level.value
  assert.ok(pan.value<-.8&&dry>0)
  state.yaw=Math.PI
  state.weather.rain.value=1
  tick(.85)
  assert.ok(pan.value>.8&&level.value<dry*.3)
  state.volume=0
  tick(.95)
  assert.ok(west.end<1)
  state.volume=1
  state.yaw=0
  tick(2.15)
  tick(2.35)
  assert.equal(cues(.72).length,2)
  assert.ok(cues(.72)[1].output.output.pan.value>.8)
  state.focus=false
  tick(2.4)
  assert.ok(cues(.72)[1].end<2.45)
  state.focus=true
  p.z=78
  for(let i=25;i<=90;i++)tick(i/10)
  assert.equal(cues(.72).length,2)
})

test('the offshore signal arrives across the bay and cannot linger through hidden tabs or dawn',async t=>{
  const {tick,state,p,cues,visibility}=await street(t,'horn')
  p.z=-301
  night.value=1
  tick(10.2)
  tick(10.4)
  const [horn]=cues(3.4)
  assert.ok(Math.abs(horn.when-10.34-Math.hypot(171,255)/343)<.001)
  const level=horn.output.gain, clear=level.value
  assert.ok(horn.output.output.pan.value<0&&clear>0)
  state.weather.mist.value=1
  state.yaw=Math.PI
  tick(10.6)
  assert.ok(level.value>clear&&horn.output.output.pan.value>0)
  document.hidden=true
  visibility()
  assert.ok(horn.end<horn.when)
  document.hidden=false
  visibility()
  tick(11)
  tick(30.8)
  tick(31)
  assert.equal(cues(3.4).length,2)
  night.value=0
  tick(31.2)
  assert.ok(cues(3.4)[1].end<31.24)
  for(let i=313;i<=540;i++)tick(i/10)
  assert.equal(cues(3.4).length,2)
})

test('night calls keep the same phrases at 30 and 60 FPS, including exact tick boundaries',async t=>{
  async function phrases(fps){
    const {tick,cues}=await street(t,fps)
    night.value=1
    for(let i=0;i<=fps*41;i++)tick(i/fps)
    const calls=cues(.72)
    const samples=calls[0].buffer.getChannelData(0)
    const peak=Math.max(...samples.map(Math.abs))
    assert.ok(peak>.01&&peak<.02)
    return calls.map(call=>call.playbackRate.value)
  }
  const slow=await phrases(30)
  assert.ok(slow.length>=19)
  assert.deepEqual(await phrases(60),slow)
})

test('a clock change inside Sunset Coffee leaves the radio and rain running',async t=>{
  const {p,state,tick,cues,sources}=await street(t,'cafe')
  p.x=18
  p.z=90
  state.weather.rain.value=1
  for(let i=0;i<=10;i++)tick(i/10)
  const [music]=cues(8/3+1.2)
  const rain=sources.find(s=>s.loop&&s.buffer.duration===4.31)
  const radioLevel=music.output.output.gain.value
  night.value=1
  for(let i=11;i<=22;i++)tick(i/10)
  assert.equal(music.end,undefined)
  assert.equal(music.output.output.gain.value,radioLevel)
  assert.equal(rain.end,undefined)
  assert.equal(cues(.72).length,0)
  assert.equal(cues(3.4).length,0)
})
