import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {buildingDepth,districtLight} from '../src/district-light.js'
import {districtWeather} from '../src/weather.js'

test('the daylight atlas holds the sun-facing wall depth on both sides of noon',()=>{
  const wall=new T.Box3(new T.Vector3(-8,0,-8),new T.Vector3(8,20,8))
  for(const direction of [new T.Vector3(-.46,.305,-.84),new T.Vector3(.18,.94,.29)]){
    direction.normalize()
    const {matrix,texture}=buildingDepth([wall],direction)
    const {data,width,height}=texture.image
    const read=point=>{
      const {x,y,z}=point.clone().applyMatrix4(matrix)
      return data[Math.floor(y*height)*width+Math.floor(x*width)]-z
    }
    const mid=new T.Vector3(0,10,0)
    assert.ok(read(mid.clone().addScaledVector(direction,-20))>27)
    assert.ok(read(mid.clone().addScaledVector(direction,20))<0)
    assert.ok(read(new T.Vector3(40,0,0))<-900)
    assert.ok(read(mid)>8 && read(mid)<12)
    assert.ok(data.byteLength<=9*1024*1024)
  }
})

test('low sun reaches farther down the street and shares one atlas with the noon and afternoon shadows',()=>{
  const wall=new T.Box3(new T.Vector3(-6,0,-6),new T.Vector3(6,18,6))
  const low=new T.Vector3(-.118,.152,-.98).normalize()
  for(const sun of [new T.Vector3(-.46,.305,-.84),new T.Vector3(.18,.94,.29)]){
    sun.normalize()
    const {texture,rows,evening,matrix}=buildingDepth([wall],sun,low)
    const {data,width,height}=texture.image
    assert.equal(height-rows,384)
    assert.ok(height<=2048 && width<=2048)
    assert.deepEqual(data.subarray(0,width*rows),buildingDepth([wall],sun).texture.image.data)
    const point=new T.Vector3(0,15,0).addScaledVector(low,-86)
    function shade(p,projection,top,count){
      const {x,y,z}=p.clone().applyMatrix4(projection)
      return data[(top+Math.floor(y*count))*width+Math.floor(x*width)]-z
    }
    assert.ok(shade(point,matrix,0,rows)<0)
    assert.ok(shade(point,evening,rows,height-rows)>80)
    assert.ok(shade(point.setX(29),evening,rows,height-rows)<0)
  }
})

test('the receiver hook preserves custom shading and shares one atlas across surface types',()=>{
  const scene=new T.Scene()
  scene.userData.sunDirection=new T.Vector3(-.46,.305,-.84).normalize()
  const weather=scene.userData.weather=districtWeather('fog')
  const facade=new T.MeshLambertMaterial(),street=new T.MeshStandardMaterial()
  const mesh=new T.Mesh(new T.BoxGeometry(),[facade,street])
  mesh.receiveShadow=true
  scene.add(mesh,mesh.clone())
  facade.onBeforeCompile=shader=>{shader.uniforms.mullion={value:2}}
  districtLight(scene)
  const shader=material=>{
    const source=material===facade?T.ShaderLib.lambert:T.ShaderLib.standard
    const compiled={...source,uniforms:{}}
    material.onBeforeCompile(compiled)
    assert.match(compiled.fragmentShader,/districtSun\(getShadow\( directionalShadowMap/)
    assert.match(compiled.vertexShader,/districtPoint=cameraPosition/)
    assert.equal(compiled.uniforms.marineMist,weather.mist)
    assert.equal(compiled.uniforms.marineClock,weather.time)
    assert.equal(compiled.fragmentShader.match(/float districtSun/g).length,1)
    return compiled.uniforms
  }
  const a=shader(facade),b=shader(street)
  assert.equal(a.mullion.value,2)
  assert.equal(a.buildingDepth,b.buildingDepth)
  assert.equal(a.skyMask,b.skyMask)
  assert.equal(a.streetWet,weather.wet)
  assert.equal(a.skyCover,weather.cloud)
  assert.equal(a.lampProjector,b.lampProjector)
  assert.equal(a.streetLightGrid,b.streetLightGrid)
  scene.userData.updateLamps(new T.PerspectiveCamera(),12)
  assert.equal(b.streetClock.value,12)
})
