import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3, Group, PerspectiveCamera, Raycaster, Scene, Vector3} from 'three'
import {car} from '../src/car.js'
import {person} from '../src/person.js'
import {pedestrianCount} from '../src/pedestrian.js'
import {sitInCar} from '../src/driving.js'
import {installRoadDrivers,roadDriverId} from '../src/road-drivers.js'

function traffic(count,variant=0){
  const scene=new Scene(),camera=new PerspectiveCamera()
  const cars=Array.from({length:count},(_,i)=>{
    const obj=car(0xcb3524,variant,i+1)
    scene.add(obj)
    return {obj,p:obj.position,auto:7}
  })
  const drivers=installRoadDrivers(scene,cars)
  function render(t=0){
    drivers(camera,t)
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    for(const {obj} of cars)if(obj.autoUpdate)obj.update(camera)
  }
  return {scene,camera,cars,render,drivers}
}

const driver=c=>c.obj.getObjectByName('Road driver')
const skin=c=>driver(c).getObjectByProperty('isSkinnedMesh',true)
const jacket=obj=>obj.getObjectByName('chest').children.find(o=>o.isMesh).geometry

test('each compact driver is visible behind both windows with the same outfit on foot',()=>{
  const variants=new Set()
  for(const style of [0,1,2]){
    const {cars,render,drivers}=traffic(pedestrianCount,style)
    render(1)
    for(const [index,c] of cars.entries()){
      const id=roadDriverId(index)
      variants.add(id)
      const personInSeat=driver(c),batch=skin(c)
      assert.equal(jacket(personInSeat),jacket(person(id)))
      let draws=0
      personInSeat.traverseVisible(o=>{if(o.isMesh)draws++})
      assert.equal(draws,1)
      assert.ok(batch.visible && batch.receiveShadow && !batch.castShadow)
      assert.ok(batch.geometry.index.count/3<=1800)
      const bounds=new Box3().setFromObject(batch,true)
      assert.ok(bounds.min.x>-.75 && bounds.max.y<1.316)
      const face=personInSeat.getObjectByName('head').localToWorld(new Vector3(0,.12,-.012))
      for(const direction of [new Vector3(1,0,0),new Vector3(0,0,1)]){
        const ray=new Raycaster(face.clone().addScaledVector(direction,-3),direction)
        const hits=ray.intersectObject(c.obj.userData.cabin).filter(h=>h.object.visible)
        assert.ok(hits[0].object.material.transparent)
        assert.equal(hits.find(h=>!h.object.material.transparent).object,batch)
      }
    }
    drivers.dispose()
  }
  assert.equal(variants.size,pedestrianCount)
  assert.ok(!variants.has(0))
})

test('the seat and hands follow the suspension and inclined steering wheel on a hill',()=>{
  const {cars,render,drivers}=traffic(pedestrianCount)
  for(const c of cars){
    c.p.set(-3,12,6)
    c.obj.rotation.set(-.27,1.16,.15,'YXZ')
  }
  const palm=new Vector3(),pelvis=new Vector3()
  for(const steer of [-1,0,1]){
    for(const c of cars)c.obj.userData.drive(.9,6,steer,3)
    render(steer+2)
    for(const c of cars){
      const {cabin,seat}=c.obj.userData
      const wheel=cabin.getObjectByName('Steering wheel')
      const actor=driver(c)
      actor.getObjectByName('hips').getWorldPosition(pelvis)
      assert.ok(cabin.worldToLocal(pelvis).distanceTo(seat(-1))<1e-6)
      for(const side of [-1,1]){
        actor.getObjectByName('fore'+side).localToWorld(palm.set(0,-.337,0))
        wheel.worldToLocal(palm)
        assert.ok(Math.abs(Math.hypot(palm.x,palm.y)-.169)<.008 && Math.abs(palm.z)<.01)
      }
    }
  }
  drivers.dispose()
})

test('drivers wait at a light, look around and leave before the player occupies the seat',()=>{
  const {cars,render,drivers}=traffic(2)
  const [car,parked]=cars
  car.velocity=0
  parked.auto=0
  render(0)
  assert.equal(driver(parked),undefined)
  const head=driver(car).getObjectByName('head')
  let low=0,high=0
  for(let i=0;i<80;i++){
    render(i*.2)
    low=Math.min(low,head.rotation.y)
    high=Math.max(high,head.rotation.y)
  }
  assert.ok(high-low>.4)
  const saved=head.rotation.y
  render(2)
  render(79*.2)
  assert.equal(saved,head.rotation.y)
  const player=person()
  car.auto=0
  sitInCar(player,car,0)
  render()
  assert.equal(driver(car),undefined)
  assert.equal(player.parent,car.obj.userData.cabin)
  assert.equal(player.visible,true)
  drivers.dispose()
})

test('the cabin owns culling including LOD hysteresis, zoom and hidden scene branches',()=>{
  const {camera,scene,cars,render,drivers}=traffic(1)
  const c=cars[0]
  const group=new Group()
  scene.add(group)
  group.add(c.obj)
  for(const [z,zoom] of [[8,1],[31,1],[35,1],[30,1],[27,1],[45,2]]){
    camera.position.z=z
    camera.zoom=zoom
    render()
    assert.equal(Boolean(driver(c)),c.obj.userData.cabin.parent.visible)
  }
  group.visible=false
  render()
  assert.equal(driver(c),undefined)
  group.visible=true
  c.obj.visible=false
  render()
  assert.equal(driver(c),undefined)
  c.obj.visible=true
  render()
  assert.ok(driver(c))
  group.removeFromParent()
  render()
  assert.equal(driver(c),undefined)
  drivers.dispose()
})

test('copies share batched geometry, recycle rigs on roster changes and release GPU resources',()=>{
  const {cars,render,drivers}=traffic(2*pedestrianCount)
  render()
  const a=skin(cars[0]),b=skin(cars.at(-1))
  assert.equal(a.geometry,b.geometry)
  assert.notEqual(a.skeleton,b.skeleton)
  const first=cars[0],last=cars.at(-1)
  let geometries=0,textures=0
  a.geometry.addEventListener('dispose',()=>geometries++)
  for(const s of [a,b]){
    s.skeleton.computeBoneTexture()
    s.skeleton.boneTexture.addEventListener('dispose',()=>textures++)
  }
  cars.length=0
  render()
  assert.equal(driver(first),undefined)
  assert.equal(driver(last),undefined)
  cars.push(last)
  render()
  assert.equal(skin(last),a)
  assert.equal(textures,0)
  drivers.dispose()
  assert.equal(driver(last),undefined)
  assert.equal(textures,2)
  assert.equal(geometries,1)
})
