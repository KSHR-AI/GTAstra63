import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { chaseMotion } from '../src/chase-motion.js'
import { followCamera } from '../src/follow-camera.js'
import { followGrade } from '../src/driving.js'
import { createTraction } from '../src/vehicle-motion.js'
import { ground, wall } from '../src/world.js'
import { record, resetObstacles } from '../src/obstacles.js'

const dt = 1/60
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-7, a+' differs from '+b)

function rig() {
  const camera = new PerspectiveCamera(53,16/9,.06,2000)
  const tracker = followCamera(camera)
  const ride = {a:0,p:new Vector3(0,ground(0,36),36)}
  function frame(options={}, count=1) {
    while(count--) tracker.follow({dt,ride,yaw:0,pitch:.19,speed:16,...options})
    camera.updateMatrixWorld()
    return camera.getWorldDirection(new Vector3())
  }
  return {ride,camera,tracker,frame}
}

test('throttle, brake and vertical curves load the chase boom without oscillating at rest',()=>{
  function sample(accel,curve) {
    const chase = chaseMotion(), car = {}
    for(let i=0;i<120;i++) chase.step(dt,car,20,0,0,0,false)
    for(let i=1;i<=15;i++) chase.step(dt,car,20+i*dt*accel,i*dt*curve,0,0,false)
    const lift = chase.lift
    chase.step(0,car,0,0,0,0,false)
    near(chase.lift,lift)
    for(let i=0;i<180;i++) chase.step(dt,car,0,0,0,0,false)
    near(chase.lift,0)
    return lift
  }
  const flat = sample(0,0)
  assert.ok(sample(-22,0)>flat+.01 && sample(12,0)<flat-.01)
  assert.ok(sample(0,.4)>flat+.01 && sample(0,-.4)<flat-.01)
})

test('the roof drops in frame without pitching the horizon or banking during an analog turn',()=>{
  for (const sign of [-1,1]) {
    const {camera,ride,frame} = rig()
    const roof = () => ride.p.clone().add(new Vector3(0,1.35,0)).project(camera).y
    frame({speed:0},120)
    const rest = roof()
    const angle = .19+.8*followGrade(ride.p,0,true)
    for(let i=1;i<=120;i++) near(frame({speed:Math.min(16,i*.2)}).y,-Math.sin(angle))
    assert.ok(roof()<rest-.1)
    let yaw = 0
    for(let i=1;i<=45;i++) {
      ride.a += sign*.65*dt
      yaw += (ride.a-yaw)*(1-Math.exp(-6*dt))
      const dir = frame({yaw})
      near(new Vector3(1,0,0).applyQuaternion(camera.quaternion).y,0)
      if(i===45) {
        const bearing = Math.atan2(dir.x,-dir.z)
        assert.ok(sign*(bearing-yaw)>.01 && sign*(ride.a-bearing)>0)
      }
    }
  }
})

test('manual orbit, reverse and reduced motion stay centered, with no inherited spring after reset',()=>{
  for (const options of [{turning:true},{speed:-10},{reduced:true},{speed:0}]) {
    const {camera,ride,tracker,frame} = rig()
    ride.a = .6
    frame({},60)
    tracker.reset()
    const yaw = Math.PI-.0001
    frame({...options,yaw},60)
    const dir = frame({...options,yaw:yaw-2*Math.PI})
    near(Math.atan2(dir.x,-dir.z),yaw)
    const focus = ride.p.clone()
    focus.y += 1.22
    near(focus.project(camera).y,0)
  }
})

test('a moving boom still retracts for a post and the tram and eases back out',t=>{
  t.after(resetObstacles)
  const {ride,camera,frame} = rig()
  ride.a = .4
  frame({},90)
  const clear = camera.position.clone()
  record(0,39,.22)
  frame()
  assert.ok(camera.position.z<39 && !wall(camera.position.x,camera.position.z,.22))
  resetObstacles()
  frame({tram:{p:new Vector3(0,0,42)}})
  assert.ok(camera.position.z<42-3.35)
  frame()
  assert.ok(camera.position.z<40)
  frame({},180)
  assert.ok(camera.position.distanceTo(clear)<.001)
})

test('rear lock and recovery spread the turn across the arc without a catch-up whip',()=>{
  for(const wet of [0,1]) {
    const {ride,camera,frame} = rig()
    const grip = createTraction()
    ride.variant = 0
    ride.obj = {rotation:{x:0}}
    let speed = 28, steering = 0, yaw = 0, previous = 0
    let peak = 0, rawPeak = 0, lead = 0
    frame({speed},90)
    for(let i=0;i<155;i++) {
      const lock = i<44
      const motion = grip.step(ride,speed,steering,1,lock?1:0,false,lock,wet,dt)
      speed = motion.speed
      steering = motion.steering
      ride.a = motion.heading
      const change = (ride.a-.77*grip.slip-yaw)*(1-Math.exp(-6*dt))
      yaw += change
      const dir = frame({speed,yaw})
      near(ride.p.clone().project(camera).x,0)
      const bearing = Math.atan2(dir.x,-dir.z)
      peak = Math.max(peak,Math.abs(bearing-previous)/dt)
      rawPeak = Math.max(rawPeak,Math.abs(change)/dt)
      lead = Math.max(lead,bearing-yaw)
      previous = bearing
    }
    assert.ok(lead>.2 && lead<.36)
    assert.ok(peak<rawPeak*.9)
    assert.ok(Math.abs(previous-yaw)<.001)
  }
})

test('holding the view still as the car turns through the yaw seam cannot flick the lens',()=>{
  const {ride,frame} = rig()
  frame({},90)
  for(let i=0;i<210;i++) {
    ride.a = i*.03
    const dir = frame()
    near(dir.x,0)
  }
})

test('turn lead sweeps for an obstacle clear of the original boom on both sides',t=>{
  t.after(resetObstacles)
  for(const sign of [-1,1]) {
    const {ride,camera,frame} = rig()
    frame({},90)
    for(let i=1;i<=40;i++) {
      const yaw = sign*.006*i
      ride.a = yaw+sign*Math.min(i*.02,.57)
      frame({yaw})
    }
    const yaw = sign*.006*41
    const focus = ride.p.clone()
    focus.y += 1.22
    const post = focus.clone().lerp(camera.position,.78)
    const across = (post.x-focus.x)*Math.cos(yaw)+(post.z-focus.z)*Math.sin(yaw)
    assert.ok(Math.abs(across)>1)
    record(post.x,post.z,.22)
    frame({yaw})
    assert.ok(camera.position.distanceTo(focus)<post.distanceTo(focus))
    assert.ok(!wall(camera.position.x,camera.position.z,.22))
    resetObstacles()
  }
})
