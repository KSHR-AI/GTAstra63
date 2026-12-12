import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {createCockpit} from '../src/cockpit.js'
import {driverCamera} from '../src/driver-camera.js'
import {night} from '../src/daylight.js'

function uniforms(mesh){
  const shader={...T.ShaderLib[mesh.material.isMeshBasicMaterial?'basic':'standard'],uniforms:{}}
  mesh.material.onBeforeCompile(shader)
  return shader.uniforms
}

test('the instrument lights and mirror follow the same night transition in each car',t=>{
  const original=night.value
  t.after(()=>{night.value=original})
  const {object,update}=createCockpit()
  const mirror=uniforms(object.getObjectByName('Driver mirror'))
  const gauge=object.getObjectByName('Instrument panel')
  const wheel=object.getObjectByName('Stitched steering rim')
  const tach=object.getObjectByName('Tachometer needle')
  const speed=object.getObjectByName('Speedometer needle')
  for(const variant of [0,1,2]){
    update(0,0,variant,0)
    const material=gauge.material
    const {cabNight,needleAxes,wheelUp}=uniforms(gauge)
    assert.equal(cabNight,night)
    assert.equal(mirror.cabNight,cabNight)
    for(const level of [0,.3,1,.52,0]){
      night.value=level
      update(20*level,.7,variant,1)
      assert.equal(gauge.material,material)
      if(level>0){
        // The reflected needles and inner-rim highlight must line up when
        // steering or changing gears, without a second layer of geometry.
        for(const [axis,hand] of [[0,tach],[2,speed]]){
          assert.equal(needleAxes.value.getComponent(axis),-Math.sin(hand.rotation.z))
          assert.equal(needleAxes.value.getComponent(axis+1),Math.cos(hand.rotation.z))
        }
        assert.equal(wheelUp.value.x,Math.sin(wheel.rotation.z))
        assert.equal(wheelUp.value.y,Math.cos(wheel.rotation.z))
      }
    }
  }
})

test('rain and rim share the passing lamp in cabin coordinates, even after turning around',t=>{
  const original=night.value
  t.after(()=>{night.value=original})
  night.value=1
  const player=new T.Group(),head=new T.Group()
  head.name='head'
  player.add(head)
  const weather={rain:{value:1},time:{value:4}}
  const view=driverCamera(new T.PerspectiveCamera(),player,{reset(){}},weather)
  const ride={obj:car(0xffb351,2),variant:2,a:0}
  const state={ride,inside:true,speed:0,time:4,steering:0,yaw:0,pitch:.15}
  const cabin=ride.obj.userData.cabin
  ride.obj.position.set(-4,0,21)
  view.follow(state)
  const {roadLight}=uniforms(cabin.getObjectByName('Instrument panel'))
  const {uniforms:glass}=cabin.getObjectByName('Rain beads').material
  assert.equal(glass.cabNight,night)
  assert.equal(glass.roadLight.value,roadLight.value)
  const before=roadLight.value.clone()
  assert.ok(before.z>.7&&before.x<0)
  ride.obj.rotation.y=Math.PI
  view.follow(state)
  assert.ok(Math.abs(roadLight.value.x+before.x)<1e-6)
  assert.equal(roadLight.value.z,before.z)
  ride.obj.position.set(30,0,30)
  view.follow(state)
  assert.ok(roadLight.value.z<.02)
  const arms=uniforms(cabin.getObjectByName('Wiper arms'))
  assert.equal(arms.roadLight,glass.roadLight)
  night.value=0
  view.follow(state)
  assert.equal(arms.cabNight.value,0)
  assert.equal(glass.cabNight.value,0)
})
