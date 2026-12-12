import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {createCockpit} from '../src/cockpit.js'

test('speed display and needles track absolute mph while the selector reports direction',()=>{
  const {object,update}=createCockpit()
  const panel=object.getObjectByName('Instrument panel')
  const speedometer=object.getObjectByName('Speedometer needle')
  const tachometer=object.getObjectByName('Tachometer needle')
  const shader={...T.ShaderLib.standard,uniforms:{}}
  panel.material.onBeforeCompile(shader)
  const {digits,driveMode}=shader.uniforms
  const stopped=speedometer.rotation.z,idle=tachometer.rotation.z
  assert.deepEqual([...digits.value],[0,0,0x3f])
  assert.equal(driveMode.value,4)

  const mps=42*.44704
  update(mps,0,0,1)
  const forward=speedometer.rotation.z
  assert.ok(forward<stopped)
  assert.ok(tachometer.rotation.z<idle)
  assert.deepEqual([...digits.value],[0,0x66,0x5b])
  assert.equal(driveMode.value,5)
  update(-mps,0,0,2)
  assert.equal(speedometer.rotation.z,forward)
  assert.deepEqual([...digits.value],[0,0x66,0x5b])
  assert.equal(driveMode.value,3)
  update(99.6*.44704,0,0,3)
  assert.deepEqual([...digits.value],[0x06,0x3f,0x3f])
  update(0,0,0,4)
  assert.deepEqual([...digits.value],[0,0,0x3f])
  assert.equal(speedometer.rotation.z,stopped)
})

test('the driver sees both gauges, the speed display and the mirror after switching cars',()=>{
  const {object,update}=createCockpit()
  const eye=new T.Vector3(-.4,1.16,.15)
  const mirror=object.getObjectByName('Driver mirror')
  const map=new T.Texture()
  mirror.material.map=map
  for(const variant of [0,1,2]) {
    const {cabin,drive}=car(0xf0a222,variant).userData
    cabin.add(object)
    update(0,0,variant,0)
    cabin.updateMatrixWorld()
    function firstOpaque(point) {
      const ray=new T.Raycaster(eye,point.clone().sub(eye).normalize())
      return ray.intersectObject(cabin).find(hit=>!hit.object.material.transparent)
    }
    for(const name of ['Speedometer needle','Tachometer needle','Driver mirror']){
      const part=object.getObjectByName(name)
      assert.equal(firstOpaque(part.position).object.name,name)
    }
    const display=firstOpaque(new T.Vector3(-.4,.833,-.394))
    assert.equal(display.object.name,'Instrument panel')
    const circuit=display.object.geometry.attributes.surface.getZ(display.face.a)
    assert.ok(circuit>=10 && circuit<=30,'visible face must be a speed digit')
    assert.equal(mirror.material.map,map)

    drive(1/60,10,.6,0)
    update(10,.6,variant,1/60)
    const wheel=cabin.getObjectByName('Steering wheel')
    assert.equal(object.getObjectByName('Stitched steering rim').rotation.z,wheel.rotation.z)
  }
})
