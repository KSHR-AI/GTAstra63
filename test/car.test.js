import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { car } from '../src/car.js'
import { axle, radius, track } from '../src/car-model.js'
import { streetReflections } from '../src/reflections.js'
import { height } from '../src/street-surface.js'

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

test('the road under the coupe reflects the same hill and texture across probe moves',()=>{
  const scene=new T.Scene()
  scene.fog=new T.Fog(0xffffff)
  scene.userData.sunDirection=new T.Vector3(1,1,1)
  scene.userData.graphics={name:'max'}
  const road=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:new T.Texture()}))
  road.name='asphalt'
  scene.add(new T.DirectionalLight(),road)
  const obj=car()
  const hero={obj,p:obj.position}
  let surface
  const renderer={
    domElement:new EventTarget(),extensions:{has:()=>false},coordinateSystem:T.WebGLCoordinateSystem,
    getRenderTarget:()=>null,setRenderTarget(){},
    render(local){surface=local.children.find(node=>node.material?.map===road.material.map)}
  }
  const reflect=streetReflections(renderer,scene,new T.PerspectiveCamera(),[hero])
  for(const z of [0,72]){
    hero.p.set(0,height(0,z),z)
    reflect(hero)
    const {position,uv}=surface.geometry.attributes
    const centre=(position.count-1)/2
    assert.equal(position.getY(centre),Math.fround(height(0,z)))
    close(uv.getX(centre),0)
    close(uv.getY(centre),z)
  }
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
  const a=car(0xf0a222,0,12), b=car(0x356893,0,13)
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

test('registrations follow vehicle IDs without duplicating the body mesh',()=>{
  const coupe=car(0xf0a222,0,0)
  assert.equal(coupe.userData.plate,'BAY63')
  const models=[car(0xffffff,0,3),car(0xffffff,1,1),car(0xffffff,2,2)]
  assert.notEqual(coupe.userData.cabin.geometry,models[0].userData.cabin.geometry)
  assert.notEqual(coupe.levels[1].object.geometry,models[0].levels[1].object.geometry)
  assert.equal(coupe.levels[2].object.geometry,models[0].levels[2].object.geometry)
  const plates=new Set()
  for(let id=1;id<=128;id++) {
    const variant=id%3
    const obj=car(0x346991,variant,id)
    const {plate,cabin}=obj.userData
    assert.match(plate,/^[A-Z]{3}[0-9]{3}$/)
    assert.equal(cabin.geometry,models[variant].userData.cabin.geometry)
    assert.equal(obj.levels[1].object.geometry,models[variant].levels[1].object.geometry)
    const shader={...T.ShaderLib.standard,uniforms:{}}
    cabin.material.onBeforeCompile(shader)
    assert.ok(shader.uniforms.registration.value.every(bits=>bits>0))
    plates.add(plate)
  }
  assert.equal(plates.size,128)
  assert.equal(car(0x91542f,1,1).userData.plate,models[1].userData.plate)
})

test('all three body styles retain their profiles and material batches within the vehicle budget',()=>{
  for(const variant of [0,1,2]) {
    const [near,far]=car(0xffffff,variant).levels.map(level=>level.object)
    let triangles=0, draws=0
    near.traverse(node=>{
      if(!node.isMesh)return
      assert.ok(!Array.isArray(node.material))
      draws++
      triangles+=node.geometry.index.count/3*(node.isInstancedMesh?node.count:1)
    })
    assert.ok(draws<=9)
    assert.ok(triangles<25000)
    assert.ok(far.isMesh && far.geometry.index.count/3<3000)
    const roofHeight=object=>new T.Box3().setFromObject(object,true).max.y
    const roof=roofHeight(near)
    assert.ok(Math.abs(roof-roofHeight(far))<.02)
    const [low,high]=[[1.39,1.43],[1.47,1.53],[1.62,1.68]][variant]
    assert.ok(roof>low && roof<high)
    const rearGlass=near.getObjectByName('Cabin').children.find(m=>m.material.transparent)
    const rear=new T.Box3().setFromObject(rearGlass,true).max.z
    assert.ok(Math.abs(rear-[1.50,1.66,2][variant])<.035)
  }
})

test('the Cabrillo has open windows, working doors and a consistent windshield profile at distance',()=>{
  const vehicle=car(0x55bbbb,3,78)
  const {door,seat,cabin,plate}=vehicle.userData
  assert.equal(plate,'MDN335')
  const budgets=[27000,2500,650]
  for(const [i,{object}] of vehicle.levels.entries()){
    let draws=0,triangles=0
    object.traverse(mesh=>{
      if(!mesh.isMesh)return
      draws++
      triangles+=mesh.geometry.index.count/3*(mesh.isInstancedMesh?mesh.count:1)
    })
    assert.ok(triangles<budgets[i])
    assert.ok(draws<=(i===0?8:1))
    assert.ok(Math.abs(new T.Box3().setFromObject(object,true).max.y-1.33)<.01)
  }
  for(const side of [-1,1]){
    const panel=y=>{
      vehicle.updateMatrixWorld()
      const ray=new T.Raycaster(new T.Vector3(side*1.1,y,seat(side).z),new T.Vector3(-side,0,0),0,.411)
      return ray.intersectObject(cabin)[0]?.object
    }
    const shut=panel(.49)
    assert.equal(shut.name,side<0?'Left door':'Right door')
    assert.equal(panel(1.13),undefined)
    door(side,1)
    assert.equal(panel(.49),undefined)
    door(side,0)
    assert.equal(panel(.49),shut)
  }
})
