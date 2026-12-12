import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {drainageMap,wetPaving} from '../src/wet-paving.js'

function compile(material){
  const shader={fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

test('puddle fields are reproducible, mipmapped and fit in 700 KiB shared',()=>{
  const map=drainageMap()
  const {data,width,height}=map.image
  assert.equal(map.format,T.RGFormat)
  assert.equal(map.wrapS,T.RepeatWrapping)
  assert.equal(map.wrapT,T.RepeatWrapping)
  assert.equal(map.generateMipmaps,true)
  assert.ok(data.byteLength*4/3<700*1024)
  assert.deepEqual(data,drainageMap().image.data)
  let trough=0,ridge=0
  for(let i=0;i<data.length;i+=2){
    if(data[i]>157)trough++
    if(data[i]<102)ridge++
  }
  assert.ok(trough>width*height*.12)
  assert.ok(ridge>width*height*.12)
})

test('the dry default leaves existing hooks intact and Air works with no planar target',()=>{
  const asphalt=new T.MeshPhysicalMaterial()
  const hook=shader=>{shader.uniforms.roadDetail={value:1}}
  asphalt.onBeforeCompile=hook
  wetPaving({asphalt})
  assert.equal(asphalt.onBeforeCompile,hook)
  const wet={value:.36}
  wetPaving({asphalt},{wet})
  const shader=compile(asphalt)
  assert.equal(shader.uniforms.roadDetail.value,1)
  assert.equal(shader.uniforms.streetMirror.value,null)
  assert.equal(shader.uniforms.mirrorStrength.value,0)
  assert.equal(shader.uniforms.pavingWet,wet)
  assert.equal(shader.uniforms.pavingRain.value,0)
  assert.equal(asphalt.defines.STREET_RUNOFF,1)
  const film=shader.fragmentShader.indexOf('float film=')
  assert.ok(film>=0 && film<shader.fragmentShader.indexOf('#include <lights_physical_fragment>'))
  assert.match(shader.fragmentShader,/material\.specularF90=mix/)
})

test('rain, pavement and reflection uniforms stay live between frames and across finishes',()=>{
  const materials={}
  for(const name of ['asphalt','patch','white','brick','sidewalk','gutter','rail','grass']){
    materials[name]=new T.MeshPhysicalMaterial()
  }
  const pavement={image:{value:null},projection:{value:new T.Matrix4()},plane:{value:new T.Vector4(0,1,0,0)},strength:{value:0}}
  const weather={wet:{value:0},rain:{value:0},time:{value:0},pavement}
  wetPaving(materials,weather)
  const surface=compile(materials.asphalt)
  pavement.image.value=new T.Texture()
  pavement.strength.value=.81
  weather.rain.value=1
  weather.wet.value=1
  weather.time.value=12
  for(const name of ['asphalt','patch','white','brick','sidewalk','gutter']){
    const {uniforms,fragmentShader}=compile(materials[name])
    assert.equal(uniforms.hollows,surface.uniforms.hollows)
    assert.equal(uniforms.pavingRain,weather.rain)
    assert.equal(uniforms.pavingWet,weather.wet)
    assert.equal(uniforms.pavingTime,weather.time)
    assert.equal(uniforms.streetProjection,pavement.projection)
    assert.equal(uniforms.streetPlane,pavement.plane)
    assert.equal(uniforms.streetMirror,pavement.image)
    assert.equal(uniforms.mirrorStrength,pavement.strength)
    assert.ok(fragmentShader.includes('if(mirrorStrength>0.'))
  }
  assert.equal(surface.uniforms.streetMirror.value,pavement.image.value)
  assert.equal(surface.uniforms.mirrorStrength.value,.81)
  pavement.image.value=null
  pavement.strength.value=0
  weather.wet.value=.36
  weather.rain.value=0
  assert.equal(surface.uniforms.streetMirror.value,null)
  assert.equal(surface.uniforms.mirrorStrength.value,0)
  assert.equal(surface.uniforms.pavingWet.value,.36)
  assert.equal(surface.uniforms.pavingRain.value,0)
  assert.equal(materials.sidewalk.defines.STREET_RUNOFF,undefined)
  assert.equal(compile(materials.rail).uniforms.hollows,undefined)
  assert.equal(compile(materials.grass).uniforms.pavingWet,undefined)
})
