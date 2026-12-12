import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {headlights,receiveHeadlights} from '../src/headlights.js'
import {night} from '../src/daylight.js'
import {districtWeather} from '../src/weather.js'

function shader(lib,material){
  const s={...lib,uniforms:{}}
  material?.onBeforeCompile(s)
  receiveHeadlights(s)
  return s
}
function district(t){
  t.after(()=>{night.value=0})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),player=new T.Group()
  const weather=scene.userData.weather=districtWeather('clear')
  const cars=[0,1,2].map(variant=>{
    const obj=car(0xda5a34,variant,variant,weather)
    scene.add(obj)
    obj.position.set(variant*4,0,0)
    return {p:obj.position,a:0,obj,variant,auto:variant===1?7:0}
  })
  const ground=(x,z)=>.1*x-.02*z+.0005*z*z
  const update=headlights(scene,cars,player,ground)
  return {cars,scene,weather,player,camera,ground,update}
}

test('the driver and traffic use one projected light and one shared terrain mesh',t=>{
  const {scene,camera,cars,ground,update}=district(t)
  const spill=scene.getObjectByName('Traffic lamp spill')
  const [hero,commuter,parked]=cars.map(c=>c.obj.userData.lamps)
  update(camera,0,null)
  assert.equal(spill.visible,false)
  night.value=.65
  update(camera,1,null)
  assert.equal(hero.power.value,.65)
  assert.equal(commuter.power.value,.65)
  assert.equal(parked.power.value,0)
  assert.ok(spill.visible && spill.material.depthTest && !spill.material.depthWrite)
  const {index,attributes:{position,spillCoord},drawRange}=spill.geometry
  assert.ok(drawRange.count>0 && drawRange.count<=index.count)
  let front=0,rear=0
  for(let i=0;i<drawRange.count;i++){
    const j=index.getX(i)
    const y=ground(position.getX(j),position.getZ(j))
    assert.ok(Math.abs(position.getY(j)-y-.024)<1e-5)
    if(spillCoord.getY(j)<0)rear++
    else front++
  }
  assert.ok(front && rear)
  // Tour shots hide vehicles which would cross the tracked actor.
  const count=drawRange.count
  cars[1].obj.visible=false
  update(camera,1.5,null)
  assert.equal(commuter.power.value,0)
  assert.ok(drawRange.count<count)
  camera.position.set(340,12,-30)
  update(camera,2,null)
  assert.equal(spill.visible,false)
  assert.equal(spill.geometry.drawRange.count,0)
})

test('the right signal flashes on both models until the turn finishes or the driver leaves',t=>{
  const {cars,camera,update}=district(t)
  const [,sedan]=cars
  const near=shader(T.ShaderLib.standard,sedan.obj.userData.cabin.material)
  const far=shader(T.ShaderLib.phong,sedan.obj.levels[2].object.material)
  assert.equal(near.uniforms.rightSignal,far.uniforms.rightSignal)
  const at=time=>{
    update(camera,time,null)
    return near.uniforms.rightSignal.value
  }
  assert.equal(at(0),0)
  sedan.signalling=true
  for(const light of [0,1]){
    night.value=light
    assert.equal(at(.72),1)
    assert.equal(at(1.08),0)
    assert.equal(at(1.44),1)
  }
  sedan.signalling=false
  assert.equal(at(1.44),0)
  sedan.signalling=true
  sedan.auto=0
  assert.equal(at(1.44),0)
})

test('both LODs share lamp state, shut down after parking and respond to daylight rain',t=>{
  const {cars,camera,weather,update}=district(t)
  night.value=1
  const wagon=cars[2]
  const near=shader(T.ShaderLib.standard,wagon.obj.userData.cabin.material)
  const far=shader(T.ShaderLib.phong,wagon.obj.levels[1].object.material)
  const road=shader(T.ShaderLib.lambert)
  update(camera,0,wagon)
  for(const s of [near,far]){
    assert.equal(s.uniforms.lampNight,night)
    assert.equal(s.uniforms.lampPower,wagon.obj.userData.lamps.power)
    assert.equal(s.uniforms.lampPower.value,1)
    assert.equal(s.uniforms.lampProjector,road.uniforms.lampProjector)
  }
  assert.equal(cars[0].obj.userData.lamps.power.value,0)
  update(camera,8,null)
  assert.ok(near.uniforms.lampPower.value>0 && near.uniforms.lampPower.value<1)
  update(camera,10,null)
  assert.equal(near.uniforms.lampPower.value,0)
  assert.equal(road.uniforms.lampBeam.value.x,0)
  weather.transition('rain',true)
  night.value=0
  update(camera,11,wagon)
  assert.ok(road.uniforms.lampBeam.value.x>0)
  assert.equal(cars[0].obj.userData.lamps.run.value,0)
  assert.equal(cars[0].obj.userData.lamps.local.value,0)
})

test('steering and hill pitch aim the lamps in body space while the pedestrian blocks both beams',t=>{
  const {cars,camera,player,update}=district(t)
  night.value=1
  const {obj}=cars[0],cabin=obj.userData.cabin
  obj.rotation.set(.18,.41,-.06,'YXZ')
  obj.userData.drive(.1,12,1,-9)
  const {lampBeam,lampProjector,lampWalker,lampBlocker,lampEmitter}=shader(T.ShaderLib.standard).uniforms
  player.position.copy(cabin.localToWorld(new T.Vector3(.4,0,-5)))
  cars[1].p.copy(cabin.localToWorld(new T.Vector3(.75,0,-11)))
  update(camera,1,null)
  assert.ok(lampWalker.value.distanceTo(new T.Vector3(.4,5-lampEmitter.value.z,.284))<1e-6)
  assert.ok(lampBlocker.value.y>0 && lampBlocker.value.z>.8)
  assert.ok(lampBeam.value.y>0)
  const local=player.position.clone().applyMatrix4(lampProjector.value)
  assert.ok(local.distanceTo(new T.Vector3(.4,0,-5))<1e-6)
  update(camera,2,cars[0])
  assert.equal(lampWalker.value.z,0)
})
