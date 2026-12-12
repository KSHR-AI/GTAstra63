import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {night} from '../src/daylight.js'
import {houseX,houseY,houseZ} from '../src/paloma-layout.js'
import {palomaMaterials} from '../src/paloma-surface.js'

test('Paloma moving glass and fixed millwork share the film, entrance and house lights',()=>{
  const materials=palomaMaterials()
  const {spill,entry,lightsDown}=materials
  assert.equal(lightsDown.value,0)
  const kit=cafeKit(materials)
  kit.box('tile',0xffffff,4.93,-.05,4.93,9.86,.1,9.86)
  const leaf=kit.child()
  leaf.box('glass',0xffffff,.3,1,0,.54,2,.03)
  leaf.root.position.set(1.24,0,1.24)
  const root=kit.finish()
  const floor=root.children.find(o=>o.isMesh)
  const pane=leaf.root.children[0]
  assert.equal(floor.material,materials.solid)
  assert.equal(pane.material,materials.glass)
  assert.equal(pane.material.transparent,true)
  assert.equal(pane.material.depthWrite,false)
  spill.setRGB(.11,.21,.35)
  entry.value=.6
  lightsDown.value=1
  for(const {material} of [floor,pane]){
    const u=material.uniforms
    assert.deepEqual(u.origin.value.toArray(),[houseX,houseY,houseZ])
    assert.equal(u.night,night)
    assert.equal(u.spill.value,spill)
    assert.equal(u.entry.value,.6)
    assert.equal(u.lightsDown.value,1)
  }
})

test('Paloma carpet and tactile finishes use mipmapped repeats without a canvas',()=>{
  const {carpet,grain}=palomaMaterials().solid.uniforms
  assert.equal(carpet.value.colorSpace,T.SRGBColorSpace)
  assert.equal(grain.value.colorSpace,T.NoColorSpace)
  for(const {value:map} of [carpet,grain]){
    assert.ok(map.isDataTexture)
    assert.equal(map.wrapS,T.RepeatWrapping)
    assert.equal(map.wrapT,T.RepeatWrapping)
    assert.equal(map.generateMipmaps,true)
    assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
    assert.equal(map.image.data.length,4*map.image.width*map.image.height)
  }
})
