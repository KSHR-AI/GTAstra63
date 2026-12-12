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

test('the crest camera follows distance walked and stays released after stopping',()=>{
  const {camera,step}=crest()
  step({speed:2},45)
  step({speed:0},90)
  // At 1.5 m, the wider shoulder angle still shows the rear of the coupe.
  assert.ok(camera.rotation.y<-.14 && camera.fov<47)
  step({speed:2},76)
  step({speed:0},90)
  assert.ok(Math.abs(camera.rotation.y)<.001 && Math.abs(camera.fov-50)<.01)
})

test('both front doors get a smooth side view without overriding manual look or reduced motion',()=>{
  for(const side of [-1,1])for(const option of ['normal','turning','reduced']){
    const {camera,tracker,step}=crest()
    const car={p:position(1.1,71.7)}
    tracker.reset()
    step({turning:option==='turning',reduced:option==='reduced'})
    for(let i=0;i<=90;i++){
      const previous=camera.rotation.y
      step({transfer:{car,side,enter:true,elapsed:i/60,duration:1.5}})
      const angle=camera.rotation.y
      assert.ok(Math.abs(angle-previous)<.035)
      if(option!=='normal')assert.ok(Math.abs(angle)<.001)
      else if(i===40)assert.ok(side*angle>.38)
    }
    step({transfer:null,ride:car},60)
    assert.ok(Math.abs(camera.rotation.y)<.001)
  }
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

test('backing up to a lamppost keeps the car in frame through contact and the rebound', t=>{
  t.after(resetObstacles)
  const x=8.83, z=99, yaw=-.338
  record(x,z,.21)
  for (const reduced of [false,true]) {
    const {camera,tracker,step}=crest()
    const ride={p:new Vector3()}
    tracker.reset()
    let prev
    function approach(range,speed) {
      const px=x+range*Math.sin(yaw)-.095*Math.cos(yaw)
      const pz=z-range*Math.cos(yaw)-.095*Math.sin(yaw)
      ride.p.copy(position(px,pz))
      step({ride,yaw,pitch:.19,speed,reduced})
      const lens=camera.position
      if (prev) assert.ok(prev.distanceTo(lens)<.35,'abrupt camera shift')
      prev=lens.clone()
      assert.ok(!wall(lens.x,lens.z,.22))
      for (const side of [-1,1]) for (const end of [-2.24,2.24]) {
        const corner=new Vector3(side,0,end).applyAxisAngle(new Vector3(0,1,0),-yaw)
        corner.add(ride.p).project(camera)
        assert.ok(Math.abs(corner.x)<.95 && Math.abs(corner.y)<.95 && corner.z<1)
      }
    }
    for (let i=50;i>=0;i--) approach(2.45+i*.2,-12)
    const post=position(x,z)
    post.y+=1
    assert.ok(post.project(camera).x>.15,'post moved away from the center')
    for (let i=0;i<12;i++) approach(2.45,0)
    const offset=()=>Math.abs((camera.position.x-ride.p.x)*Math.cos(yaw)+(camera.position.z-ride.p.z)*Math.sin(yaw))
    assert.ok(reduced ? offset()<2.3 : offset()>3)
    for (let i=1;i<=90;i++) approach(2.45+i*.2,12)
    assert.ok(offset()<.001)
  }
})

test('the reverse orbit leaves clear views alone and still retracts for a cable car',t=>{
  t.after(resetObstacles)
  const {camera,tracker,step}=crest()
  const ride={p:position(0,76)}
  tracker.reset()
  step({ride,speed:-6})
  const clear=camera.position.clone()
  record(0,79,.23,0,ground(0,79)+.945)
  step({},60)
  assert.ok(clear.distanceTo(camera.position)<1e-6)
  record(0,80,.21)
  step({},60)
  assert.ok(camera.position.x < -2)
  const tram={p:position(-3,84)}
  step({tram})
  assert.ok(camera.position.z<tram.p.z-3.35)
  assert.ok(!wall(camera.position.x,camera.position.z,.22))
  tracker.reset()
  step({speed:6,tram:null})
  assert.ok(Math.abs(camera.position.x)<1e-6 && camera.position.z<80)
})
