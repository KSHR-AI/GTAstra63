import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {createCockpit} from '../src/cockpit.js'

test('each door carries its upper trim through entry and exit without moving the dash',()=>{
  const {object,update}=createCockpit()
  const panel=object.getObjectByName('Instrument panel')
  for(const variant of [0,2,1,3,0]){
    const {cabin,door}=car(0xf0a222,variant).userData
    cabin.add(object)
    const refresh=()=>update(0,0,variant,0)
    refresh()
    const {position,normal}=panel.geometry.attributes
    const rest=position.array.slice(),normals=normal.array.slice()
    const sides=[-1,1].map(s=>{
      const hinge=cabin.getObjectByName(s<0?'Left door':'Right door')
      const probes=[]
      for(let i=0;i<position.count;i++){
        const p=new T.Vector3().fromBufferAttribute(position,i)
        // Rear ends of the padded return, belt line and estate veneer.
        if(p.x*s>.73 && p.z>.09 && p.y>.7)probes.push({i,p,n:new T.Vector3().fromBufferAttribute(normal,i)})
      }
      if(variant!==3)assert.ok(probes.length)
      return {hinge,probes}
    })
    for(const side of [-1,1]){
      for(const open of [.35,1,.8,.2,0]){
        door(side,open)
        refresh()
        for(let i=0;i<rest.length;i+=3){
          if(Math.abs(rest[i])>=.7)continue
          if(position.array[i]!==rest[i]||position.array[i+1]!==rest[i+1]||position.array[i+2]!==rest[i+2])
            assert.fail('the dashboard moved with the door')
        }
        for(const {hinge,probes} of sides)for(const {i,p,n} of probes){
          const expected=p.clone().sub(hinge.position).applyQuaternion(hinge.quaternion).add(hinge.position)
          const actual=new T.Vector3().fromBufferAttribute(position,i)
          assert.ok(actual.distanceTo(expected)<1e-6,`variant ${variant}, side ${side}, opening ${open}`)
          assert.ok(new T.Vector3().fromBufferAttribute(normal,i).distanceTo(n.clone().applyQuaternion(hinge.quaternion))<1e-6)
        }
        const version=position.version
        refresh()
        assert.equal(position.version,version)
      }
      assert.deepEqual(position.array,rest)
      assert.deepEqual(normal.array,normals)
    }
    // Leave the car mid-swing. The next closed cabin must reset its cached
    // panel, even if the two variants share one set of instruments.
    door(-1,1)
    refresh()
    const next=variant<2?1-variant:variant
    car(0xf0a222,next).userData.cabin.add(object)
    update(0,0,next,0)
    assert.equal(panel.geometry.attributes.position,position)
    assert.deepEqual(position.array,rest)
  }
})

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
