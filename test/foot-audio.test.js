import test from 'node:test'
import assert from 'node:assert/strict'
import {createFootAudio,surfaceAt} from '../src/foot-audio.js'
import {cafeX,cafeZ} from '../src/cafe-layout.js'
import {pathCenter,windingCenter,driveHalfWidth} from '../src/street-surface.js'

function scene(){
  const bus={},sources=[]
  const context={
    currentTime:0,
    createBuffer(channels,length,rate){
      const data=Array.from({length:channels},()=>new Float32Array(length))
      return {data,rate,getChannelData:i=>data[i]}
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
  return {...feet,context,sources}
}

function render(hit,event='step'){
  const {play,sources}=scene()
  play(event,{x:0,y:0,z:0,side:-1,speed:6,impact:2,wet:0,...hit})
  return sources[0].buffer
}

function energy({data,rate},from=0,to=1,channels=[0,1]){
  let sum=0
  for(const channel of channels){
    const samples=data[channel]
    for(let i=Math.floor(rate*from);i<Math.min(samples.length,rate*to);i++)sum+=samples[i]**2
  }
  return sum
}

test('each shoe samples tile, rails, the two kinds of garden path and their stone edges',()=>{
  const shoe=(x,z)=>surfaceAt(x,z,true)
  assert.equal(shoe(cafeX-.03,cafeZ),'concrete')
  assert.equal(shoe(cafeX+.03,cafeZ),'tile')
  assert.equal(shoe(-2.25,74),'rail')
  assert.equal(shoe(-2.42,74),'asphalt')
  assert.equal(shoe(-2.25,-285),'asphalt')
  assert.equal(shoe(150,90),'grass')
  for(const [x,z,w] of [[windingCenter(-85),-85,driveHalfWidth],[pathCenter(30,4),-26,2]]){
    assert.equal(shoe(x+w-.01,z),'brick')
    assert.equal(shoe(x+w+.08,z),'stone')
    assert.equal(shoe(x+w+.21,z),'grass')
  }
  assert.equal(shoe(0,-299.9),'concrete')
  assert.equal(shoe(0,-304.95),'plank')
  assert.equal(shoe(0,-307.4),'timber')
})

test('heel and toe compress together at speed, heavy landings carry longer, and each side leads its own channel',()=>{
  const walk=render({speed:1}),run=render({speed:9})
  assert.ok(energy(run,0,.05)>energy(walk,0,.05))
  assert.ok(energy(walk,.065,.11)>energy(run,.065,.11))
  const soft=render({impact:.5}),hard=render({impact:3})
  assert.ok(energy(hard)>1.5*energy(soft))
  const land=render({impact:7},'land')
  assert.ok(energy(land,.05) > 2*energy(hard,.05))
  for(const side of [-1,1]){
    const hit=render({side})
    const left=energy(hit,0,1,[0]),right=energy(hit,0,1,[1])
    assert.ok(side*(right-left)>.1*(right+left))
  }
})

test('water scatters after toe contact outdoors, while the indoor tile stays dry',()=>{
  const dry=render({}),damp=render({wet:.5}),wet=render({wet:1})
  assert.ok(energy(wet,.1)>energy(damp,.1))
  assert.ok(energy(damp,.1)>energy(dry,.1))
  const tile={x:cafeX+.08,z:cafeZ}
  assert.deepEqual(render(tile).data,render({...tile,wet:1}).data)
  const span=render({z:-302}),pile=render({z:-300})
  assert.ok(energy(span,.12)>4*energy(pile,.12))
})

test('successive contacts vary reproducibly, use one finite source and release tails on mute',()=>{
  const {context,play,silence,sources}=scene()
  const hit={x:10,z:10,side:1,speed:9,impact:9,wet:1}
  play('land',hit,'grass')
  assert.deepEqual(sources[0].buffer.data,render(hit,'land').data)
  play('land',hit)
  assert.equal(sources.length,1)
  context.currentTime+=.21
  play('land',hit)
  assert.notDeepEqual(sources[1].buffer.data,sources[0].buffer.data)
  for(const {buffer} of sources){
    assert.equal(buffer.data.length,2)
    for(const channel of buffer.data){
      assert.ok(channel.length<=buffer.rate*.4)
      const peak=Math.max(...channel.map(Math.abs))
      assert.ok(peak>.07 && peak<.35)
      assert.ok(Math.abs(channel.at(-1))<.001)
    }
  }
  sources[0].onended()
  silence()
  assert.ok(!sources[0].stopped && sources[1].stopped)
  play('land')
  assert.equal(sources.length,3)
})
