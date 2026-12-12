import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {height} from '../src/street-surface.js'
import {night,sunset} from '../src/daylight.js'
import {jadeLanterns} from '../src/jade-lanterns.js'

function fixture(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  camera.position.set(120,height(120,30)+1.66,30)
  const update=jadeLanterns(scene)
  update(camera,0,false)
  const lamps=scene.children.filter(m=>m.isInstancedMesh)
  return {scene,camera,update,lamps}
}

test('both blocks carry nine pendants per span with clearance on the steep road',()=>{
  const {scene,lamps}=fixture()
  assert.ok(scene.children.length<5 && scene.children.every(m=>m.userData.nightReflection))
  const spans=new Map(),matrix=new T.Matrix4(),p=new T.Vector3()
  for(const mesh of lamps){
    mesh.geometry.computeBoundingBox()
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      p.setFromMatrixPosition(matrix)
      const span=spans.get(p.z)??[]
      span.push(p.x)
      spans.set(p.z,span)
      assert.ok(Math.abs(p.x-120)<12)
      const box=mesh.geometry.boundingBox.clone().applyMatrix4(matrix)
      assert.ok(box.min.y>height(box.min.x,box.max.z)+4.7)
    }
  }
  assert.deepEqual([...spans.keys()].sort((a,b)=>a-b),[-40.5,-33.5,-26.5,-19.5,19.5,26.5,33.5,40.5])
  for(const span of spans.values())assert.equal(new Set(span).size,9)
})

test('wind turns the lamp about its hook, with repeatable replay and still reduced motion',()=>{
  const {camera,update,lamps}=fixture()
  const read=(time,reduced=false)=>{
    update(camera,time,reduced)
    const matrix=new T.Matrix4()
    lamps[0].getMatrixAt(0,matrix)
    return matrix
  }
  const a=read(17),b=read(32)
  assert.ok(!a.equals(b))
  assert.deepEqual(a.elements.slice(12),b.elements.slice(12))
  assert.ok(Math.abs(a.determinant()-b.determinant())<1e-6)
  assert.ok(a.equals(read(17)))
  assert.ok(read(17,true).equals(read(82,true)))
})

test('batches share daylight, change detail with distance and switch off beyond the district',t=>{
  const {scene,camera,update,lamps}=fixture()
  const saved=night.value
  t.after(()=>{night.value=saved})
  const halo=scene.children.find(m=>m.material.transparent)
  assert.equal(halo.material.uniforms.night,night)
  assert.equal(halo.material.uniforms.sunset,sunset)
  night.value=0
  update(camera,0,false)
  assert.ok(!halo.visible)
  night.value=1
  camera.position.z=86
  update(camera,1,false)
  assert.ok(halo.visible && !lamps[0].visible && lamps[1].visible)
  camera.position.z=280
  update(camera,2,false)
  assert.ok(scene.children.every(m=>!m.visible))
})
