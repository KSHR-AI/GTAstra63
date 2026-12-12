import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {night} from '../src/daylight.js'
import {districtWeather} from '../src/weather.js'
import {atmosphere} from '../src/sky.js'
import {lunarRelief} from '../src/clouds.js'

const luma=color=>.2126*color.r+.7152*color.g+.0722*color.b

function setup(t,initial=0){
  const old=night.value
  t.after(()=>{night.value=old})
  night.value=initial
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const weather=scene.userData.weather=districtWeather('clear')
  scene.userData.graphics={shadowSize:1024}
  const update=atmosphere(scene)
  camera.position.set(-1.6,55,74)
  const sun=scene.children.find(o=>o.isDirectionalLight)
  const fill=scene.children.find(o=>o.isHemisphereLight)
  const sky=scene.getObjectByName('Marine sky')
  function step(mix,time=0){
    night.value=mix
    update(camera,camera.position,time)
    return [sun.intensity*luma(sun.color),fill.intensity*luma(fill.color),
      scene.environmentIntensity,luma(scene.fog.color)]
  }
  return {scene,sun,fill,sky,weather,step}
}

test('day and night share the fixed shadow projection, panorama and one sky program',t=>{
  const {scene,sun,sky,step}=setup(t)
  const {sunDirection,streetEnv}=scene.userData
  const start=step(0),target=sun.target.position.clone()
  const {material,geometry}=sky
  const uniforms=material.uniforms
  const version=material.version
  assert.equal(uniforms.night,night)
  assert.equal(uniforms.field.value,scene.userData.cloudField)
  let previous=start
  for(let i=1;i<=40;i++){
    const values=step(i/40,i*.1)
    assert.equal(uniforms.t.value,i*.1)
    // Neither direct nor reflected light should jump during twilight.
    values.forEach((v,j)=>{
      assert.ok(v>0 && v<=previous[j]+1e-7)
      assert.ok(previous[j]-v<.11*start[j])
    })
    assert.ok(sun.target.position.equals(target))
    assert.ok(sun.position.clone().sub(target).normalize().distanceTo(sunDirection)<1e-7)
    assert.equal(uniforms.sun.value,sunDirection)
    assert.equal(scene.environment,streetEnv)
    assert.equal(sky.material,material)
    assert.equal(material.version,version)
    assert.equal(sky.geometry,geometry)
    previous=values
  }
  assert.deepEqual(step(0),start)
})

test('night fill retains cool skylight, with diffuse fog and rain and a reversible cloud deck',t=>{
  const {scene,fill,sun,sky,weather,step}=setup(t,1)
  assert.ok(scene.environmentIntensity>0 && scene.environmentIntensity<.12)
  const clear=step(1)
  assert.ok(fill.color.b>fill.color.r && sun.color.b>sun.color.r)
  assert.ok(scene.fog.color.b>2*scene.fog.color.r)
  const diffuse=luma(fill.color)*fill.intensity/Math.PI
  assert.ok(diffuse>.03 && diffuse<.08)
  weather.transition('rain',true)
  const rain=step(1)
  assert.ok(rain[0]<clear[0]*.2 && rain[2]<clear[2])
  assert.equal(sky.material.uniforms.cover,weather.cloud)
  const rainRange=scene.fog.far
  weather.transition('fog',true)
  const fog=step(1)
  assert.ok(scene.fog.far<rainRange && fog[0]>rain[0])
  assert.equal(sky.material.uniforms.marine,weather.mist)
  weather.transition('clear',true)
  assert.deepEqual(step(1),clear)
})

test('moon relief is deterministic, mipmapped and independent of the shared marine density',t=>{
  const {sky,scene}=setup(t)
  const moon=sky.material.uniforms.lunar.value
  const field=scene.userData.cloudField
  const old=field.image.data.slice()
  assert.ok(moon.isDataTexture && moon.generateMipmaps)
  assert.equal(moon.format,T.RedFormat)
  const data=moon.image.data
  assert.ok(data.byteLength<=65536)
  assert.ok(data.filter(v=>v<127).length>data.length*.08)
  assert.ok(data.filter(v=>v>175).length>data.length*.25)
  assert.deepEqual(lunarRelief(field).image.data,data)
  assert.deepEqual(field.image.data,old)
})
