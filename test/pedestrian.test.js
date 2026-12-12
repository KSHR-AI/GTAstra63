import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { person } from '../src/person.js'
import { poseWalker } from '../src/walker-pose.js'
import { ground } from '../src/world.js'

const mesh=(actor,name)=>actor.getObjectByName(name).children.find(o=>o.isMesh)

function budget(actor){
  let triangles=0,draws=0
  actor.traverseVisible(o=>{
    if(!o.isMesh)return
    draws++
    triangles+=o.geometry.index.count/3
    assert.equal(o.material.map,null)
    for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  })
  assert.equal(draws,13)
  return triangles
}

test('close walkers share geometry without changing other pedestrians or the coach model',()=>{
  for(let id=1;id<=6;id++){
    const first=person(id),second=person(id)
    const compact=mesh(first,'head').geometry
    assert.ok(budget(first)<=2000)
    first.userData.setRange(15**2)
    const detailed=mesh(first,'head').geometry
    assert.notEqual(compact,detailed)
    assert.equal(mesh(second,'head').geometry,compact)
    assert.ok(budget(first)<=7500)
    second.userData.setRange(9**2)
    assert.equal(mesh(second,'head').geometry,detailed)
    const fore=mesh(first,'fore-1')
    const grip=fore.geometry.morphAttributes.position[0]
    assert.equal(grip.count,fore.geometry.attributes.position.count)
    assert.ok(grip.array.every(Number.isFinite))
    assert.notDeepEqual(grip.array,fore.geometry.attributes.position.array)
    assert.notEqual(fore.morphTargetInfluences,mesh(second,'fore-1').morphTargetInfluences)
    first.userData.setRange(18**2)
    assert.equal(mesh(first,'head').geometry,detailed)
    first.userData.setRange(20**2)
    assert.equal(mesh(first,'head').geometry,compact)
    assert.equal(fore.morphTargetInfluences,undefined)
  }
})

test('detail switches preserve gait, arm phase and foot contacts',()=>{
  const actors=[person(4),person(4)].map(obj=>({p:obj.position.set(10.4,0,25),obj,stun:0}))
  const dt=1/60
  let low=1,high=0
  for(let i=0;i<210;i++){
    const dz=i>155?0:-1.42*dt
    for(const n of actors){
      n.p.z+=dz
      n.p.y=ground(n.p.x,n.p.z)+.02
      const range=n===actors[0] && i>60 && i<110?21:4
      poseWalker(n,dt,i*dt,0,dz,0,0,range**2)
    }
    const [a,b]=actors.map(n=>n.obj)
    for(const name of ['head','fore-1','foot1','foot-1']){
      const point=o=>o.getObjectByName(name).getWorldPosition(new Vector3())
      assert.ok(point(a).distanceTo(point(b))<1e-7)
    }
    const flex=mesh(b,'fore-1').morphTargetInfluences[0]
    low=Math.min(low,flex)
    high=Math.max(high,flex)
  }
  assert.ok(low>=0 && high<=1 && high-low>.22)
})

test('the loaded heel holds its world position at every pedestrian scale',()=>{
  const dt=1/60
  for(let id=1;id<=6;id++){
    const obj=person(id),p=obj.position.set(3,.17,-315)
    const actor={obj,p,stun:0}
    const feet=[-1,1].map(s=>({node:obj.getObjectByName('foot'+s),frames:0}))
    for(let i=0;i<150;i++){
      const dz=-1.48*dt
      p.z+=dz
      poseWalker(actor,dt,i*dt,0,dz,0,0,9)
      if(i<30)continue
      for(const foot of feet){
        const heel=foot.node.localToWorld(new Vector3(0,-.086,.08))
        const loaded=Math.abs(heel.y-.154)<1e-6
        if(loaded && foot.last){
          assert.ok(foot.last.distanceTo(heel)<.001)
          foot.frames++
        }
        foot.last=loaded?heel:null
      }
    }
    for(const foot of feet)assert.ok(foot.frames>30)
  }
})
