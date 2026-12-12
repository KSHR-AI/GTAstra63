import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTraffic} from '../src/traffic.js'

const dt = 1/60
const walker = (x,z,dir,alongX=false) => ({p:{x,z},dir,alongX,obj:{rotation:{},userData:{animate(){}}}})
const car = (x,z,a) => ({p:{x,z},a,auto:0,obj:{userData:{drive(){}}}})

test('the faster westbound walker at Hyde queues and crosses without stuttering',()=>{
  const leader = walker(17.6,49.7,-1,true)
  const follower = walker(23.5,48.9,-1,true)
  // The pair are walkers 73 and 74 in the standard district.
  const traffic = createTraffic({cars:[],crowd:[leader,follower],pose(){},seed:630+73})
  let braking = false, restarting = false
  for (let tick=1; tick<=27*60; tick++) {
    const time = tick*dt
    const front = leader.p.x, back = follower.p.x
    traffic.update({dt,time,p:{x:40,z:40}})
    const speed = (front-leader.p.x)/dt
    if (time<8 && speed>.25 && speed<.75) braking = true
    if (time>8 && time<16.45) {
      assert.equal(speed,0)
      assert.ok(front>8.4 && front<8.65)
    }
    if (time>16.45 && time<17 && speed>.25 && speed<.75) restarting = true
    if (time>=18) {
      assert.ok((back-follower.p.x)/dt>1.2)
      assert.ok(back-front>.95 && back-front<1.2)
    }
  }
  assert.ok(braking && restarting)
  assert.ok(follower.p.x< -4)
})

test('a walker watches a close pass, gives space, and rejoins the original sidewalk line',()=>{
  const n = walker(10.4,25,-1), ride = car(7.7,10,Math.PI)
  const traffic = createTraffic({cars:[ride],crowd:[n],pose(){}})
  let glance = 0, widest = 0
  for (let tick=1; tick<=240; tick++) {
    const before = n.p.z
    ride.p.z += 9*dt
    traffic.update({dt,time:tick*dt,p:ride.p,ride})
    assert.ok(n.p.z<before)
    if (ride.p.z<n.p.z) glance = Math.max(glance,n.look)
    widest = Math.max(widest,n.p.x)
  }
  assert.ok(glance>.7 && widest>10.85)
  assert.ok(Math.abs(n.p.x-10.4)<.02 && Math.abs(n.look)<.01)
})

test('passing a player on foot holds one side, then clears and resets on rebuild',()=>{
  const n = walker(10.4,25,-1)
  const traffic = createTraffic({cars:[],crowd:[n],pose(){}})
  function run(ticks) {
    const path = []
    for (let tick=1; tick<=ticks; tick++) {
      const p = {x:10.4+(tick%2 ? .08 : -.08),z:23.25}
      traffic.update({dt,time:tick*dt,p})
      assert.ok(Math.hypot(n.p.x-p.x,n.p.z-p.z)>.8)
      path.push([n.p.x,n.p.z,n.look])
    }
    return path
  }
  const start = run(70)
  assert.ok(n.p.x<9.5 && n.look<-.6)
  Object.assign(n.p,{x:10.4,z:25})
  traffic.rebuild()
  const path = run(260)
  assert.deepEqual(path.slice(0,70),start)
  assert.ok(n.p.z<20 && Math.abs(n.p.x-10.4)<.02)
})

test('a player stepping into the chosen gap does not strand a walker',()=>{
  for (const delay of [10,60]) {
    const n = walker(10.4,25,-1)
    const traffic = createTraffic({cars:[],crowd:[n],pose(){},seed:630})
    for (let tick=1; tick<=300; tick++) {
      const p = {x:tick<=delay ? 10.4 : 10.9,z:23.25}
      traffic.update({dt,time:tick*dt,p})
    }
    assert.ok(n.p.z<20 && Math.abs(n.p.x-10.4)<.02)
  }
})
