import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {gardenGround,gardenTone} from '../src/garden-ground.js'
import {driveHalfWidth,pathCenter,windingCenter,terraces} from '../src/street-surface.js'
import {parks} from '../src/world.js'

const wet={value:0}
const lawn=gardenGround({wet})

function pixel(x,z){
  const {width,height,data}=lawn.map.image
  const a=Math.floor(x/60)*60+30, b=Math.floor(z/60)*60+30
  const column=Math.abs(x)>60 ? 2 : x<0 ? 0 : 1
  const row=z< -60 || z>120 ? 1 : 0
  const i=Math.floor((column+.5+(x-a)/40)*width/3)
  const j=Math.floor((row+.5+(z-b)/40)*height/2)
  return data.slice(4*(i+j*width),4*(i+j*width+1))
}

test('the shared ground and blade palette varies smoothly across all parks',()=>{
  for(const key of parks){
    const [a,b]=key.split(',').map(Number)
    let low=1,high=0,open=0
    for(let x=a-16;x<a+16;x++)for(let z=b-16;z<b+16;z++){
      const t=gardenTone(x,z)
      low=Math.min(t,low)
      high=Math.max(t,high)
      assert.ok(Math.abs(gardenTone(x+.002,z)-t)<.04)
      if(pixel(x,z)[3]>235)open++
    }
    assert.ok(low>=0 && high<=1 && high-low>.68,key)
    assert.ok(open>480,key+' green coverage')
  }
})

test('worn turf follows both hillside paths and terrace bases',()=>{
  for(const b of [-30,-90]){
    for(let z=b-16;z<=b+16;z+=.5){
      for(const side of [-1,1]){
        assert.ok(pixel(windingCenter(z)+side*(driveHalfWidth+.18),z)[3]<204)
        assert.ok(pixel(pathCenter(30,z-b)+side*2.18,z)[3]<204)
      }
    }
  }
  for(const wall of terraces){
    const x=(wall.left+wall.right)/2
    assert.ok(pixel(x,wall.back+.025)[3]<204)
  }
})

test('plant footprints merge locally and do not darken adjacent plots',()=>{
  const stamp=lawn.userData.plantFootprint
  const neighbor=pixel(-43,-90)
  const clear=pixel(-43,-30)
  stamp(-43,-30,2)
  const soil=pixel(-43,-30)
  assert.ok(soil[3]<clear[3]*.15)
  stamp(-43,-30,1)
  stamp(8,-30,2)
  assert.deepEqual(pixel(-43,-30),soil)
  assert.deepEqual(pixel(-43,-90),neighbor)
})

test('the two ground textures fit under 3.4 MiB with mipmaps and track district wetness',()=>{
  let bytes=0
  for(const map of [lawn.map,lawn.bumpMap]){
    assert.ok(map.generateMipmaps)
    bytes+=map.image.data.byteLength*4/3
  }
  assert.ok(bytes<3.4*1024*1024)
  const shader={...T.ShaderLib.physical,uniforms:{}}
  lawn.onBeforeCompile(shader)
  assert.equal(shader.uniforms.lawnWet,wet)
  assert.match(shader.fragmentShader,/uniform float lawnWet;\n#define STANDARD/)
})
