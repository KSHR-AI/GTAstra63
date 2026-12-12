import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Scene,Vector3} from 'three'
import {pumpHouse} from '../src/south-ridge.js'
import {waterworks} from '../src/waterworks.js'
import {ground} from '../src/world.js'

const scene=new Scene()
waterworks(scene)
scene.updateMatrixWorld()
const hall=scene.getObjectByName('Juniper Waterworks')

test('the complete hall fits the former shadow caster in one draw',()=>{
  assert.equal(scene.children.length,1)
  assert.ok(hall.castShadow && hall.receiveShadow)
  assert.equal(hall.geometry.groups.length,0)
  assert.ok(hall.geometry.index.count/3<=324)
  assert.equal(hall.material.isMeshStandardMaterial,true)
})

test('the staff entrance and service bays return inside the collision line',()=>{
  const {front,left,right}=pumpHouse
  const mid=(left+right)/2
  function hit(x,h){
    const eye=new Vector3(x,ground(x,front)+h,front-2)
    return new Raycaster(eye,new Vector3(0,0,1)).intersectObject(hall)[0].point.z-front
  }
  for(const u of [-4.1,0,4.1]){
    assert.ok(Math.abs(hit(mid+u,1.6)-.48)<.001)
    assert.ok(Math.abs(hit(mid+u+1.8,2))<.001)
  }
  const pull=hit(mid+.148,1.05)
  assert.ok(pull>0 && pull<hit(mid,1.05)-.1)
})

test('the apron and drains stay flush with the walkable crossfall',()=>{
  const {left,right,front}=pumpHouse
  for(let x=left+8;x<=right-8;x+=.5)for(const z of [front-2.4,front-.8,front-.1]){
    const y=ground(x,z)
    const ray=new Raycaster(new Vector3(x,y+1,z),new Vector3(0,-1,0))
    const offset=ray.intersectObject(hall)[0].point.y-y
    assert.ok(offset>0 && offset<.02)
  }
})
