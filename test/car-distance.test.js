import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car,cullCars} from '../src/car.js'
import {staticView} from '../src/visibility.js'

test('fleet meshes retain silhouette, lamp positions and shared state in both distant tiers',()=>{
  const camera=new T.PerspectiveCamera()
  for(const variant of [0,1,2]){
    const vehicle=car(0xfedd75,variant)
    const other=car(0x787878,variant,variant+6)
    const [near,middle,far]=vehicle.levels.map(level=>level.object)
    const bounds=mesh=>new T.Box3().setFromObject(mesh,true)
    const close=bounds(near.getObjectByName('Cabin')),tiny=bounds(far)
    assert.ok(Math.abs(tiny.max.y-close.max.y)<.02)
    assert.ok(Math.abs(tiny.max.x-close.max.x)<.04)
    assert.ok(Math.abs(tiny.min.y)<1e-6)
    assert.equal(middle.material,far.material)
    assert.equal(other.levels[2].object.geometry,far.geometry)
    assert.ok(middle.geometry.index.count/3<2000)
    assert.ok(far.geometry.index.count/3<250)
    for(const s of [-1,1]){
      const x=s*[.704,.615,.607][variant]
      const y=[.558,.626,.65][variant]
      const front=new T.Raycaster(new T.Vector3(x,y,-3),new T.Vector3(0,0,1))
      const rear=new T.Raycaster(new T.Vector3(s*[.539,.561,.731][variant],[.617,.774,.649][variant],3),new T.Vector3(0,0,-1))
      function tag(ray){
        const [hit]=ray.intersectObject(far)
        return far.geometry.attributes.finish.getZ(hit.face.a)
      }
      assert.ok(tag(front)>.6)
      assert.equal(tag(rear),variant===0?-2:-3)
    }
    for(const [distance,level] of [[10,0],[42,1],[100,2],[74,2],[55,1],[10,0]]){
      camera.position.z=distance
      camera.updateMatrixWorld()
      vehicle.update(camera)
      assert.equal(vehicle.getCurrentLevel(),level)
      assert.equal(vehicle.children.filter(c=>c.visible).length,1)
    }
  }
})

test('main camera skips occluded cars while mirrors, nearby bodies and sun casters remain available',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,500)
  const obj=car()
  obj.position.z=-115
  scene.add(obj)
  const view=staticView(scene)
  const wall=new T.Box3(new T.Vector3(-6,-5,-15),new T.Vector3(6,6,-12))
  view.walls.push(wall)
  cullCars(scene,camera,[{obj}])
  const render=()=>{
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    scene.onBeforeRender(null,scene,camera)
    obj.update(camera)
  }
  render()
  const far=obj.levels[2].object
  assert.equal(obj.visible,true)
  assert.equal(far.visible,false)
  obj.update(camera.clone())
  assert.equal(far.visible,true)
  render()
  assert.equal(far.visible,false)
  view.shadow={intersectsBox:box=>box.containsPoint(new T.Vector3(0,.72,-115))}
  render()
  assert.equal(far.visible,true)
  view.shadow=null
  obj.position.z=-20
  render()
  assert.equal(obj.userData.cabin.parent.visible,true)
  obj.position.z=-115
  view.walls.length=0
  render()
  assert.equal(far.visible,true)
})
