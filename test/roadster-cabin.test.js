import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {seat} from '../src/car-model.js'
import {createCockpit} from '../src/cockpit.js'
import {engineRPM} from '../src/vehicle-audio.js'

function opaque(cabin,origin,target){
  const ray=new T.Raycaster(origin,target.clone().sub(origin).normalize())
  return ray.intersectObject(cabin).find(hit=>!hit.object.material.transparent)
}

test('Cabrillo gauges, speed digits and live mirror clear the low screen frame and wheel',()=>{
  const {cabin}=car(undefined,3).userData
  const {object,update}=createCockpit()
  cabin.add(object)
  update(10,0,3,1)
  cabin.updateMatrixWorld()
  const eye=new T.Vector3(-.4,1.16,.15)
  for(const name of ['Speedometer needle','Tachometer needle','Driver mirror']){
    const part=object.getObjectByName(name)
    assert.equal(opaque(cabin,eye,part.position).object,part)
  }
  const digit=opaque(cabin,eye,new T.Vector3(-.4,.833,-.394))
  assert.equal(digit.object.name,'Instrument panel')
  const circuit=digit.object.geometry.attributes.surface.getZ(digit.face.a)
  assert.ok(circuit>=10 && circuit<=30)
  const wheel=object.getObjectByName('Stitched steering rim')
  for(const s of [-1,1]){
    const point=wheel.localToWorld(new T.Vector3(s*.094,0,.01))
    assert.equal(opaque(cabin,eye,point).object,wheel)
  }
  const rpm=engineRPM(3,10,0,1)
  assert.ok(Math.abs(object.getObjectByName('Tachometer needle').rotation.z-
    ((1.23-1.46*rpm/8000)*Math.PI-Math.PI/2))<1e-6)
})

test('Cabrillo retains its own cached trim across changes of car and shares the live mirror',()=>{
  const {object,update}=createCockpit()
  const panel=object.getObjectByName('Instrument panel')
  const wheel=object.getObjectByName('Stitched steering rim')
  const mirror=object.getObjectByName('Driver mirror')
  const standard=[panel.geometry,wheel.geometry]
  update(0,0,3,0)
  const dash=panel.geometry,rim=wheel.geometry
  assert.notEqual(dash,standard[0])
  assert.notEqual(rim,standard[1])
  const shader={...T.ShaderLib.standard,uniforms:{}}
  panel.material.onBeforeCompile(shader)
  const {accent}=shader.uniforms
  assert.ok(accent.value.r>accent.value.g && accent.value.g>accent.value.b)
  for(const variant of [2,1,3,0,3]){
    update(0,0,variant,0)
    if(variant===3){
      assert.equal(panel.geometry,dash)
      assert.equal(wheel.geometry,rim)
    }else if(variant!==2){
      assert.equal(panel.geometry,standard[0])
      assert.equal(wheel.geometry,standard[1])
    }
    assert.equal(object.getObjectByName('Driver mirror'),mirror)
    assert.equal(object.children.length,5)
    assert.ok(object.children.reduce((n,m)=>n+m.geometry.index.count/3,0)<14000)
  }
})

test('Cabrillo cushions land below the hip points and its door pulls travel with the hinges',()=>{
  const {cabin,door}=car(undefined,3).userData
  cabin.updateMatrixWorld()
  for(const s of [-1,1]){
    const {x,y,z}=seat(s)
    const cushion=opaque(cabin,new T.Vector3(x,y,z),new T.Vector3(x,0,z))
    assert.ok(cushion.distance>.045 && cushion.distance<.09)
    const origin=new T.Vector3(s*.62,.746,-.29),target=new T.Vector3(s*.734,.746,-.29)
    const handle=opaque(cabin,origin,target)
    assert.equal(handle.object.name,s<0?'Left door':'Right door')
    assert.ok(handle.point.distanceTo(target)<.012)
    door(s,1)
    cabin.updateMatrixWorld()
    const open=opaque(cabin,origin,target)
    assert.ok(!open || open.distance>handle.distance+.25)
    door(s,0)
    cabin.updateMatrixWorld()
  }
})

test('the ST lamp and twenty audio bands share the instrument panel and turn off on exit',()=>{
  const {object,update}=createCockpit()
  const panel=object.getObjectByName('Instrument panel')
  const values=new Float32Array(20).fill(.5)
  update(0,0,3,0,0,values)
  const shader={...T.ShaderLib.standard,uniforms:{}}
  panel.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.radioOn.value,true)
  assert.equal(shader.uniforms.spectrum.value,values)
  const {surface,position}=panel.geometry.attributes
  const bands=new Array(20).fill(0)
  for(let i=0;i<surface.count;i++){
    const id=surface.getZ(i)
    if(id>=32 && position.getY(i)>.719)bands[id-32]++
  }
  assert.deepEqual(bands,new Array(20).fill(2))
  update(0,0,0,1)
  assert.equal(shader.uniforms.radioOn.value,false)
})
