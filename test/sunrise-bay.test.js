import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,ShaderLib,Texture,Vector3} from 'three'
import {bay} from '../src/bay.js'
import {cityHour,cycleMix,dawn,highSun,solarDirection} from '../src/city-time.js'
import {daylight,fixedArc,night,sunset} from '../src/daylight.js'

function coast(noon,dayFactor){
  const scene=new Scene()
  const sunDirection=new Vector3()
  Object.assign(scene.userData,{noon,dayFactor,sunDirection,cloudField:new Texture(),skyClock:{value:0}})
  bay(scene)
  const water=scene.getObjectByName('Bay water').material
  const lamps=['Bridge and village lights','Bay light reflections'].map(name=>scene.getObjectByName(name))
  function compile(name){
    const shader={...ShaderLib.lambert,uniforms:{}}
    scene.getObjectByName(name).material.onBeforeCompile(shader)
    return shader.uniforms
  }
  return {scene,sunDirection,water,lamps,compile}
}

test('water, steel and both lamp passes share the dawn bank through sunrise and moonrise',t=>{
  const controls=[night,sunset,fixedArc,dawn,cycleMix,cityHour,highSun]
  const original=controls.map(control=>control.value)
  t.after(()=>controls.forEach((control,i)=>{control.value=original[i]}))
  const clock=daylight('cycle',4)
  const {scene,sunDirection,water,lamps,compile}=coast(false,highSun)
  const shores=['Bay headlands','Suspension bridge','Bayside buildings'].map(compile)
  const {version,uniforms}=water
  const {waves,clouds}=uniforms
  for(const hour of [4,6,9,12,18.75,23]){
    clock.seek(hour)
    solarDirection(clock.hour,sunDirection)
    scene.onBeforeRender()
    assert.equal(uniforms.day,highSun)
    assert.equal(uniforms.dawn.value*uniforms.sunset.value,hour===6?1:0)
    for(const u of shores){
      assert.equal(u.sun.value,uniforms.sun.value)
      assert.equal(u.marineNoon,uniforms.day)
      assert.equal(u.cycleMix,cycleMix)
    }
    for(const u of [uniforms,...shores,...lamps.map(mesh=>mesh.material.uniforms)]){
      assert.equal(u.dawn,dawn)
      assert.equal(u.sunset,sunset)
      assert.equal(u.night,night)
    }
    assert.equal(uniforms.sun.value,sunDirection)
    for(const mesh of lamps)assert.equal(mesh.visible,night.value>0)
    assert.equal(water.version,version)
    assert.equal(water.uniforms.waves,waves)
    assert.equal(water.uniforms.clouds,clouds)
  }
  // A newly compiled mirror or restored context must keep the live binding.
  assert.equal(compile('Suspension bridge').marineNoon,highSun)
})

test('standalone bay scenes retain the fixed noon and afternoon presets',()=>{
  for(const noon of [true,false]){
    const {water,compile}=coast(noon)
    assert.equal(water.uniforms.day.value,Number(noon))
    assert.equal(compile('Bay headlands').marineNoon.value,Number(noon))
  }
})
