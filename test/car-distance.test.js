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

test('both opaque fleet tiers retain convex windscreens, wheel centres and the shared street panorama',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const sky=scene.userData.streetEnv=new T.Texture()
  const cars=[0,1,2].map(i=>({obj:car(0xffffff,i)}))
  cullCars(scene,camera,cars)
  for(const {obj} of cars){
    const [close,middle,far]=obj.levels.map(l=>l.object)
    const shader={...T.ShaderLib.phong,uniforms:{}}
    middle.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.fleetSky.value,sky)
    assert.equal(middle.material,far.material)
    scene.environmentIntensity=.09
    assert.equal(shader.uniforms.fleetScale.value,.09)
    scene.environmentIntensity=.63
    assert.equal(shader.uniforms.fleetScale.value,.63)
    assert.ok(!close.getObjectByName('Cabin').material.userData.street)
    const bow=[]
    for(const mesh of [middle,far]){
      function surface(x,y,z,dir,tag){
        const ray=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(...dir))
        const [hit]=ray.intersectObject(mesh)
        assert.equal(mesh.geometry.attributes.finish.getZ(hit.face.a),tag)
        return hit.point
      }
      const centre=surface(0,1.13,-3,[0,0,1],-9)
      const flank=surface(.55,1.13,-3,[0,0,1],-9)
      assert.ok(flank.z-centre.z>.03)
      bow.push(centre.z)
      for(const s of [-1,1])for(const z of [-1.38,1.38]){
        const centre=surface(s*1.3,.342,z,[-s,0,0],-10)
        assert.ok(Math.abs(centre.x)>.936)
      }
    }
    assert.ok(Math.abs(bow[0]-bow[1])<.015)
  }
})

test('a telephoto field of view keeps the same fleet detail as the equivalent camera zoom',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.1,1000)
  const obj=car()
  obj.position.z=-120
  scene.add(obj)
  cullCars(scene,camera,[{obj}])
  scene.updateMatrixWorld()
  function level(fov,zoom){
    camera.fov=fov
    camera.zoom=zoom
    camera.updateProjectionMatrix()
    scene.onBeforeRender(null,scene,camera)
    obj.update(camera)
    return obj.getCurrentLevel()
  }
  const narrow=2*Math.atan(Math.tan(Math.PI/8)/2)*180/Math.PI
  assert.equal(level(45,1),2)
  assert.equal(level(45,2),1)
  assert.equal(level(narrow,1),1)
  assert.equal(level(45,1),2)
})
