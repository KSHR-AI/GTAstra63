import test from 'node:test'
import assert from 'node:assert/strict'
import { ShaderChunk, ShaderLib } from 'three'
import { car } from '../src/car.js'

test('the reflector bowls and distant cabins receive a local view ray in both shader stages',()=>{
  for(const variant of [0,1,2,3]){
    const vehicle=car(0xf0a222,variant)
    const {cabin,reflectionMaterials}=vehicle.userData
    for(const [material,needsRay] of [
      [cabin.material,variant===0],
      [reflectionMaterials[2],false],
      [vehicle.levels[1].object.material,true]
    ]){
      const lib=material.isMeshPhongMaterial?ShaderLib.phong:ShaderLib.standard
      const shader={...lib,uniforms:{}}
      material.onBeforeCompile(shader)
      for(const source of [shader.vertexShader,shader.fragmentShader]){
        // The library defines PHONG after the injected declarations.
        // A guard using that define would hide the varying from the linker.
        const prefix=source.split(/#define (?:STANDARD|PHONG)/)[0]
        assert.equal(prefix.includes('varying vec3 vCabinRay;'),needsRay)
        assert.doesNotMatch(prefix,/#if[^\n]*PHONG/)
      }
      assert.equal(shader.vertexShader.includes('vCabinRay=position-'),needsRay)
      if(material===cabin.material){
        const samplers=source=>source.match(/uniform sampler[^;]+;/g)
        const base=lib.fragmentShader.replace('#include <shadowmap_pars_fragment>',ShaderChunk.shadowmap_pars_fragment)
        assert.deepEqual(samplers(shader.fragmentShader),samplers(base))
      }
    }
  }
})
