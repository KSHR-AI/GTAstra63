import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {createCockpit} from '../src/cockpit.js'
import {engineRPM} from '../src/vehicle-audio.js'

function instruments(){
  const {object,update}=createCockpit()
  const panel=object.getObjectByName('Instrument panel')
  const wheel=object.getObjectByName('Stitched steering rim')
  const tach=object.getObjectByName('Tachometer needle')
  const shader={...T.ShaderLib.standard,uniforms:{}}
  panel.material.onBeforeCompile(shader)
  return {object,update,panel,wheel,tach,...shader.uniforms}
}

test('Alta displays the tachometer gear through shifts and hides it in neutral and reverse',()=>{
  const {update,tach,driveMode,gearSegments}=instruments()
  const masks=[0x06,0x5b,0x4f,0x66]
  for(const [speed,gear] of [[.1,0],[9.99,0],[10,1],[19,2],[31,3],[30,3],
    [29,2],[18,2],[17,1],[9,1],[8,0]]){
    update(speed,.6,0,2)
    assert.equal(driveMode.value,5)
    assert.equal(gearSegments.value,masks[gear])
    const rpm=engineRPM(0,speed,gear,2)
    assert.ok(Math.abs(tach.rotation.z-Math.PI*(.73-1.46*rpm/8000))<1e-6)
  }
  for(const [speed,mode] of [[.09,4],[0,4],[-.1,3],[-12,3]]){
    update(speed,0,0,2)
    assert.equal(driveMode.value,mode)
    assert.equal(gearSegments.value,0)
  }
})

function eachTriangle(mesh,visit){
  const {index,attributes:{surface},drawRange:{start,count}}=mesh.geometry
  for(let i=start;i<Math.min(index.count,start+count);i+=3){
    const a=index.getX(i)
    visit(surface.getZ(a),a,index.getX(i+1),index.getX(i+2))
  }
}

test('changing vehicles selects one set of fittings without rebuilding or leaking Alta circuits',()=>{
  const {object,update,panel,wheel,gearSegments}=instruments()
  const shared=[panel.geometry,wheel.geometry]
  const indices=shared.map(g=>g.index)
  for(const variant of [0,1,0,2,1,3,0]){
    update(20,0,variant,1)
    assert.equal(object.children.length,5)
    const lamps=new Set()
    eachTriangle(panel,id=>{if(id>=52)lamps.add(id)})
    assert.deepEqual([...lamps].sort(),variant===0?[52,53,54,55,56,57,58]:[])
    assert.equal(gearSegments.value,variant===0?0x4f:0)
    if(variant>1)continue
    for(const [i,mesh] of [panel,wheel].entries()){
      const g=mesh.geometry
      assert.equal(g,shared[i])
      assert.equal(g.index,indices[i])
      assert.equal(g.index.version,0)
      const {start,count}=g.drawRange
      assert.equal(start%3,0)
      assert.equal(count%3,0)
      assert.equal(start===0,variant===0)
      assert.equal(start+count===g.index.count,variant===1)
    }
  }
})

test('the column and straight wheel clear all seven gear segments at the driver eye',()=>{
  const {object,panel}=instruments()
  const {cabin}=car(0xe9b731,0).userData
  cabin.add(object)
  cabin.updateMatrixWorld()
  const eye=new T.Vector3(-.4,1.16,.15)
  const position=panel.geometry.attributes.position
  const seen=new Set()
  eachTriangle(panel,(id,a,b,c)=>{
    if(id<52||seen.has(id))return
    const target=new T.Vector3()
    for(const i of [a,b,c])target.add(new T.Vector3().fromBufferAttribute(position,i))
    target.divideScalar(3)
    const ray=new T.Raycaster(eye,target.clone().sub(eye).normalize())
    const hit=ray.intersectObject(cabin).find(h=>!h.object.material.transparent)
    assert.equal(hit.object.name,panel.name)
    assert.equal(panel.geometry.attributes.surface.getZ(hit.face.a),id)
    assert.ok(hit.point.distanceTo(target)<1e-6)
    seen.add(id)
  })
  assert.equal(seen.size,7)
})
