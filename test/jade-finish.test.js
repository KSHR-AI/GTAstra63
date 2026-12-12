import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {finishes} from '../src/cafe-material.js'
import {night} from '../src/daylight.js'
import {districtLight} from '../src/district-light.js'
import {jadeFinish} from '../src/jade-finish.js'
import {districtWeather} from '../src/weather.js'

function shader(material){
  const source={...T.ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(source)
  return source
}

test('one opaque draw keeps the gate finishes and accepts city shadows, lamps and headlights',()=>{
  const scene=new T.Scene()
  scene.userData.weather=districtWeather('clear')
  scene.userData.sunDirection=new T.Vector3(-.46,.305,-.84).normalize()
  const kit=cafeKit(jadeFinish(scene))
  const names=Object.keys(finishes).filter(k=>k!=='glass')
  for(const name of [...names,'glass'])kit.box(name,0xffad67,120,45,45,1,1,1)
  const group=kit.finish()
  scene.add(group)
  assert.equal(group.children.length,2)
  const [solid,glass]=group.children
  assert.ok(solid.receiveShadow && solid.castShadow && solid.material.isMeshStandardMaterial)
  assert.ok(glass.material.transparent && glass.material.forceSinglePass)
  assert.ok(!glass.material.depthWrite && !glass.castShadow)
  const {finish}=solid.geometry.attributes
  assert.ok(finish.normalized)
  for(const [index,name] of names.entries()){
    const vertex=index*finish.count/names.length
    assert.deepEqual(new T.Vector4().fromBufferAttribute(finish,vertex).toArray(),
      finishes[name].map(v=>v/255))
  }
  districtLight(scene)
  const {vertexShader,fragmentShader,uniforms}=shader(solid.material)
  assert.match(vertexShader,/jadeFinish=finish/)
  assert.match(fragmentShader,/districtSun\(getShadow\(/)
  assert.match(fragmentShader,/lampIrradiance\(districtPoint,normal\)/)
  assert.match(fragmentShader,/totalEmissiveRadiance\+=diffuseColor.rgb\*jadeFinish.a/)
  assert.equal(uniforms.jadeWet,uniforms.streetWet)
  assert.ok(uniforms.skyMask.value.isDataTexture)
})

test('sash glass and lacquer share the same weather, night transition and mipmapped grain',()=>{
  const scene=new T.Scene()
  const weather=scene.userData.weather=districtWeather('clear')
  const {solid,glass}=jadeFinish(scene)
  const a=shader(solid).uniforms,b=shader(glass).uniforms
  for(const u of [a,b]){
    assert.equal(u.jadeNight,night)
    assert.equal(u.jadeRain,weather.rain)
    assert.equal(u.jadeWet,weather.wet)
  }
  weather.transition('rain')
  weather.step(1.3,1.3)
  assert.equal(b.jadeRain.value,1)
  assert.ok(a.jadeWet.value>0 && a.jadeWet.value<1)
  assert.equal(a.jadeMap,b.jadeMap)
  const map=a.jadeMap.value
  assert.ok(map.isDataTexture && map.generateMipmaps)
  assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
  assert.equal(map.wrapT,T.RepeatWrapping)
  assert.equal(map.wrapS,T.RepeatWrapping)
  assert.deepEqual(map.image.data,shader(jadeFinish(scene).solid).uniforms.jadeMap.value.image.data)
})
