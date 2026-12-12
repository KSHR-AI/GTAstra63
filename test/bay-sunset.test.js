import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene,ShaderLib} from 'three'
import {bay} from '../src/bay.js'
import {night,sunset} from '../src/daylight.js'
import {atmosphere} from '../src/sky.js'
import {districtWeather} from '../src/weather.js'

test('the moving sun stays registered across the bay, reflected sky and bridge haze',t=>{
  const prior=[night.value,sunset.value]
  t.after(()=>{[night.value,sunset.value]=prior})
  night.value=sunset.value=0
  const scene=new Scene(),camera=new PerspectiveCamera()
  camera.position.set(-8,2,-351)
  scene.userData.graphics={shadowSize:1024}
  const weather=scene.userData.weather=districtWeather('clear')
  const update=atmosphere(scene)
  bay(scene)
  const water=scene.getObjectByName('Bay water').material
  const sky=scene.getObjectByName('Marine sky').material.uniforms
  const shaders=[water.uniforms]
  for(const name of ['Bay headlands','Suspension bridge','Bayside buildings']){
    const shader={...ShaderLib.lambert,uniforms:{}}
    scene.getObjectByName(name).material.onBeforeCompile(shader)
    shaders.push(shader.uniforms)
  }
  const start=sky.sun.value.clone(),version=water.version
  const waves=water.uniforms.waves.value
  for(const [gold,dark,conditions] of [
    [1,.33,'clear'],[1,.33,'rain'],[1,.33,'fog'],[.4,.65,'clear'],[0,1,'clear'],[0,0,'clear']
  ]){
    sunset.value=gold
    night.value=dark
    weather.transition(conditions,true)
    update(camera,camera.position,9)
    if(gold===1)assert.ok(sky.sun.value.y<start.y)
    if(!gold)assert.ok(sky.sun.value.equals(start))
    for(const uniforms of shaders){
      assert.equal(uniforms.sun.value,sky.sun.value)
      assert.equal(uniforms.sunset,sky.sunset)
      assert.equal(uniforms.night,night)
      assert.equal(uniforms.bayCloud,weather.cloud)
      assert.equal(uniforms.bayRain,weather.rain)
      assert.equal(uniforms.bayMist,weather.mist)
    }
    assert.equal(water.version,version)
    assert.equal(water.uniforms.waves.value,waves)
    assert.equal(water.uniforms.clouds.value,sky.field.value)
  }
})
