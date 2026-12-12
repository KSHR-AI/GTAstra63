import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { car } from '../src/car.js'
import { axle, radius, track } from '../src/car-model.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} differs from ${b}`)

test('each hinged door clears both the sill and the view through its window',()=>{
  for(const variant of [0,1,2]) {
    const vehicle=car(0xf0a222,variant)
    const {door,seat,cabin}=vehicle.userData
    function across(side,y) {
      const origin=new T.Vector3(side*1.1,y,seat(side).z)
      const ray=new T.Raycaster(origin,new T.Vector3(-side,0,0),0,.411)
      vehicle.updateMatrixWorld()
      return ray.intersectObject(cabin)
    }
    for(const side of [-1,1]) {
      const hit=across(side,.49)[0]
      const panel=hit.object
      assert.ok(hit.face.normal.x*side>.93,'shadow bias must point out of each door')
      const pane=across(side,1.13)[0].object
      assert.equal(pane.parent,panel)
      assert.ok(pane.material.transparent && pane.material.opacity<1)
      assert.equal(panel.position.x*side,.89)
      assert.equal(panel.position.z,-.8)
      door(side,.5)
      close(panel.rotation.y,side*.56)
      door(side,1)
      assert.equal(across(side,.49).length,0)
      assert.equal(across(side,1.13).length,0)
      assert.ok(across(-side,.49).length>0)
      door(side,0)
      assert.equal(across(side,.49)[0].object,panel)
    }
  }
})

test('the hero reflection probe affects all polished parts without changing traffic',()=>{
  const hero=car(),traffic=car()
  const cube=new T.CubeTexture()
  for(const material of hero.userData.reflectionMaterials) {
    assert.ok(material.isMeshStandardMaterial)
    material.envMap=cube
  }
  hero.levels[0].object.traverse(node=>{
    if(node.isMesh && node.material.isMeshStandardMaterial)assert.equal(node.material.envMap,cube)
  })
  for(const material of traffic.userData.reflectionMaterials)assert.equal(material.envMap,null)
})

test('steering and sprung roll preserve independent wheel contact heights',()=>{
  const vehicle=car()
  const {contact,drive,cabin}=vehicle.userData
  const tires=vehicle.getObjectByProperty('isInstancedMesh',true)
  const heights=[-.022,.045,.023,-.01]
  contact(...heights)
  for(let i=0;i<60;i++)drive(1/60,12,.7,3)
  const m=new T.Matrix4()
  for(let i=0;i<4;i++) {
    tires.getMatrixAt(i,m)
    const p=new T.Vector3().setFromMatrixPosition(m)
    close(p.x,(i%2?1:-1)*track)
    close(p.z,i<2?-axle:axle)
    close(p.y-radius,heights[i])
  }
  assert.ok(cabin.rotation.z>0)
  assert.ok(cabin.getObjectByName('Steering wheel').rotation.z<0)
  for(let i=0;i<90;i++)drive(1/60,0,0,0)
  assert.ok(Math.abs(cabin.rotation.z)<.0001)
})

test('brake lamps brighten independently and carry over to the distant model',()=>{
  const vehicle=car(),other=car()
  function brake(material,library) {
    const shader={...library,uniforms:{}}
    material.onBeforeCompile(shader)
    return shader.uniforms.brake
  }
  const lamps=brake(vehicle.userData.cabin.material,T.ShaderLib.standard)
  const distant=brake(vehicle.levels[1].object.material,T.ShaderLib.phong)
  const parked=brake(other.userData.cabin.material,T.ShaderLib.standard)
  vehicle.userData.drive(.02,18,0,-10)
  assert.equal(lamps.value,1)
  assert.equal(distant.value,1)
  assert.equal(parked.value,0)
  vehicle.userData.drive(.02,0,0,0)
  assert.equal(lamps.value,0)
})

test('distant traffic has one draw per car and shares body geometry across paints',()=>{
  const a=car(0xf0a222), b=car(0x356893)
  assert.equal(a.userData.cabin.geometry,b.userData.cabin.geometry)
  assert.notEqual(a.userData.cabin.material,b.userData.cabin.material)
  const camera=new T.PerspectiveCamera()
  camera.position.z=65
  camera.updateMatrixWorld()
  a.update(camera)
  let meshes=0
  a.traverseVisible(node=>{if(node.isMesh)meshes++})
  assert.equal(meshes,1)
  assert.equal(a.userData.cabin.parent.visible,false)
  camera.position.z=6
  camera.updateMatrixWorld()
  a.update(camera)
  assert.equal(a.userData.cabin.parent.visible,true)
})
