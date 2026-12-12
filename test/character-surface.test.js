import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {jacketMaterial,surfaces,syncCharacterWeather} from '../src/character-surface.js'
import {districtWeather} from '../src/weather.js'

function shader(){
  const program={...T.ShaderLib.standard,uniforms:{}}
  jacketMaterial().onBeforeCompile(program)
  return program
}

test('face finishes remain distinct after normalized byte packing and use dielectric reflectance',()=>{
  const entries=Object.values(surfaces)
  const packed=new T.Uint8BufferAttribute(entries.flat().map(n=>Math.round(255*n)),4,true)
  const tags=new Set()
  for(let i=0;i<entries.length;i++){
    for(let j=0;j<4;j++)assert.ok(Math.abs(entries[i][j]-packed.getComponent(i,j))<=.5/255)
    tags.add(Math.floor(255*packed.getY(i)+.5))
  }
  assert.equal(tags.size,entries.length)
  for(const key of ['skin','ear','eye','iris','brow','lip','curl'])assert.equal(surfaces[key][2],0)
  assert.ok(surfaces.hardware[2]>.5)
  assert.ok(surfaces.iris[0]<surfaces.lip[0] && surfaces.lip[0]<surfaces.skin[0])
})

test('character material preserves standard morph and shadow paths and shares one sample per fragment',()=>{
  const material=jacketMaterial()
  assert.equal(material,jacketMaterial())
  assert.ok(material.isMeshStandardMaterial && material.vertexColors)
  const {vertexShader,fragmentShader}=shader()
  const includes=shader=>shader.match(/#include <[^>]+>/g)
  assert.deepEqual(includes(vertexShader),includes(T.ShaderLib.standard.vertexShader))
  assert.deepEqual(vertexShader.match(/attribute [^;]+;/g),['attribute vec4 surface;'])
  assert.equal(fragmentShader.match(/texture2D\(map,/g)?.length,1)
  assert.match(fragmentShader,/#include <lights_fragment_begin>/)
  assert.ok(fragmentShader.indexOf('outgoingLight += directLight.color')>fragmentShader.indexOf('#include <lights_fragment_end>'))
  assert.doesNotMatch(fragmentShader,/getShadow\(/)
})

test('linear detail texture repeats cleanly with isotropic pores and directional hair',()=>{
  const map=jacketMaterial().map
  assert.equal(map.colorSpace,T.NoColorSpace)
  assert.ok(map.isDataTexture && map.generateMipmaps)
  assert.equal(map.wrapS,T.RepeatWrapping)
  assert.equal(map.wrapT,T.RepeatWrapping)
  assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
  const {data,width,height}=map.image
  assert.ok(data.byteLength<=256*256*4)
  const stats=[]
  for(let channel=0;channel<4;channel++){
    const at=(x,y)=>data[4*((x%width)+(y%height)*width)+channel]
    let sum=0,u=0,v=0,seamU=0,seamV=0
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const value=at(x,y)
      sum+=value
      const du=Math.abs(value-at(x+1,y)),dv=Math.abs(value-at(x,y+1))
      u+=du
      v+=dv
      if(x===width-1)seamU+=du
      if(y===height-1)seamV+=dv
    }
    // A seam must look like a typical step between neighbouring texels.
    assert.ok(seamU*width<1.4*u && seamV*height<1.4*v)
    assert.ok(Math.abs(sum/(width*height)-127.5)<6)
    stats.push({u,v})
  }
  const [yarn,pores,hair,dye]=stats
  assert.ok(hair.u>1.6*hair.v)
  assert.ok(Math.abs(pores.u-pores.v)<.1*pores.u)
  assert.ok(yarn.u>3*dye.u && yarn.v>3*dye.v)
})

test('the same shader follows fog, rain and drying after a weather change',t=>{
  t.after(()=>syncCharacterWeather())
  const damp=shader().uniforms.characterMoisture
  assert.equal(damp.value,0)
  const weather=districtWeather('fog')
  syncCharacterWeather(weather)
  assert.ok(damp.value>0 && damp.value<.36)
  assert.equal(damp,shader().uniforms.characterMoisture)
  weather.transition('rain')
  weather.step(3,3)
  assert.equal(damp.value,1)
  weather.transition('clear')
  weather.step(2,5)
  assert.equal(weather.rain.value,0)
  assert.ok(damp.value>0 && damp.value<1)
  weather.step(3,8)
  assert.equal(damp.value,0)
  syncCharacterWeather(districtWeather('rain'))
  assert.equal(damp.value,1)
  syncCharacterWeather()
  assert.equal(damp.value,0)
})
