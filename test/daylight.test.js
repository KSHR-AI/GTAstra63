import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from 'three'
import {night,sunset,daylight,setupDaylight,chooseLight} from '../src/daylight.js'
import {height} from '../src/street-surface.js'
import {streetShade} from '../src/street-shade.js'

test('free roam remembers night while links and reference replays override it',()=>{
  assert.equal(chooseLight(null,'night'),'night')
  assert.equal(chooseLight('__proto__','toString'),'afternoon')
  assert.equal(chooseLight('afternoon','night'),'afternoon')
  assert.equal(chooseLight('noon','night'),'noon')
  assert.equal(chooseLight(null,'night',true),'afternoon')
  assert.equal(chooseLight('sunset','night',true),'sunset')
  assert.equal(chooseLight(null,'sunset'),'sunset')
  assert.equal(chooseLight(null,'sunset',true),'afternoon')
  assert.equal(chooseLight('noon','sunset'),'noon')
  const replay=setupDaylight(new URLSearchParams('light=night'),true)
  assert.equal(replay.mode,'night')
  assert.equal(night.value,1)
  assert.equal(replay.cycle,undefined)
})

test('sunset holds the horizon and fades the disc before turning back toward the moon',()=>{
  const clock=daylight('afternoon')
  assert.equal(sunset.value,0)
  assert.ok(clock.transition('sunset'))
  clock.step(12)
  assert.ok(night.value>.33&&night.value<.34)
  assert.equal(sunset.value,1)
  const steady=night.value
  clock.step(60)
  assert.equal(night.value,steady)
  assert.equal(clock.transition('sunset'),false)
  clock.transition('night')
  for(let i=0;i<160;i++){
    clock.step(1/60)
    if(night.value<.64)assert.equal(sunset.value,1)
    assert.ok(sunset.value>=0 && sunset.value<=1)
  }
  assert.equal(night.value,1)
  assert.equal(sunset.value,0)
  clock.transition('sunset')
  clock.step(2.7)
  assert.equal(sunset.value,1)
  assert.equal(night.value,steady)
  assert.equal(daylight('sunset').mode,'sunset')
  assert.equal(night.value,steady)
  daylight('afternoon')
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
    const i=4*((z+320)*width+x+width/2)
    return data.slice(i,i+4)
  }
  const [low,balcony,roof,street]=sample(9,74)
  assert.ok(low>balcony && balcony>0)
  assert.equal(roof,0)
  assert.ok(Math.abs(street*72/255-height(9.5,74.5))<.15)
  assert.ok(sample(1,74)[0]<low && sample(1,74)[0]>0)
  assert.equal(sample(-11,74)[0],0)
  assert.equal(h,832)
  assert.equal(data.byteLength,4*640*832)
})
