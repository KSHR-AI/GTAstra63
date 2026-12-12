import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {chooseWeather,districtWeather} from '../src/weather.js'
import {atmosphere} from '../src/sky.js'

test('explicit conditions win, replays ignore local choices and stale values fall back safely',()=>{
  assert.equal(chooseWeather('fog','rain'),'fog')
  assert.equal(chooseWeather(null,'rain'),'rain')
  assert.equal(chooseWeather(null,'rain',true),'clear')
  assert.equal(chooseWeather('rain','fog',true),'rain')
  assert.equal(chooseWeather('toString','__proto__'),'clear')
  assert.equal(districtWeather().mode,'clear')
})

test('rain begins after the clouds and pavement dries after the shower',()=>{
  const w=districtWeather('clear')
  const {time,rain,cloud,wet}=w
  assert.ok(w.transition('rain'))
  w.step(.25,10)
  assert.ok(cloud.value>0)
  assert.equal(rain.value,0)
  w.step(3,13)
  assert.equal(wet.value,1)
  assert.equal(rain.value,1)
  assert.equal(w.transition('rain'),false)
  assert.equal(w.transition('toString'),false)
  assert.ok(w.transition('clear'))
  w.step(1.5,14.5)
  assert.equal(rain.value,0)
  assert.ok(wet.value>.8)
  w.step(3.5,18)
  assert.equal(wet.value,0)
  assert.equal(time.value,18)
})

test('a change mid-transition preserves the starting image and a paused game cannot advance it',()=>{
  const w=districtWeather('rain')
  const channels=[w.wet,w.rain,w.cloud,w.mist]
  const values=()=>channels.map(x=>x.value)
  w.transition('clear')
  w.step(.83,.83)
  const before=values()
  assert.ok(before[1]>0 && before[1]<1)
  w.transition('fog')
  w.step(0,.83)
  assert.deepEqual(values(),before)
  w.step(5,5.83)
  assert.deepEqual(values(),[.36,0,.78,1])
  w.transition('rain',true)
  assert.deepEqual(values(),[1,1,1,.61])
})

test('light, visibility and the shared sky clock follow live weather and recover when clear',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera()
  const w=scene.userData.weather=districtWeather('clear')
  scene.userData.graphics={shadowSize:1024}
  const update=atmosphere(scene)
  const sun=scene.children.find(n=>n.isDirectionalLight)
  const sky=scene.getObjectByName('Marine sky')
  const measure=(mode,t)=>{
    w.transition(mode,true)
    update(camera,camera.position,t)
    assert.equal(w.time.value,t)
    return [scene.fog.far,sun.intensity,scene.environmentIntensity,scene.fog.color.getHex()]
  }
  const clear=measure('clear',0),rain=measure('rain',3),fog=measure('fog',5)
  assert.equal(sky.material.uniforms.cover,w.cloud)
  assert.equal(sky.material.uniforms.marine,w.mist)
  assert.ok(clear[0]>rain[0] && rain[0]>fog[0])
  assert.ok(clear[1]>fog[1] && fog[1]>rain[1])
  assert.ok(clear[2]>rain[2])
  assert.deepEqual(measure('clear',9),clear)
})
