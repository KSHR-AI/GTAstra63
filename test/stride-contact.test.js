import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { person } from '../src/person.js'

const sole=foot=>foot.localToWorld(new Vector3(0,-.086,-.05))

test('the lead shoe holds through push-off at different rates, speeds and grades',()=>{
  for(const grade of [-.3,0,.3])for(const hz of [30,60,120])for(const speed of [1.8,4.8,9]){
    const player=person()
    const ground=(x,z)=>.09*x-grade*z
    player.userData.ground=ground
    const foot=player.getObjectByName('foot1')
    player.position.y=.02
    player.userData.animate(0,0,false,false,grade)
    const contact=sole(foot)
    // At sprint speed the first contact ends after about 45 cm of travel.
    for(let i=1;i*speed/hz<.445;i++){
      player.position.z=-i*speed/hz
      player.position.y=ground(0,player.position.z)+.02
      player.userData.animate(i/hz,speed,false,false,grade)
      assert.ok(sole(foot).distanceTo(contact)<.001)
    }
  }
})

test('both feet can lead at a stop, then support the next departure',()=>{
  for(const speed of [1.8,4.8,9])for(const count of [15,30]){
    const player=person()
    const feet=[-1,1].map(side=>player.getObjectByName('foot'+side))
    const lead=()=>feet[0].getWorldPosition(new Vector3()).z<feet[1].getWorldPosition(new Vector3()).z?0:1
    for(let i=0;i<=count;i++){
      player.position.z-=speed/60
      player.userData.animate(i/60,speed)
    }
    const front=lead()
    for(let i=1;i<=32;i++)player.userData.animate((count+i)/60)
    assert.equal(lead(),front)
    for(const foot of feet)assert.ok(Math.abs(sole(foot).y)<.001)
    const contact=sole(feet[front])
    for(let i=1;i<=5;i++){
      player.position.z-=.08
      player.userData.animate((count+32+i)/60,4.8)
      assert.ok(sole(feet[front]).distanceTo(contact)<.001)
    }
  }
})

test('a slow analogue push-off retains support until the actual swing',()=>{
  const player=person()
  player.userData.animate(.1)
  const foot=player.getObjectByName('foot1')
  const contact=sole(foot)
  for(let i=1;i<=72;i++){
    player.position.z-=.22/60
    player.userData.animate(.1+i/60,.22)
    assert.ok(sole(foot).distanceTo(contact)<.001)
  }
})
