import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {createCockpit} from '../src/cockpit.js'
import {driverCamera} from '../src/driver-camera.js'
import {engineRPM,nextGear} from '../src/vehicle-audio.js'

function uniforms(panel){
  const shader={...T.ShaderLib.standard,uniforms:{}}
  panel.material.onBeforeCompile(shader)
  return shader.uniforms
}

test('estate trim reuses the five original draw slots and restores the coupe on exit',()=>{
  const {object,update}=createCockpit()
  const panel=object.getObjectByName('Instrument panel')
  const wheel=object.getObjectByName('Stitched steering rim')
  const original=[panel.geometry,wheel.geometry,panel.material]
  const parts=[...object.children]
  assert.equal(parts.length,5)
  update(0,0,2,0)
  const estate=[panel.geometry,wheel.geometry,panel.material]
  estate.forEach((item,i)=>assert.notEqual(item,original[i]))
  assert.equal(panel.material.defines.ASTRA_ESTATE,1)
  for(const mesh of [panel,wheel]){
    const {position,color,surface}=mesh.geometry.attributes
    assert.equal(position.count,surface.count)
    assert.equal(position.count,color.count)
    assert.ok(position.array.every(Number.isFinite))
  }
  for(const variant of [0,2,1,2]){
    update(5,0,variant,1)
    const expected=variant===2?estate:original
    assert.equal(panel.geometry,expected[0])
    assert.equal(wheel.geometry,expected[1])
    assert.equal(panel.material,expected[2])
    assert.equal(object.children.length,5)
    parts.forEach((mesh,i)=>assert.equal(object.children[i],mesh))
  }
})

test('the grade slider and scale are visible and follow the axle plane independently of cabin dive',()=>{
  const player=new T.Group(),head=new T.Group()
  head.name='head'
  player.add(head)
  const camera=new T.PerspectiveCamera()
  const view=driverCamera(camera,player,{reset(){}})
  const ride={obj:car(undefined,2),variant:2,a:0}
  const {cabin}=ride.obj.userData
  cabin.rotation.x=.018
  for(const slope of [.14,-.18,.42,-.35,0]){
    ride.obj.rotation.x=Math.atan(slope)
    view.follow({inside:true,ride,time:1,speed:5,yaw:0,pitch:.16,steering:0})
    const panel=cabin.getObjectByName('Instrument panel')
    const {grade}=uniforms(panel)
    const expected=T.MathUtils.clamp(slope,-.30,.30)
    assert.ok(Math.abs(grade.value-expected)<1e-6)
  }
  ride.obj.updateMatrixWorld()
  const frame=new T.Matrix4().makeRotationX(-.32).setPosition(.009,.734,-.412)
  for(const x of [-.09,0,.09]){
    const point=cabin.localToWorld(new T.Vector3(x,.065,x===0 ? .021 : .018).applyMatrix4(frame))
    const ray=new T.Raycaster(camera.position,point.clone().sub(camera.position).normalize())
    const hit=ray.intersectObject(cabin).find(h=>!h.object.material.transparent)
    assert.equal(hit.object.name,'Instrument panel')
    assert.ok(hit.point.distanceTo(point)<.0001)
    const circuit=hit.object.geometry.attributes.surface.getZ(hit.face.a)
    if(x===0)assert.equal(circuit,-4)
    else assert.ok(circuit>0,'lit end mark')
  }
})

test('estate tachometer uses the engine shift points and five-thousand RPM face',()=>{
  const {object,update}=createCockpit()
  const needle=object.getObjectByName('Tachometer needle')
  const {driveMode,digits}=uniforms(object.getObjectByName('Instrument panel'))
  let gear=0
  for(const speed of [0,6,8,6,4,-4]){
    update(speed,0,2,1)
    gear=nextGear(2,speed,gear)
    const rpm=engineRPM(2,speed,gear,1)
    const angle=(1.23-1.46*rpm/5000)*Math.PI-Math.PI/2
    assert.ok(Math.abs(needle.rotation.z-angle)<1e-6)
  }
  assert.equal(driveMode.value,3)
  assert.deepEqual([...digits.value],[0,0,0x6f])
})
