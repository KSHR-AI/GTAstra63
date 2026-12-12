import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Matrix4,Scene,Vector3} from 'three'
import {bay} from '../src/bay.js'
import {cableHeight} from '../src/bay-lights.js'

const scene=new Scene()
bay(scene)
const span=scene.getObjectByName('Suspension bridge')

test('the steelwork remains one opaque instanced batch under the original budget',()=>{
  assert.ok(span.isInstancedMesh)
  assert.equal(span.children.length,0)
  assert.equal(span.material.transparent,false)
  assert.ok(span.count*span.geometry.index.count/3<=14376)
  const {position,normal,color}=span.geometry.attributes
  assert.equal(color.count,position.count)
  for(let i=0;i<color.count;i++){
    if(normal.getY(i)>0)assert.ok(color.getX(i)>1)
    if(normal.getY(i)<0)assert.ok(color.getX(i)<.6)
  }
})

test('hangers touch both chords and no steel or concrete crosses the traffic envelope',()=>{
  span.geometry.computeBoundingBox()
  const unit=span.geometry.boundingBox
  const lanes=new Box3(new Vector3(-388,46,-9.75),new Vector3(388,54,9.75))
  const local=new Vector3()
  const members=[]
  for(let i=0;i<span.count;i++){
    const matrix=new Matrix4()
    span.getMatrixAt(i,matrix)
    assert.ok(matrix.determinant()>0)
    assert.ok(!lanes.intersectsBox(unit.clone().applyMatrix4(matrix)))
    members.push(matrix.invert())
  }
  function count(x,y,z){
    return members.filter(inv=>unit.containsPoint(local.set(x,y,z).applyMatrix4(inv))).length
  }
  for(const z of [-14,14])for(let x=-344;x<=344;x+=8){
    const top=cableHeight(x)
    assert.ok(count(x,top,z)>0,'continuity of the main cable')
    if(Math.abs(x)===160)continue
    assert.ok(count(x,top-.04,z)>=2,'cable and hanger meet at '+x)
    assert.ok(count(x,(44+top)/2,z)>0,'continuous hanger at '+x)
    assert.ok(count(x,44.04,z)>=2,'deck and hanger meet at '+x)
  }
})
