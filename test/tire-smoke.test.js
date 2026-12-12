import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {axle,track} from '../src/car-model.js'
import {night} from '../src/daylight.js'
import {tireSmoke} from '../src/tire-smoke.js'

function setup(){
  const scene=new T.Scene()
  const ground=(x,z)=>.19*x-.12*z+2.4
  const obj=new T.Object3D()
  const car={p:new T.Vector3(15,0,-7),a:.91,obj}
  obj.rotation.set(.11,-car.a,.16,'YXZ')
  obj.userData.wheelHeights=[.011,-.011,.035,-.035]
  const smoke=tireSmoke(scene,ground)
  const [mesh]=scene.children
  return {scene,car,ground,smoke,mesh,g:mesh.geometry}
}

test('smoke starts at both posed rear tires, lifts off the slope and dissipates in world space',()=>{
  const {car,ground,smoke,mesh,g}=setup()
  assert.equal(mesh.visible,false)
  smoke.step(car,0,1,0,false)
  assert.equal(g.instanceCount,2)
  const {origin,plume}=g.attributes
  for(let i=0;i<2;i++){
    const p=new T.Vector3((2*i-1)*track,car.obj.userData.wheelHeights[i+2],axle)
      .applyQuaternion(car.obj.quaternion).add(car.p)
    assert.ok(Math.abs(origin.getX(i)-p.x)<1e-5)
    assert.ok(Math.abs(origin.getZ(i)-p.z)<1e-5)
    assert.ok(Math.abs(origin.getY(i)-ground(p.x,p.z)-.07)<1e-5)
    assert.ok(plume.getY(i)>0 && plume.getY(i)<.2)
  }
  const first=origin.array.slice(0,4)
  car.p.x+=60
  smoke.step(null,.75,0,0,false)
  assert.equal(g.instanceCount,2)
  assert.ok(Math.abs(origin.getX(0)-first[0])<2)
  assert.ok(origin.getY(0)>first[1] && origin.getW(0)>first[3])
  smoke.step(null,2.1,0,0,false)
  assert.equal(g.instanceCount,0)
  assert.equal(mesh.visible,false)
})

test('a sustained slide reuses one fixed draw and restarts deterministically',()=>{
  const {scene,car,smoke,mesh,g}=setup()
  assert.ok(g.isInstancedBufferGeometry)
  assert.equal(mesh.material.depthWrite,false)
  assert.equal(mesh.material.uniforms.night,night)
  assert.equal(mesh.material.uniforms.eddy.value.isData3DTexture,true)
  const {origin,plume}=g.attributes
  const run=()=>{
    smoke.clear()
    for(let i=0;i<410;i++){
      car.p.x=15+i*.17
      car.p.z=-7-i*.232
      smoke.step(car,i/60,.96,0,false)
      assert.ok(g.instanceCount>0 && g.instanceCount<=128)
    }
    return [...origin.array.slice(0,4*g.instanceCount),...plume.array.slice(0,4*g.instanceCount)]
  }
  const initial=run()
  assert.ok(initial.every(Number.isFinite))
  assert.deepEqual(run(),initial)
  assert.equal(scene.children.length,1)
  assert.equal(g.attributes.origin,origin)
  smoke.clear()
  assert.equal(mesh.visible,false)
  assert.equal(g.instanceCount,0)
})

test('ordinary driving, wet roads and reduced effects leave no persistent smoke',()=>{
  const {car,smoke,mesh,g}=setup()
  smoke.step(car,0,0,0,false)
  assert.equal(mesh.visible,false)
  smoke.step(car,1,1,1,false)
  assert.equal(mesh.visible,false)
  smoke.step(car,2,1,0,false)
  const dry=g.attributes.plume.getY(0)
  smoke.clear()
  smoke.step(car,2,1,.64,false)
  assert.ok(g.attributes.plume.getY(0)<dry*.4)
  smoke.step(car,2.1,1,0,true)
  assert.equal(mesh.visible,false)
  smoke.step(car,2.2,0,0,false)
  assert.equal(g.instanceCount,0)
  smoke.step(car,2.3,1,0,false)
  smoke.step(car,1,0,0,false)
  assert.equal(mesh.visible,false)
})
