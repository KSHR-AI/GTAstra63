import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {night} from '../src/daylight.js'
import {cafeX,cafeY,cafeZ} from '../src/cafe-layout.js'
import {sunsetCoffee} from '../src/cafe.js'

test('the café shares one night transition across the room, art, glass and street sign',t=>{
  const original=globalThis.document,initial=night.value
  t.after(()=>{
    night.value=initial
    if(original)globalThis.document=original
    else delete globalThis.document
  })
  // Exercise both painted atlases without depending on canvas or a browser.
  const context=new Proxy({
    measureText:text=>({width:43*text.length}),
    createLinearGradient:()=>({addColorStop(){}})
  },{get:(obj,name)=>obj[name]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  night.value=0
  const update=sunsetCoffee(scene)
  const bindings=[]
  for(const name of ['• millwork and inlays','• plate glass','· sign painting',
    '· menus and pantry labels','• travel lithographs']){
    const {material}=scene.getObjectByName('Sunset Coffee '+name)
    const shader={...T.ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.cafeNight,night)
    assert.deepEqual(shader.uniforms.cafeOrigin.value.toArray(),[cafeX,cafeY,cafeZ])
    assert.equal(shader.fragmentShader.split('#include <opaque_fragment>').length,2)
    bindings.push(shader.uniforms.cafeNight)
  }
  const glow=scene.getObjectByName('Sunset Coffee • lamp halos')
  const {position,beacon}=glow.geometry.attributes
  assert.equal(position.count,17)
  assert.equal(beacon.count,position.count)
  assert.ok(beacon.array.every(v=>v>0 && Number.isFinite(v)))
  camera.position.set(cafeX-5,cafeY+1.55,cafeZ)
  for(const amount of [0,.5,1,.3,0]){
    night.value=amount
    update(camera,1,null)
    assert.equal(glow.visible,amount>0)
    for(const binding of bindings)assert.equal(binding.value,amount)
  }
  night.value=1
  camera.position.x-=120
  update(camera,2,null)
  assert.equal(glow.visible,false)
  scene.traverse(o=>assert.ok(!o.isLight))
})
