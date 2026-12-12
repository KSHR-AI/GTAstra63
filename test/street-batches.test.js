import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {props} from '../src/props.js'
import {height} from '../src/street-surface.js'

function district(t){
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const gradient={addColorStop(){}}
  const ctx=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},
    {get:(target,key)=>target[key]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const scene=new T.Scene(),sun=new T.DirectionalLight()
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-44,right:44,bottom:-44,top:44,near:1,far:210})
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun,sun.target)
  props(scene,height)
  const direction=new T.Vector3(-.46,.305,-.84).normalize()
  function draw(camera,name){
    scene.userData.graphics={name}
    sun.target.position.copy(camera.position)
    sun.position.copy(camera.position).addScaledVector(direction,104)
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    scene.onBeforeRender(null,scene,camera)
  }
  return {scene,sun,draw}
}

function crest(mesh){
  const m=new T.Matrix4(),fronds=[]
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m)
    const x=m.elements[12],z=m.elements[14]
    if(Math.abs(x)<14 && z>25 && z<49)fronds.push(m.toArray())
  }
  return fronds
}

test('a rear view drops the crest from the eye while preserving its shadow and Max reflection',t=>{
  const {scene,sun,draw}=district(t)
  const front=new T.PerspectiveCamera(45,16/9,.06,2000)
  front.position.set(-2.1,height(-2.1,78)+1.5,78)
  front.rotation.set(-.065,-.22,0,'YXZ')
  const rear=front.clone()
  rear.rotation.y+=Math.PI
  const leaves=scene.children.filter(m=>m.geometry?.name==='Date palm frond')
  const main=leaves.find(m=>!m.castShadow && !m.userData.streetReflection)
  const caster=leaves.find(m=>m.castShadow)
  const probe=leaves.find(m=>m.userData.streetReflection)
  assert.equal(probe.layers.mask,0)
  assert.equal(probe.material,main.material)
  assert.equal(caster.material,main.material)
  assert.equal(caster.instanceColor,null)
  assert.ok(caster.frustumCulled && !caster.intersectsFrustum(new T.Frustum()))
  for(const name of ['max','air','max']){
    draw(front,name)
    const trees=crest(main)
    assert.ok(trees.length>=108)
    assert.ok(caster.intersectsFrustum(sun.shadow.getFrustum()))
    const version=caster.instanceMatrix.version
    draw(rear,name)
    assert.equal(crest(main).length,0)
    assert.equal(caster.instanceMatrix.version,version)
    assert.deepEqual(crest(caster),trees)
    assert.deepEqual(crest(probe),name==='max'?trees:[])
    assert.equal(probe.instanceMatrix.version,0)
    draw(front,name)
    assert.deepEqual(crest(main),trees)
    const eyeVersion=main.instanceMatrix.version
    draw(front,name)
    assert.equal(main.instanceMatrix.version,eyeVersion)
  }
})

test('packed buffers hold a district overview across cell boundaries',t=>{
  const {scene,draw}=district(t)
  const camera=new T.OrthographicCamera(-640,640,640,-640,.1,1000)
  camera.rotation.x=-Math.PI/2
  const batches=scene.children.filter(m=>m.isInstancedMesh)
  for(const x of [-240,-30,-.001,0,15,30,60,240]){
    for(const z of [-270,-120,-45,0,.001,30,75,180,240]){
      camera.position.set(x,220,z)
      draw(camera,'max')
      for(const mesh of batches)assert.ok(mesh.count<=mesh.instanceMatrix.count)
    }
  }
})
