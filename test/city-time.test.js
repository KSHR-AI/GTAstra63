import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {cityHour,cycleMix,dawn,highSun,readRate,solarDirection,startHour,timeLabel,wrapHour} from '../src/city-time.js'
import {chooseLight,daylight,night,setupDaylight,sunset} from '../src/daylight.js'
import {atmosphere} from '../src/sky.js'
import {bay} from '../src/bay.js'

test('links accept a decimal hour only for Cycle and clamp nothing into a different day',()=>{
  const params=s=>new URLSearchParams(s)
  for(const value of ['','24','-3','0x10','4pm','Infinity','NaN','05:20']){
    assert.equal(startHour(params('light=cycle&hour='+value)),17)
  }
  assert.equal(startHour(params('light=night&hour=9'),0),0)
  assert.equal(chooseLight(null,'cycle'), 'cycle')
  assert.equal(chooseLight(null,'cycle',true),'afternoon')
  assert.equal(setupDaylight(params('light=cycle&hour=05.75'),true).hour,5.75)
  for(const value of [null,'','-1',' 0','120','1.4','Infinity'])assert.equal(readRate(value),undefined)
  for(const rate of [0,1,4,12])assert.equal(readRate(String(rate)),rate)
  assert.deepEqual([-1,24,49].map(wrapHour),[23,0,1])
  assert.deepEqual([0,5.75,12,18.75,23+59/60,24].map(timeLabel),
    ['12:00 AM','5:45 AM','12:00 PM','6:45 PM','11:59 PM','12:00 AM'])
})

test('advancing at 60 Hz keeps every hour and the midnight wrap on the clock',()=>{
  for(const rate of [1,4,12]){
    const clock=daylight('cycle',22.5)
    for(let i=1;i<=24;i++){
      for(let tick=0;tick<3600/rate;tick++)clock.step(1/60,rate)
      const expected=wrapHour(22.5+i)
      assert.ok(Math.abs(clock.hour-expected)<1e-8)
      assert.equal(cityHour.value,clock.hour)
      assert.equal(timeLabel(clock.hour),timeLabel(expected))
    }
    const before=clock.hour
    clock.step(123,0)
    assert.equal(clock.hour,before)
  }
})

test('returning to a preset can be reversed mid fade without a jump in the sky',()=>{
  const clock=daylight('cycle',6)
  const current=()=>[cycleMix,highSun,dawn,sunset,night].map(u=>u.value)
  assert.equal(clock.seek(NaN),false)
  assert.equal(clock.hour,6)
  const sunrise=current()
  assert.equal(clock.transition('night'),true)
  clock.step(1,0)
  const part=current()
  assert.notDeepEqual(part,sunrise)
  clock.transition('cycle')
  assert.deepEqual(current(),part)
  clock.step(3,0)
  assert.deepEqual(current(),sunrise)
  for(const [preset,h] of [['night',0],['sunset',18.75],['day',17]]){
    clock.transition(preset)
    clock.step(4)
    assert.equal(cycleMix.value,0)
    assert.equal(clock.seek(12),false)
    const light=[sunset.value,night.value]
    clock.transition('cycle')
    clock.step(4,0)
    assert.equal(clock.hour,h)
    assert.deepEqual([sunset.value,night.value],light)
  }
})

test('the light stays above the horizon and sweeps smoothly through midnight',()=>{
  const before=solarDirection(-1/60,new Vector3()),now=new Vector3()
  for(let m=0;m<=1440;m++){
    assert.equal(solarDirection(m/60,now),now)
    assert.ok(Math.abs(now.length()-1)<1e-10)
    assert.ok(now.y>.08)
    assert.ok(now.distanceTo(before)<.035)
    before.copy(now)
  }
  assert.ok(now.equals(solarDirection(0,before)))
})

test('the moving light, glint and actual shadow camera agree from sunrise to midnight',()=>{
  const clock=daylight('cycle',5)
  const scene=new Scene(),camera=new PerspectiveCamera()
  scene.userData.graphics={shadowSize:1024}
  const update=atmosphere(scene)
  bay(scene)
  const water=scene.getObjectByName('Bay water').material.uniforms
  const sky=scene.getObjectByName('Marine sky').material.uniforms
  const sun=scene.children.find(l=>l.isDirectionalLight)
  camera.position.set(-1,52,74)
  const dir=scene.userData.sunDirection
  for(const h of [5,6,9,12,17,18.75,21,0]){
    clock.seek(h)
    update(camera,camera.position,h*60)
    assert.equal(sky.sun.value,dir)
    assert.equal(water.sun.value,dir)
    assert.equal(water.day,scene.userData.dayFactor)
    assert.equal(water.day.value,highSun.value)
    assert.ok(dir.distanceTo(solarDirection(h,new Vector3()))<1e-8)
    assert.ok(sun.position.clone().sub(sun.target.position).normalize().distanceTo(dir)<1e-8)
    if(h===6)assert.ok(dawn.value===1 && dir.x>.5 && sunset.value===1)
    if(h===12)assert.ok(highSun.value===1 && night.value===0 && dir.y>.9)
    if(h===18.75)assert.ok(dawn.value===0 && sunset.value===1 && dir.z<-.9)
    if(h===0)assert.ok(night.value===1 && sunset.value===0)
  }
})
