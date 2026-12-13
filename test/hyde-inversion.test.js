import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {districtWeather} from '../src/weather.js'
import {marineLayerAt,installInversion} from '../src/hyde-inversion.js'
import {atmosphere} from '../src/sky.js'
import {skyPanel} from '../src/sky-panel.js'
import {daylight} from '../src/daylight.js'

const pier={x:0,y:2,z:-340}
const crest={x:0,y:55,z:74}
const bridge={x:-202,y:19,z:-707}

test('the leading edge crosses the span, pier and lower Hyde in order, then recedes',()=>{
  const weather=districtWeather('coast')
  const local=point=>marineLayerAt(weather,point).intensity
  weather.seek(30)
  assert.equal(local(bridge),1)
  assert.equal(local(pier),0)
  weather.seek(50)
  assert.equal(local(pier),1)
  assert.equal(local({x:0,y:14,z:-128}),0)
  weather.seek(70)
  assert.ok(local({x:0,y:14,z:-128})>.9)
  assert.equal(local({x:0,y:55,z:-128}),0)
  assert.equal(local(crest),0)
  assert.equal(local({x:0,y:1,z:180}),0)
  assert.ok(marineLayerAt(weather,bridge).ceilingY>marineLayerAt(weather,pier).ceilingY)
  weather.seek(105)
  assert.equal(local(pier),0)
  for(let t=121;t<720;t++){
    weather.seek(t)
    assert.equal(local(bridge),0)
  }
})

test('Hold, seek, interruption, weather changes and sky restore preserve a single binding',()=>{
  const weather=districtWeather('coast',60)
  const panel=skyPanel(daylight('afternoon'),weather,new URLSearchParams('rate=0'),true)
  const saved=panel.snapshot(),initial=marineLayerAt(weather,pier)
  const binding=weather.bank,vector=binding.value
  weather.step(52,540,0)
  assert.deepEqual(marineLayerAt(weather,pier),initial)
  weather.transition('fog')
  weather.step(1,541)
  const mid=marineLayerAt(weather,pier)
  assert.ok(mid.strength>0&&mid.strength<1)
  weather.transition('coast')
  weather.step(0,541,0)
  assert.deepEqual(marineLayerAt(weather,pier),mid)
  weather.step(4,545,0)
  assert.equal(marineLayerAt(weather,pier).strength,0)
  for(const mode of ['rain','fog','clear']){
    panel.restore(saved)
    const out={}
    assert.equal(marineLayerAt(weather,pier,out),out)
    assert.deepEqual(out,initial)
    weather.transition(mode,true)
    assert.equal(marineLayerAt(weather,pier).strength,0)
  }
  assert.equal(binding,weather.bank)
  assert.equal(vector,binding.value)
  assert.deepEqual(Object.keys(saved).sort(),['front','hour','light','rate','weather'])
})

test('fixed ticks agree with seeking across repeated forecast loops',()=>{
  const w=districtWeather('coast',719)
  for(let step=1;step<=7500;step++){
    w.step(1/60,step/60,12)
    const expected=districtWeather('coast',719+step/5)
    const at=marineLayerAt(w,pier)
    assert.ok(at.intensity>=0&&at.intensity<=1)
    assert.ok(Math.abs(at.intensity-marineLayerAt(expected,pier).intensity)<1e-8)
    assert.equal(marineLayerAt(w,crest).intensity,0)
  }
})

test('profile changes share sky and surface uniforms without replacing prior hooks',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const w=scene.userData.weather=districtWeather('coast',60)
  const update=atmosphere(scene)
  const mat=new T.MeshBasicMaterial()
  mat.onBeforeCompile=s=>{s.uniforms.prior={value:1}}
  scene.add(new T.Mesh(new T.BoxGeometry(),[mat,mat]))
  installInversion(scene)
  const late=new T.Mesh(new T.BoxGeometry(),[mat,new T.MeshStandardMaterial()])
  installInversion(scene,late)
  assert.equal(mat.customProgramCacheKey().split(':hyde').length,2)
  assert.ok(late.material[1].customProgramCacheKey().endsWith(':hyde'))
  const shader={...T.ShaderLib.basic,uniforms:{}}
  mat.onBeforeCompile(shader)
  const sky=scene.getObjectByName('Marine sky').material.uniforms
  assert.equal(shader.uniforms.prior.value,1)
  assert.equal(shader.uniforms.hydeBank,w.bank)
  assert.equal(shader.uniforms.hydeField.value,sky.field.value)
  assert.equal(shader.uniforms.hydeLight,sky.hydeLight)
  assert.equal(shader.fragmentShader.match(/vec3 throughHyde/g).length,1)
  for(const [name,stride] of [['air',1.67],['max',1],['air',1.67]]){
    scene.userData.graphics={name,shadowSize:1024}
    update(camera,camera.position,0)
    assert.equal(shader.uniforms.hydeLight.value.z,stride)
  }
})
