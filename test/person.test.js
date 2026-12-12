import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { person } from '../src/person.js'

const hand=(actor,side)=>actor.getObjectByName('fore'+side).localToWorld(new Vector3(0,-.337,0))

test('driver fits the coupe with hands on the wheel and feet above the floor',()=>{
  const actor=person()
  actor.position.set(-.4,-.04,.18)
  actor.userData.animate(1,0,false,false,0,1)
  actor.updateMatrixWorld()
  const hip=actor.getObjectByName('hips').getWorldPosition(new Vector3())
  assert.ok(hip.distanceTo(new Vector3(-.4,.44,.18))<1e-6)
  const head=new Box3().setFromObject(actor.getObjectByName('head'),true)
  assert.ok(head.max.y<1.36)
  for(const side of [-1,1]){
    const sole=new Box3().setFromObject(actor.getObjectByName('foot'+side),true)
    assert.ok(sole.min.y>.219 && sole.min.y<.245)
    assert.ok(hand(actor,side).distanceTo(new Vector3(-.4+.169*side,.765,-.305))<.015)
  }
})

test('both entry poses align the latch and lift the inside heel first',()=>{
  for(const side of [-1,1]){
    const actor=person()
    actor.position.set(side*1.384,.02,.79)
    actor.rotation.y=side*Math.PI/2
    actor.userData.animate(1,0,false,false,0,0,1,side)
    assert.ok(hand(actor,side).distanceTo(new Vector3(side*.949,.77,.58))<.01)
    actor.userData.animate(1.1,0,false,false,0,.2,.8,side)
    actor.updateMatrixWorld()
    const sole=s=>new Box3().setFromObject(actor.getObjectByName('foot'+s),true).min.y
    assert.ok(sole(-side)>sole(side)+.1)
    actor.userData.animate(1.2,0,false,false,0,.5,.5,side)
    actor.updateMatrixWorld()
    assert.ok(sole(-side)>.32 && sole(side)>.32)
  }
})

test('walking, running and sprinting plant each heel on flat and sloping streets',()=>{
  for(const speed of [1.8,4.8,9]) for(const grade of [-.3,0,.3]){
    const actor=person()
    const feet=[-1,1].map(side=>({joint:actor.getObjectByName('foot'+side),count:0}))
    const dt=1/120
    for(let i=0;i<240;i++){
      const time=dt*i
      actor.position.set(0,grade*time*speed,-time*speed)
      actor.userData.animate(time,speed,false,false,grade)
      if(time<.6) continue
      for(const foot of feet){
        const heel=foot.joint.localToWorld(new Vector3(0,-.086,.08))
        const clearance=heel.y+grade*heel.z
        assert.ok(clearance>-.006)
        if(clearance<1e-7 && foot.prev){
          assert.ok(heel.distanceTo(foot.prev)<.0005)
          foot.count++
        }
        foot.prev=clearance<1e-7?heel:null
      }
    }
    for(const foot of feet) assert.ok(foot.count>15)
  }
})

test('pedestrian copies retain shared geometry and skip the player texture',()=>{
  const first=person(1), second=person(1)
  let triangles=0
  first.traverse(node=>{
    if(!node.isMesh) return
    const sibling=second.getObjectByName(node.parent.name).children.find(child=>child.isMesh)
    assert.equal(node.geometry,sibling.geometry)
    assert.equal(node.material.map,null)
    triangles+=node.geometry.index.count/3
  })
  assert.ok(triangles<=2096)
})
