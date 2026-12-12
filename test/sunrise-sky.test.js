import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {cityHour,cycleMix,dawn,highSun} from '../src/city-time.js'
import {daylight,fixedArc,night,sunset} from '../src/daylight.js'
import {atmosphere} from '../src/sky.js'
import {districtWeather} from '../src/weather.js'

function setup(t,hour){
  const bindings=[cityHour,cycleMix,dawn,highSun,fixedArc,night,sunset]
  const initial=bindings.map(u=>u.value)
  t.after(()=>bindings.forEach((u,i)=>{u.value=initial[i]}))
  const clock=daylight('cycle',hour)
  const camera=new PerspectiveCamera(),scene=new Scene()
  const weather=scene.userData.weather=districtWeather('clear')
  scene.userData.graphics={shadowSize:1024}
  const update=atmosphere(scene)
  const sky=scene.getObjectByName('Marine sky')
  const render=seconds=>update(camera,camera.position,seconds)
  render(0)
  return {clock,scene,sky,render,weather}
}

test('morning and evening share the marine layer while lighting opposite sides of the bay',t=>{
  const {clock,scene,sky,render,weather}=setup(t,6)
  const {material}=sky,{uniforms,fragmentShader,version}=material
  const field=uniforms.field.value,lunar=uniforms.lunar.value
  const samplers=fragmentShader.match(/uniform\s+sampler\w+\s+[^;]+;/g)
  assert.deepEqual(samplers,['uniform sampler2D field,lunar;'])
  assert.equal(uniforms.dawn,dawn)
  assert.equal(uniforms.sunset,sunset)
  assert.equal(uniforms.dawn.value*uniforms.sunset.value,1)
  assert.ok(uniforms.sun.value.x>0)
  const morning=scene.fog.color.clone()
  weather.transition('fog',true)
  render(1)
  assert.equal(uniforms.marine.value,1)
  assert.equal(uniforms.cover,weather.cloud)
  weather.transition('clear',true)
  clock.seek(18.75)
  render(2)
  assert.equal(uniforms.dawn.value,0)
  assert.equal(uniforms.sunset.value,1)
  assert.ok(uniforms.sun.value.x<0)
  const evening=scene.fog.color.clone()
  assert.ok(morning.b>evening.b && morning.g>evening.g)
  clock.transition('sunset')
  clock.step(4)
  render(6)
  assert.ok(scene.fog.color.equals(evening))
  assert.equal(sky.material,material)
  assert.equal(material.version,version)
  assert.equal(material.uniforms.field.value,field)
  assert.equal(material.uniforms.lunar.value,lunar)
})

test('the stars follow city time through midnight independently of cloud drift',t=>{
  const {clock,sky,render}=setup(t,23.99)
  const {uniforms,fragmentShader}=sky.material
  assert.equal(uniforms.cityHour,cityHour)
  assert.equal(uniforms.cycleMix,cycleMix)
  const radiansPerHour=Number(fragmentShader.match(/\bcityHour\s*\*\s*([\d.]+)/)?.[1])
  assert.ok(Math.abs(24*radiansPerHour-2*Math.PI)<1e-6)
  assert.equal(uniforms.cycleMix.value,1)
  const before=uniforms.cityHour.value
  clock.step(1.2)
  render(1.2)
  const after=uniforms.cityHour.value
  assert.ok(Math.abs(24+after-before-.02)<1e-10)
  assert.equal(uniforms.night.value,1)
  clock.step(5,0)
  render(6.2)
  assert.equal(uniforms.t.value,6.2)
  assert.equal(uniforms.cityHour.value,after)
  clock.transition('night')
  clock.step(2)
  assert.ok(uniforms.cycleMix.value>0 && uniforms.cycleMix.value<1)
  clock.step(2)
  assert.equal(uniforms.cycleMix.value,0)
  assert.equal(uniforms.night.value,1)
})
