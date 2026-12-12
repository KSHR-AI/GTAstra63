import test from 'node:test'
import assert from 'node:assert/strict'
import {createFootAudio} from '../src/foot-audio.js'

function scene(){
  const bus={},sources=[]
  const context={
    currentTime:0,
    createBuffer(channels,length,rate){
      const data=Array.from({length:channels},()=>new Float32Array(length))
      return {data,rate,duration:length/rate,getChannelData:i=>data[i]}
    },
    createBufferSource(){
      return {
        connect(output){assert.equal(output,bus)},
        start(){sources.push(this)},
        stop(){this.stopped=true}
      }
    }
  }
  const feet=createFootAudio(context,bus)
  function tick(time,speed,phase,enabled=true){
    context.currentTime=time
    feet.update(enabled,time,speed,phase&&{phase})
  }
  return {...feet,tick,sources}
}

function energy({data,rate},from=0,to=1,channels=[0,1]){
  let sum=0
  for(const channel of channels){
    const samples=data[channel]
    for(let i=Math.floor(rate*from);i<Math.min(samples.length,rate*to);i++)sum+=samples[i]**2
  }
  return sum
}

test('first-person sleeves swing between contacts, tighten at speed and stay below the soles',()=>{
  const sleeves=[]
  for(const speed of [1.62,4.8,9]){
    for(const side of [-1,1]){
      const {play,sources}=scene()
      const hit={side,speed,impact:2,firstPerson:true}
      play('step',hit)
      play('step',hit)
      assert.equal(sources.length,2)
      const [sole,sleeve]=sources.map(s=>s.buffer)
      assert.equal(sole.rate,24000)
      assert.equal(sleeve.rate,22050)
      assert.equal(sleeve.data.length,2)
      assert.ok(energy(sleeve)>.004 && energy(sleeve)<.1*energy(sole))
      const balance=energy(sleeve,0,1,[1])-energy(sleeve,0,1,[0])
      assert.ok(side*balance>.12*energy(sleeve))
      if(side===1)sleeves.push(sleeve)
    }
  }
  const [walk,jog,sprint]=sleeves
  assert.ok(walk.duration>jog.duration && jog.duration>sprint.duration)
  assert.equal(energy(walk,0,.14),0)
  assert.ok(energy(walk,.2)>.7*energy(walk))
  assert.ok(energy(sprint,0,.12)>.7*energy(sprint))
})

test('close steps add weight without changing later third-person variations',()=>{
  const normal=scene(),close=scene()
  for(const feet of [normal,close]){
    feet.play('step',{side:-1,speed:4.8,firstPerson:feet===close})
    feet.tick(.3,4.8,null,false)
    feet.play('step',{side:1,speed:4.8})
  }
  assert.equal(normal.sources.length,2)
  assert.equal(close.sources.length,3)
  assert.ok(energy(close.sources[0].buffer)>energy(normal.sources[0].buffer))
  assert.ok(close.sources[1].stopped)
  assert.deepEqual(close.sources[2].buffer.data,normal.sources[1].buffer.data)
})

test('landing force reaches the sling, with repeatable variation independent of the road surface',()=>{
  function land(impact,surface){
    const {play,tick,sources}=scene()
    for(const t of [0,1]){
      tick(t,0,'land')
      play('land',{side:-1,impact,firstPerson:true},surface)
    }
    return [sources[1].buffer,sources[3].buffer]
  }
  const [hard,again]=land(8,'rail')
  assert.notDeepEqual(hard.data,again.data)
  assert.deepEqual(hard.data,land(8,'carpet')[0].data)
  assert.ok(energy(hard,.22)>2*energy(land(2,'rail')[0],.22))
  assert.ok(energy(hard,.22,1,[1])>energy(hard,.22,1,[0]))
})

test('one pull through acceleration, quiet at a fixed pace and in flight, then a weighted rebound',()=>{
  const {tick,sources,play}=scene()
  tick(0,0)
  tick(.1,.18)
  assert.equal(sources.length,0)
  tick(.2,.8)
  tick(.23,4.1)
  tick(.32,8.7)
  tick(.6,9)
  tick(.9,6.4)
  assert.equal(sources.length,1)
  tick(1,4.8)
  tick(1.4,4.8,'lift')
  tick(1.5,4.8,'air')
  tick(1.8,2,'air')
  tick(2.1,0,'air')
  assert.equal(sources.length,3)
  play('land',{side:-1,speed:0,impact:7,firstPerson:true})
  tick(2.2,0,'land')
  tick(2.55,0)
  assert.equal(sources.length,5)
  const rebound=sources.at(-1).buffer
  assert.ok(energy(rebound,.22)>.002)
  assert.ok(energy(rebound)<.1*energy(sources.at(-2).buffer))
  tick(2.7,1.6)
  tick(3.1,0)
  assert.equal(sources.length,7)
  for(const {buffer} of sources){
    for(const channel of buffer.data){
      assert.equal(Math.abs(channel[0]),0)
      assert.ok(Math.abs(channel.at(-1))<.0001)
    }
  }
})

test('reset, mute and leaving the view drop remaining folds without a catch-up sound',()=>{
  const {tick,silence,sources}=scene()
  tick(0,0)
  tick(.1,2)
  tick(.2,2,'air')
  sources[0].onended()
  silence()
  assert.ok(!sources[0].stopped && sources[1].stopped)
  tick(1,7,'air')
  assert.equal(sources.length,2)
  tick(1.4,0)
  tick(0,9)
  assert.equal(sources.length,3)
  assert.ok(sources[2].stopped)
  tick(.1,0,null,false)
  tick(.2,8,'air',false)
  tick(.3,9)
  tick(2,0)
  assert.equal(sources.length,3)
})
