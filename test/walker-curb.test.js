import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {person} from '../src/person.js'
import {ground} from '../src/world.js'
import {poseWalker} from '../src/walker-pose.js'

test('walking and running over a curb keep hip travel continuous and shoes clear',()=>{
  const dt=1/60,point=new Vector3()
  for(const speed of [1.48,4.9])for(const direction of [-1,1])for(const id of [1,5,6]){
    const obj=person(id),p=obj.position
    obj.userData.ground=ground
    const walker={obj,p,stun:0,panic:speed>2?1:0}
    const hips=obj.getObjectByName('hips')
    const feet=[-1,1].map(side=>obj.getObjectByName('foot'+side))
    const dx=direction*.86*speed*dt,dz=-.51*speed*dt
    let previous,contacts=0
    for(let tick=0;tick<4/Math.abs(dx);tick++){
      p.set(8-2*direction+tick*dx,0,32+tick*dz)
      p.y=ground(p.x,p.z)+.02
      const root=p.y
      poseWalker(walker,dt,tick*dt,dx,dz,0,0,16)
      assert.equal(p.y,root)
      const y=hips.getWorldPosition(point).y
      if(Math.abs(p.x-8)<.7){
        assert.ok(Math.abs(y-previous)<.05)
        let gap=Infinity
        for(const foot of feet){
          foot.localToWorld(point.set(0,-.086,-.05))
          gap=Math.min(gap,point.y-ground(point.x,point.z))
        }
        assert.ok(gap>-.005)
        if(gap<.012)contacts++
      }
      previous=y
    }
    assert.ok(contacts>4)
  }
})
