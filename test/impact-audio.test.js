import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createImpactAudio} from '../src/impact-audio.js'

function device(){
  const output={}, voices=[]
  const context={
    currentTime:0,
    createBuffer(channels,length,rate){
      assert.equal(channels,2)
      assert.ok(length/rate<1)
      const data=[new Float32Array(length),new Float32Array(length)]
      return {data,rate,getChannelData:i=>data[i]}
    },
    createBufferSource(){
      return {
        connect(to){assert.equal(to,output)},
        start(){voices.push(this)},
        stop(){this.stopped=true}
      }
    }
  }
  return {context,voices,...createImpactAudio(context,output)}
}

function render(hit){
  const audio=device()
  audio.play(hit)
  return audio.voices[0].buffer.data
}

function energy(data,start=0,treble=false){
  let power=0
  for(let i=Math.max(1,start);i<data.length;i++){
    power+=(data[i]-(treble ? data[i-1] : 0))**2
  }
  return power
}

test('impact strength changes the transient, deformation and decay',()=>{
  const [tap]=render({force:.08}), [crash]=render({force:1})
  assert.ok(crash.length>tap.length*2)
  assert.ok(energy(crash)>energy(tap)*10)
  assert.ok(energy(crash,tap.length)>.01)
  for(const kind of ['car','wall','prop','tram']){
    for(const variant of [0,1,2]){
      const data=render({force:1,scrape:-28,pan:1,kind,variant})
      for(const channel of data){
        assert.ok(channel.every(v=>Math.abs(v)<1))
        assert.ok(Math.abs(channel.at(-1))<.001)
      }
    }
  }
})

test('material, moisture and the cabin damp bright transients',()=>{
  const hit={force:.7,pan:-.9}
  const [left,right]=render(hit)
  const [cabinL,cabinR]=render({...hit,inside:true})
  assert.ok(energy(left)>energy(right)*3)
  assert.ok(energy(cabinL)/energy(cabinR)<energy(left)/energy(right))
  const edge=x=>energy(x,0,true)/energy(x)
  assert.ok(edge(cabinL)<edge(left)*.5)
  assert.ok(edge(render({...hit,wet:1})[0])<edge(left))
  assert.ok(edge(render({...hit,kind:'prop'})[0])<edge(left))
})

test('a glancing hit trails to the side of the sliding contact',()=>{
  const [dry]=render({force:.15})
  for(const scrape of [-20,20]){
    const [left,right]=render({force:.15,scrape})
    const tail=energy(right,dry.length)-energy(left,dry.length)
    assert.equal(Math.sign(tail),Math.sign(scrape))
  }
})

test('legacy crashes vary, suppress duplicate contacts and stop on mute',()=>{
  const {context,voices,play,silence}=device()
  play()
  play()
  assert.equal(voices.length,1)
  context.currentTime+=1
  voices[0].onended()
  play()
  assert.notDeepEqual(voices[0].buffer.data[0],voices[1].buffer.data[0])
  silence()
  assert.equal(voices[0].stopped,undefined)
  assert.equal(voices[1].stopped,true)
  play()
  assert.equal(voices.length,3)
})
