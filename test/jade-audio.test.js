import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createJadeAudio} from '../src/jade-audio.js'

function scene(){
  const sources=[],buffers=[]
  const context={
    currentTime:0,
    createBuffer(channels,length,rate){
      assert.equal(channels,1)
      const data=new Float32Array(length)
      const buffer={duration:length/rate,getChannelData:()=>data}
      buffers.push(buffer)
      return buffer
    },
    createBufferSource(){
      const source={
        playbackRate:{},
        connect(filter){this.filter=filter},
        start(when,offset){this.when=when;this.offset=offset},
        stop(end){this.end=end}
      }
      sources.push(source)
      return source
    }
  }
  const output={}
  const update=createJadeAudio(context,output,{
    pan:bus=>({bus,pan:{}}),
    gain:position=>({position,gain:{}}),
    lowpass:volume=>({volume,frequency:{}}),
    target(param,value){assert.ok(Number.isFinite(value));param.value=value}
  })
  function tick(time,x,z,yaw=0,audioTime=time){
    context.currentTime=audioTime
    update(x===undefined?undefined:{x,z},yaw,time)
  }
  return {sources,buffers,tick,output}
}

test('the restaurant is local, pans through the cabin bus and releases queued music',()=>{
  const {sources,buffers,tick,output}=scene()
  for(let i=0;i<150;i++)tick(i/10,0,30)
  assert.equal(buffers.length,0)
  assert.equal(sources.length,0)
  tick(15,109,19.6)
  const {filter,offset}=sources[0]
  assert.ok(Math.abs(offset-.6)<1e-6)
  const {position,gain}=filter.volume
  assert.equal(position.bus,output)
  assert.ok(position.pan.value<-.7)
  const clear=filter.frequency.value, near=gain.value
  tick(15.1,119,19.6,Math.PI)
  assert.ok(position.pan.value>.7)
  assert.ok(gain.value>0&&gain.value<near*.3&&filter.frequency.value<clear)
  for(let i=152;i<=167;i++)tick(i/10,109,19.6)
  assert.equal(sources.length,2)
  assert.ok(sources[1].when>16.7)
  tick(16.72)
  assert.equal(gain.value,0)
  assert.ok(sources.every(s=>s.end<16.76))
  tick(16.9,109,19.6)
  tick(17,130,19.6)
  assert.ok(sources.at(-1).end<17.04)
})

test('the full arrangement loops on the audio clock and skips missed measures',()=>{
  const {sources,tick}=scene()
  for(let i=0;i<=39*30;i++)tick(i/30,109,19.6)
  assert.equal(sources.length,17)
  const data=i=>sources[i].buffer.getChannelData(0)
  for(let i=0;i<sources.length;i++){
    assert.ok(Math.abs(sources[i].when-i*2.4)<1e-6)
    let peak=0
    for(const sample of data(i))peak=Math.max(peak,Math.abs(sample))
    assert.ok(peak>.1&&peak<.65)
  }
  assert.notDeepEqual(data(0),data(8))
  assert.deepEqual(data(0),data(16))
  tick(39.1,109,19.6,0,96.1)
  assert.equal(sources.length,18)
  assert.ok(Math.abs(sources.at(-1).offset-.1)<1e-6)
})

test('gate chimes and porcelain taps use independent clocks and cached samples',()=>{
  function visit(fps){
    const {tick,sources,buffers}=scene()
    for(let i=0;i<=fps*32;i++)tick(i/fps,109,40.4)
    assert.equal(buffers.length,2)
    const bells=sources.filter(s=>s.buffer.duration>2)
    const cups=sources.filter(s=>s.buffer.duration<1)
    assert.equal(bells.length,3)
    assert.equal(cups.length,5)
    assert.ok(bells[0].filter.volume.position.pan.value>0)
    assert.ok(cups[0].filter.volume.position.pan.value<0)
    for(const buffer of buffers){
      const peak=buffer.getChannelData(0).reduce((a,b)=>Math.max(a,Math.abs(b)),0)
      assert.ok(peak>.15&&peak<.9)
    }
    tick(90,109,40.4)
    assert.equal(sources.length,8)
    return sources.map(s=>[s.buffer.duration,s.playbackRate.value])
  }
  assert.deepEqual(visit(30),visit(60))
})
