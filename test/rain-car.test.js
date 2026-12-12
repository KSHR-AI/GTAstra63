import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {streetReflections} from '../src/reflections.js'
import {districtWeather} from '../src/weather.js'

function compile(material){
  const lib=material.isMeshStandardMaterial?T.ShaderLib.standard:T.ShaderLib.phong
  const shader={...lib,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}
function contact(vehicle){
  return vehicle.levels[0].object.children.find(obj=>obj.material?.isShaderMaterial).material
}

test('weather updates both lamp LODs and near glazing through the street reflection shader',()=>{
  const sky=districtWeather('clear')
  for(const variant of [0,1,2]){
    const obj=car(0xb4aa31,variant,variant,sky)
    streetReflections({domElement:new EventTarget()},new T.Scene(),null,[{obj}])
    const paint=compile(obj.userData.cabin.material)
    const glass=compile(obj.userData.windowGlass)
    const far=compile(obj.levels[1].object.material)
    for(const near of [paint,glass]){
      assert.match(near.fragmentShader,/textureLod\(streetMap/)
      assert.match(near.fragmentShader,/drops = waterFilm\(/)
      assert.equal(near.uniforms.carTime,sky.time)
      assert.equal(near.uniforms.carWet,sky.wet)
    }
    assert.doesNotMatch(far.fragmentShader,/vec4 waterFilm\(/)
    for(const shader of [paint,far,contact(obj)]){
      assert.equal(shader.uniforms.carRain,sky.rain)
      assert.equal(shader.uniforms.carMist,sky.mist)
      assert.match(shader.fragmentShader,/headlights\(\)/)
    }
    sky.transition('rain')
    sky.step(2,5)
    assert.equal(far.uniforms.carRain.value,1)
    assert.equal(glass.uniforms.carTime.value,5)
    sky.transition('clear')
    sky.step(2,7)
    assert.equal(paint.uniforms.carRain.value,0)
    assert.ok(glass.uniforms.carWet.value>0)
    sky.step(4,11)
    assert.equal(glass.uniforms.carWet.value,0)
  }
})

test('traffic shares contact lighting per scene while each hero retains independent suspension and brakes',()=>{
  const sky=districtWeather('clear')
  const a=car(0,1,1,sky),b=car(0,2,2,sky),other=car(0,2,2,districtWeather('clear'))
  assert.equal(contact(a),contact(b))
  assert.notEqual(contact(a),contact(other))
  const coupe=car(0,0,0,sky),wagon=car(0,2,59,sky)
  assert.notEqual(contact(coupe),contact(wagon))
  assert.equal(contact(coupe).uniforms.carMist,contact(wagon).uniforms.carMist)
  coupe.userData.drive(.016,14,0,-12)
  assert.equal(contact(coupe).uniforms.brake.value,1)
  assert.equal(contact(wagon).uniforms.brake.value,0)
  assert.notEqual(contact(coupe).uniforms.heights.value,contact(wagon).uniforms.heights.value)
})

test('weather keeps registrations and geometry intact and adds no draw, texture or light objects',()=>{
  const sky=districtWeather('clear')
  for(const [variant,id] of [[0,0],[1,1],[2,59]]){
    const base=car(0,variant,id),wet=car(0,variant,id,sky)
    assert.equal(base.userData.plate,wet.userData.plate)
    const layout=obj=>{
      const parts=[]
      obj.traverse(node=>{
        assert.ok(!node.isLight)
        if(node.isMesh)parts.push(node.geometry)
      })
      return parts
    }
    const original=layout(base),modified=layout(wet)
    assert.equal(modified.length,original.length)
    modified.forEach((geometry,i)=>assert.equal(geometry,original[i]))
    const samplers=shader=>shader.fragmentShader.match(/uniform sampler[^;]+;/g)
    base.userData.reflectionMaterials.forEach((mat,i)=>{
      const dry=compile(mat)
      assert.ok(!dry.uniforms.carRain)
      assert.deepEqual(samplers(compile(wet.userData.reflectionMaterials[i])),samplers(dry))
    })
  }
})
