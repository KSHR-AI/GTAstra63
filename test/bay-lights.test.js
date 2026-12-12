import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {bay} from '../src/bay.js'
import {cableHeight} from '../src/bay-lights.js'
import {night} from '../src/daylight.js'

function harbor(){
  const scene=new T.Scene()
  scene.userData.skyClock={value:0}
  scene.userData.cloudField=new T.Texture()
  scene.userData.weather={mist:{value:0}}
  bay(scene)
  scene.updateMatrixWorld()
  const lights=scene.getObjectByName('Bridge and village lights')
  const water=scene.getObjectByName('Bay water')
  const streaks=scene.getObjectByName('Bay light reflections')
  return {scene,lights,streaks,water}
}

test('night lights reuse the bay clock, mist and wave field and both draws switch off by day',t=>{
  const original=night.value
  t.after(()=>{night.value=original})
  night.value=0
  const {scene,lights,streaks,water}=harbor()
  const ocean=water.material.uniforms
  for(const batch of [lights,streaks]){
    assert.equal(batch.visible,false)
    assert.equal(batch.material.uniforms.clock,ocean.clock)
    assert.equal(batch.material.uniforms.night,night)
    assert.equal(batch.material.uniforms.bayMist,ocean.bayMist)
    assert.equal(batch.material.depthWrite,false)
    assert.equal(batch.material.transparent,true)
    assert.equal(batch.castShadow,false)
    assert.ok(batch.geometry.attributes.anchor.count<500)
    assert.ok(batch.geometry.attributes.anchor.data.array.every(Number.isFinite))
  }
  assert.ok(streaks.material.uniforms.waves.value===ocean.waves.value)
  assert.ok(streaks.geometry.instanceCount<220)
  assert.equal(ocean.night,night)
  for(const name of ['Suspension bridge','Bay headlands','Bayside buildings']){
    const shader={...T.ShaderLib.lambert,uniforms:{}}
    scene.getObjectByName(name).material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.night,night)
  }
  for(const value of [.4,1,.73,0]){
    night.value=value
    scene.onBeforeRender()
    assert.equal(lights.visible,value>0)
    assert.equal(streaks.visible,value>0)
  }
})

test('bridge and water draws share moving traffic, tower beacons and sagging cable positions',()=>{
  const {scene,lights,streaks}=harbor()
  const bridge=scene.getObjectByName('Suspension bridge')
  const {params,anchor}=lights.geometry.attributes
  const p=new T.Vector3()
  let beacons=0,cable=0,village=0
  const traffic=new Set()
  for(let i=0;i<anchor.count;i++){
    p.fromBufferAttribute(anchor,i)
    if(p.x>200 && p.z< -423)village++
    bridge.worldToLocal(p)
    if(params.getY(i)){
      assert.ok(Math.abs(p.y-47.4)<.001)
      traffic.add(params.getZ(i))
    }else if(params.getZ(i)<0){
      assert.ok(Math.abs(Math.abs(p.x)-160)<.001 && Math.abs(p.y-178)<.001)
      beacons++
    }else if(Math.abs(Math.abs(p.z)-14)<.001){
      assert.ok(Math.abs(cableHeight(p.x)+1.5-p.y)<.001)
      cable++
    }
  }
  assert.equal(beacons,4)
  assert.equal(cable,90)
  assert.ok(traffic.size>=50 && village>100)
  const glow=streaks.geometry.attributes.params
  let moving=0
  for(let i=0;i<glow.count;i++){
    if(!glow.getY(i))continue
    assert.ok(traffic.has(glow.getZ(i)))
    moving++
  }
  assert.ok(moving>20)
})

test('the distant ridge resolves the skyline within the shared coastal mesh budget',()=>{
  const {scene}=harbor()
  const land=scene.getObjectByName('Bay headlands')
  const p=land.geometry.attributes.position
  const columns=new Set()
  for(let i=0;i<p.count;i++){
    if(p.getZ(i)<-1100 && p.getY(i)>70)columns.add(Math.floor(p.getX(i)/6))
  }
  assert.ok(columns.size>80)
  assert.ok(land.geometry.index.count/3<70000)
  assert.ok(land.geometry.attributes.normal.array.every(Number.isFinite))
})
