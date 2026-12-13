import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshStandardMaterial,ShaderLib} from 'three'
import {car} from '../src/car.js'
import {bayReceivers} from '../src/motorworks-light.js'

const vehicle=(id,x)=>({obj:car(0xddaa44,id%4,id),p:{x,z:43}})
const compile=material=>{
  const shader={...ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

test('bay changes only the local actor programs and keeps paint and wheel bindings',()=>{
  const coat=new MeshStandardMaterial(),lights=bayReceivers(coat)
  const coupe=vehicle(0,-30),other=vehicle(4,-6)
  const [paint,glass,wheels]=coupe.obj.userData.reflectionMaterials
  const peers=other.obj.userData.reflectionMaterials
  const keys=peers.map(m=>m.customProgramCacheKey())
  const stock=[coat,paint,glass,wheels].map(m=>m.onBeforeCompile)
  const original=compile(paint)
  lights.update(coupe.p,coupe)
  const lit=compile(paint)
  assert.equal(lit.uniforms.paint.value,original.uniforms.paint.value)
  assert.equal(lit.uniforms.wheelTint.value,original.uniforms.wheelTint.value)
  assert.match(lit.fragmentShader,/if\(afterDark>0\./)
  assert.match(compile(wheels).fragmentShader,/lit\*=occlusion/)
  assert.equal(glass.onBeforeCompile,stock[2])
  assert.deepEqual(peers.map(m=>m.customProgramCacheKey()),keys)
  const version=paint.version
  for(let i=0;i<100;i++)lights.update(coupe.p,coupe)
  assert.equal(paint.version,version)
  lights.update(other.p,null)
  assert.equal(coat.onBeforeCompile,stock[0])
  assert.equal(paint.version,version,'stepping out keeps the parked car lit')
  coupe.p.z=57
  lights.update(coupe.p,coupe)
  assert.deepEqual([coat,paint,glass,wheels].map(m=>m.onBeforeCompile),stock)
  assert.equal(compile(paint).fragmentShader,original.fragmentShader)
})

test('a staged load preserves shader hooks installed after restore and relights only moved cars',()=>{
  const lights=bayReceivers(new MeshStandardMaterial())
  const cars=[vehicle(1,-30),vehicle(2,0)]
  const [a,b]=cars.map(c=>c.obj.userData.cabin.material)
  lights.load(cars)
  const compile=a.onBeforeCompile=()=>{}
  a.customProgramCacheKey=()=>'district'
  lights.update(cars[0].p,null)
  assert.equal(a.customProgramCacheKey(),'district:motorworks')
  assert.doesNotMatch(b.customProgramCacheKey(),/:motorworks/)
  cars[0].p.x=0
  cars[1].p.x=-30
  lights.load(cars)
  lights.update(cars[0].p,null)
  assert.equal(a.customProgramCacheKey(),'district')
  assert.equal(a.onBeforeCompile,compile)
  assert.match(b.customProgramCacheKey(),/:motorworks$/)
})
