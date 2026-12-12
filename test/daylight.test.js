import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from 'three'
import {night,daylight,setupDaylight,chooseLight} from '../src/daylight.js'
import {height} from '../src/street-surface.js'
import {streetShade} from '../src/street-shade.js'

test('free roam remembers night while links and reference replays override it',()=>{
  assert.equal(chooseLight(null,'night'),'night')
  assert.equal(chooseLight('__proto__','toString'),'afternoon')
  assert.equal(chooseLight('afternoon','night'),'afternoon')
  assert.equal(chooseLight('noon','night'),'noon')
  assert.equal(chooseLight(null,'night',true),'afternoon')
  const replay=setupDaylight(new URLSearchParams('light=night'),true)
  assert.equal(replay.mode,'night')
  assert.equal(night.value,1)
  assert.equal(replay.cycle,undefined)
})

test('reversing dusk keeps the same exposure and original sun position',()=>{
  const clock=daylight('noon')
  assert.equal(night.value,0)
  assert.equal(clock.transition('night'),true)
  clock.step(1)
  const early=night.value
  assert.ok(early>0 && early<.25)
  assert.equal(clock.transition('night'),false)
  clock.step(1)
  assert.equal(night.value,.5)
  assert.equal(clock.transition('day'),true)
  assert.equal(night.value,.5)
  clock.step(1)
  assert.equal(night.value,early)
  clock.step(3)
  assert.equal(night.value,0)
  assert.equal(clock.mode,'noon')
  assert.equal(clock.transition('storm'),false)
})

test('the obstruction map follows the grade, clears the rooftops and fades across the road',()=>{
  const top=height(10,74)+12
  const wall=new Box3(new Vector3(10,50,65),new Vector3(18,top,82))
  const {image:{data,width,height:h}}=streetShade([wall])
  const sample=(x,z)=>{
    const i=4*((z+h/2)*width+x+width/2)
    return data.slice(i,i+4)
  }
  const [low,balcony,roof,street]=sample(9,74)
  assert.ok(low>balcony && balcony>0)
  assert.equal(roof,0)
  assert.ok(Math.abs(street*72/255-height(9.5,74.5))<.15)
  assert.ok(sample(1,74)[0]<low && sample(1,74)[0]>0)
  assert.equal(sample(-11,74)[0],0)
  assert.ok(data.byteLength<=2*1024*1024)
})
