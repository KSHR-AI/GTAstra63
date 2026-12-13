import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {corner,downhill,lombard,matureTree} from '../src/hyde-canopy.js'
import {sprayMesh} from '../src/treeMesh.js'
import {height} from '../src/street-surface.js'
import {solarDirection} from '../src/city-time.js'
import {props} from '../src/props.js'
import {hillLeaves} from '../src/hill-leaves.js'
import {resetObstacles} from '../src/obstacles.js'

test('Hyde crowns clear the grade, wires and façades and shade both sides of the crossing',()=>{
  const mesh=sprayMesh(),pose=new T.Object3D(),p=new T.Vector3()
  const sun=solarDirection(12,new T.Vector3())
  const wells=[[corner,16.6,50.68,1.27],[downhill,-9.28,28,.94],[lombard,17.88,69.32,.94]]
  let crossing=0,rails=0
  for(const [form,x,z,size] of wells){
    matureTree(form,x,height(x,z)+.15,z,size,()=>{},(x,y,z,w,h,d,color,yaw,pitch,roll)=>{
      pose.position.set(x,y,z)
      pose.scale.set(w,h,d)
      pose.rotation.set(pitch,yaw,roll,'YXZ')
      pose.updateMatrix()
      const vertices=mesh.attributes.position
      for(let i=0;i<vertices.count;i++){
        p.fromBufferAttribute(vertices,i).applyMatrix4(pose.matrix)
        const lift=p.y-height(p.x,p.z)
        // Includes the outer unused corners of the cutout and room for sway.
        assert.ok(lift>3.55)
        assert.ok(Math.abs(p.x)<12 || Math.abs(p.z-60)<12)
        if(lift<9.4&&lift>6.6){
          assert.ok(Math.abs(p.x-9.2)>1.05)
          assert.ok(Math.abs(p.z-50.8)>.4 || Math.abs(p.x)>10.25)
        }
        // Iterate the ray against the curved street, not a flat y=0 plane.
        let t=lift/sun.y
        for(let n=0;n<5;n++)t=(p.y-height(p.x-t*sun.x,p.z-t*sun.z))/sun.y
        const u=p.x-t*sun.x,v=p.z-t*sun.z
        if(u>0&&u<7&&v>49&&v<52)crossing++
        if(u>0&&u<3&&v>53&&v<59)rails++
      }
    })
  }
  assert.ok(crossing>10&&rails>10)
})

test('off-camera sprays and fronds use the visible leaf bend and freeze together in reduced motion',t=>{
  const old=globalThis.document
  t.after(()=>{
    resetObstacles()
    if(old===undefined)delete globalThis.document
    else globalThis.document=old
  })
  const gradient={addColorStop(){}}
  const context=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},
    {get:(target,key)=>target[key]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  props(scene,height)
  const update=hillLeaves(scene)
  function draw(time){
    scene.userData.seconds=time
    scene.onBeforeRender(null,scene,camera)
  }
  // The tour sets the scene clock without updating fallen leaves.
  draw(2)
  let clock
  for(const name of ['Broadleaf spray','Date palm frond','Palm spear']){
    const mesh=scene.children.find(m=>m.castShadow&&m.geometry.name===name)
    const eye={...T.ShaderLib.lambert,uniforms:{}},depth={...T.ShaderLib.depth,uniforms:{}}
    mesh.material.onBeforeCompile(eye)
    mesh.customDepthMaterial.onBeforeCompile(depth)
    assert.equal(depth.uniforms.breezeTime,eye.uniforms.breezeTime)
    clock=depth.uniforms.breezeTime
    assert.equal(clock.value,2)
    assert.ok(!depth.fragmentShader.includes('leafSubject'))
    assert.match(depth.vertexShader,/transformed \+= sway/)
  }
  update(camera,4,true)
  draw(4)
  const frozen=clock.value
  update(camera,8,true)
  draw(8)
  assert.equal(clock.value,frozen)
  update(camera,9,false)
  draw(9)
  assert.equal(clock.value,9)
})
