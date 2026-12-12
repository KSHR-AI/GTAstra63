import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {cafeEquipment} from '../src/cafe-equipment.js'

const kit=cafeKit()
cafeEquipment(kit)
const equipment=kit.finish()
equipment.updateMatrixWorld()

test('the espresso station stays on the marble and fits the two shared café batches',()=>{
  const bounds=new T.Box3().setFromObject(equipment,true)
  assert.ok(Math.abs(bounds.min.y-1.05)<1e-6)
  assert.ok(bounds.min.x>=-3.30 && bounds.max.x<=-.95)
  assert.ok(bounds.min.z>=-5.95 && bounds.max.z<=-4.93)
  assert.equal(equipment.children.length,2)
  let triangles=0
  const v=new T.Vector3()
  for(const mesh of equipment.children){
    const {index,attributes:{position,normal,finish}}=mesh.geometry
    assert.equal(position.count,normal.count)
    assert.equal(position.count,finish.count)
    triangles+=index.count/3
    for(let i=0;i<position.count;i++){
      assert.ok(Number.isFinite(v.fromBufferAttribute(position,i).lengthSq()))
      assert.ok(Math.abs(v.fromBufferAttribute(normal,i).lengthSq()-1)<1e-5)
    }
  }
  assert.ok(triangles<23000)
})

test('the pressure dial faces the customer and both prepared drinks are clear of the grinders',()=>{
  const dial=new T.Raycaster(new T.Vector3(-2.442,1.457,-4.93),new T.Vector3(0,0,-1))
  const [hit]=dial.intersectObject(equipment)
  assert.ok(hit.point.z>-5.38 && hit.point.z< -5.35)
  assert.ok(hit.object.geometry.attributes.finish.getY(hit.face.a)>.7)
  for(const [x,z] of [[-1.547,-5.184],[-1.181,-5.12]]){
    const top=new T.Raycaster(new T.Vector3(x,2.2,z),new T.Vector3(0,-1,0))
    const [drink]=top.intersectObject(equipment)
    assert.ok(drink.point.y>1.15 && drink.point.y<1.16)
  }
})
