import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {followCamera} from '../src/follow-camera.js'
import {record,resetObstacles} from '../src/obstacles.js'
import {ground,wall} from '../src/world.js'

const position = (x,z)=>new Vector3(x,ground(x,z)+.02,z)

function crest(aspect=16/9) {
  const camera = new PerspectiveCamera(60,aspect,.06,2000)
  const tracker = followCamera(camera)
  const player = {position:position(-1.6,74)}
  const options = {dt:1/60,player,yaw:0,pitch:.155,speed:0}
  function step(changes={},frames=1) {
    Object.assign(options,changes)
    while (frames--) tracker.follow(options)
    camera.updateMatrixWorld()
  }
  tracker.reset(true)
  step()
  return {camera,player,tracker,step}
}

test('the opening stays at eye level on both landscape frames until input',()=>{
  for(const aspect of [16/9,2]){
    const {camera,player,step}=crest(aspect)
    const start=camera.position.clone()
    const rise=start.y-player.position.y
    assert.ok(rise>1.6 && rise<1.8)
    step({},90)
    assert.ok(start.distanceTo(camera.position)<1e-6)
    for(const point of [player.position,position(2.1,74)]){
      const {x,y}=point.clone().project(camera)
      assert.ok(Math.abs(x)<.96 && y>-.92 && y<.1)
    }
    step({speed:2})
    assert.ok(camera.position.distanceTo(start)<.1)
  }
})

test('opening keeps the walker and far corner of the coupe in frame, then widens on foot',()=>{
  const {camera,player,tracker,step}=crest()
  const start=camera.position.clone()
  const feet=player.position.clone().project(camera)
  const top=player.position.clone().add(new Vector3(0,1.83,0)).project(camera)
  const extent=position(2.1,74).project(camera)
  assert.ok(feet.x<0 && feet.y>-.9 && top.y<1 && top.y-feet.y>1)
  assert.ok(extent.x>.5 && extent.x<.96)
  assert.equal(camera.fov,45)
  step({speed:9})
  assert.ok(camera.position.distanceTo(start)<.15 && camera.fov<47)
  step({},60)
  assert.ok(camera.fov>54)
  step({speed:0,yaw:2})
  tracker.reset(true)
  step({yaw:0})
  assert.ok(start.distanceTo(camera.position)<1e-8)
})

test('reduced motion holds a steady angle of view, including when crossing the yaw seam',()=>{
  const {tracker,step,camera}=crest()
  tracker.reset(true)
  step({reduced:true,yaw:Math.PI-.01})
  assert.equal(camera.fov,50)
  const before=camera.position.clone()
  step({speed:9,yaw:-Math.PI+.01})
  assert.ok(camera.position.distanceTo(before)<.1)
  step({},60)
  assert.equal(camera.fov,50)
})

test('the camera eases between standing and driving through either door transition',()=>{
  const {step,camera}=crest()
  const car={p:position(1.1,71.7)}
  for (const enter of [true,false]) {
    for (let i=0;i<=90;i++) {
      const prev=camera.position.clone()
      const transfer=i===90 ? null : {enter,elapsed:i/60,duration:1.5,car}
      step({ride:enter?car:null,transfer,yaw:Math.PI*.6,pitch:.19})
      assert.ok(camera.position.distanceTo(prev)<.7)
      assert.ok(camera.position.toArray().every(Number.isFinite))
    }
    assert.ok(enter ? camera.fov>52 : camera.fov<51)
  }
})

test('the chase camera stays clear of a wall on a busy block',()=>{
  const {tracker,step,camera,player}=crest()
  player.position.copy(position(24,13))
  tracker.reset()
  step()
  assert.ok(!wall(camera.position.x,camera.position.z))
  assert.ok(camera.position.y>ground(camera.position.x,camera.position.z)+.8)
})

test('the camera clears a low hydrant that still blocks the pedestrian',t=>{
  t.after(resetObstacles)
  const {tracker,step,camera,player}=crest()
  player.position.copy(position(13.32,50.25))
  const x=12.87,z=50.68
  record(x,z,.23,0,ground(x,z)+.945)
  tracker.reset()
  step({yaw:1.58,pitch:.064})
  assert.ok(wall(x,z,.4))
  assert.ok(camera.position.distanceTo(player.position)>3.75)
  record(x,z,.23)
  step()
  assert.ok(camera.position.distanceTo(player.position)<2.5)
})
