import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Scene, Vector3} from 'three'
import {drizzle} from '../src/drizzle.js'
import {ground,wall} from '../src/world.js'
import {axle,track} from '../src/car-model.js'

function setup(cars=[]){
  const scene=new Scene(),camera=new PerspectiveCamera(45,16/9,.06,2000)
  camera.position.set(-1.6,ground(-1.6,74)+1.4,74)
  const weather=scene.userData.weather={rain:{value:1},wet:{value:1}}
  const update=drizzle(scene,cars)
  const [rain,splash,spray]=scene.children
  return {scene,camera,weather,update,rain,splash,spray}
}

test('dry weather, reduced motion and Air use the same depth-tested rain batches',()=>{
  const car={p:new Vector3(3,51,69),a:.24}
  const {scene,camera,weather,update,rain,splash,spray}=setup([car])
  const drive={ride:car,speed:18,inside:true}
  update(camera,1,drive)
  const counts=scene.children.map(mesh=>mesh.geometry.instanceCount)
  assert.equal(scene.children.length,3)
  for(const mesh of scene.children){
    assert.ok(mesh.visible&&mesh.material.depthTest&&!mesh.material.depthWrite)
    assert.equal(mesh.geometry.index.count,6)
  }
  assert.ok(rain.material.uniforms.cabin.value.distanceTo({x:car.p.x,y:car.p.z})<1e-6)
  assert.ok(rain.material.uniforms.eyeGap.value>2.7)
  scene.userData.graphics={name:'air'}
  update(camera,2,drive)
  assert.deepEqual(scene.children.map(m=>2*m.geometry.instanceCount),counts)
  update(camera,3,{...drive,reduced:true})
  assert.ok(rain.visible&&!splash.visible&&!spray.visible)
  assert.ok(rain.material.uniforms.strength.value<.5)
  weather.rain.value=0
  update(camera,4,drive)
  assert.ok(!rain.visible&&!splash.visible&&spray.visible)
  weather.wet.value=0
  update(camera,5,drive)
  assert.ok(scene.children.every(m=>!m.visible))
})

test('impacts follow grade and curb, with no repositioning in the visible zone',()=>{
  const {camera,update,splash}=setup()
  const foot=splash.geometry.attributes.foot
  update(camera,1)
  const first=foot.array.slice(),initial=foot.version
  update(camera,1.5)
  assert.equal(foot.version,initial)
  camera.position.x=-.99
  update(camera,2)
  assert.ok(foot.version>initial)
  for(let i=0;i<foot.count;i++){
    const x=foot.getX(i),z=foot.getZ(i)
    assert.ok(Math.abs(foot.getY(i)-(wall(x,z)?-100:ground(x,z)+.015))<1e-5)
    if(Math.abs(x-camera.position.x)<12)assert.equal(first[3*i],x)
  }
  camera.position.set(6,2,-344)
  update(camera,4)
  for(let i=0;i<foot.count;i++)assert.equal(foot.getY(i)<0,Math.abs(foot.getX(i))>7.3)
  camera.position.set(-1.6,54,74)
  update(camera,1)
  assert.deepEqual(foot.array,first)
})

test('spray follows the trailing axle, including reverse, and ignores idle or parked cars',()=>{
  const ride={p:new Vector3(3,51,68),a:0}
  const passing={p:new Vector3(-3,50,61),a:Math.PI,auto:9,velocity:0}
  const parked={p:new Vector3(5,50,61),a:0,auto:0,velocity:10}
  const {camera,update,spray}=setup([ride,passing,parked])
  const {origin,trail,perCar,contactY}=spray.material.uniforms
  update(camera,0,{ride,speed:0})
  assert.equal(spray.visible,false)
  for(const speed of [18,-6]){
    update(camera,1,{ride,speed})
    assert.equal(spray.geometry.instanceCount,perCar.value)
    const z=68+Math.sign(speed)*axle
    assert.equal(origin.value[0].y,z)
    assert.equal(Math.sign(trail.value[0].y),Math.sign(speed))
    assert.equal(contactY.value[0].x,ground(3-track,z))
    assert.equal(contactY.value[0].y,ground(3+track,z))
  }
  passing.velocity=6
  update(camera,2,{ride,speed:18})
  assert.equal(spray.geometry.instanceCount,2*perCar.value)
  assert.ok(trail.value[1].y<0)
})

test('only four nearby cars throw spray and a film of fog moisture is insufficient',()=>{
  const cars=[1,2,3,4,5,6].map(x=>({p:new Vector3(x,51,70),a:0,velocity:8,auto:9})).reverse()
  const {camera,update,spray,weather}=setup(cars)
  update(camera,0)
  const {origin,perCar}=spray.material.uniforms
  assert.equal(spray.geometry.instanceCount,4*perCar.value)
  assert.deepEqual(origin.value.map(v=>v.x),[1,2,3,4])
  weather.rain.value=0
  weather.wet.value=.36
  update(camera,1)
  assert.equal(spray.visible,false)
})
