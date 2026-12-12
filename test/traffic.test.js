import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clearance,createTraffic,parkedZ,signalPhase} from '../src/traffic.js'
import {ground} from '../src/world.js'

const dt = 1/60
const car = (x,z,a=0,auto=0) => ({p:{x,z},a,auto,obj:{userData:{drive(){}}}})
const walker = (x,z,dir) => ({p:{x,z},dir,obj:{rotation:{},userData:{animate(){}}}})

function city(cars,crowd=[],start=0) {
  const traffic = createTraffic({cars,crowd,pose(){},seed:630})
  let tick = 0
  function step(state={}) {
    traffic.update({dt,time:start+(++tick)*dt,p:{x:40,z:40},...state})
  }
  return {...traffic,step,run(seconds) {
    for (let i=0; i<seconds*60; i++) step()
  }}
}

test('capsules allow adjacent lanes, including across a cell boundary',()=>{
  const ride = car(1.1,19.6), parked = car(1.1,15)
  const cars = [ride]
  const sim = city(cars)
  assert.equal(clearance({x:1.1,z:13},parked),.75)
  cars.push(parked)
  assert.ok(sim.blocked({x:1.1,z:19.4},ride))
  assert.ok(!sim.blocked({x:1.1,z:20},ride))
  parked.p.x = 3.4
  sim.rebuild()
  assert.ok(!sim.blocked({x:1.1,z:19.4},ride))
  parked.p.x = 1.1
  parked.p.z = 75
  ride.p.z = 79.6
  sim.rebuild()
  assert.ok(sim.blocked({x:1.1,z:79.4},ride))
  cars.pop()
  assert.ok(!sim.blocked({x:1.1,z:79.4},ride))
})

test('generated parking spaces keep the intersection and marked crossings clear',()=>{
  for (let z=-270; z<=270; z++) {
    const spot = parkedZ(z)
    assert.ok(Math.abs(spot-60*Math.round(spot/60))>=16)
    assert.equal(parkedZ(spot),spot)
  }
})

test('traffic queues behind the stop bar and accelerates separately on green',()=>{
  const first = car(-26,3.2,Math.PI/2,8)
  const second = car(-34,3.2,Math.PI/2,9)
  const sim = city([first,second])
  sim.step()
  assert.ok(first.velocity>0 && first.velocity<=8)
  sim.run(7)
  assert.equal(first.velocity,0)
  assert.equal(second.velocity,0)
  assert.ok(first.p.x < -14.6 && first.p.x > -15.1)
  assert.ok(first.p.x-second.p.x>5.5)
  assert.equal(signalPhase(14,0,0),'north-yellow')
  assert.equal(signalPhase(16,0,0),'red')
  assert.equal(signalPhase(17,0,0),'east')
  sim.run(10)
  assert.ok(first.velocity>0 && first.velocity<1)
  assert.ok(second.velocity<first.velocity)
  sim.run(6)
  assert.ok(first.p.x>10 && second.p.x>0)
})

test('pedestrians wait at the curb and finish crossing on the next walk phase',()=>{
  const n = walker(10.7,9,-1)
  const sim = city([], [n],20)
  sim.run(10)
  assert.ok(n.p.z>8.4 && n.p.z<8.65)
  sim.run(21)
  assert.ok(n.p.z< -8)
  assert.equal(n.p.y,ground(n.p.x,n.p.z)+.02)
})

test('cars yield to a pedestrian finishing a crossing and resume once clear',()=>{
  const crossing = walker(-10.7,1,1)
  const driver = car(-23,3.2,Math.PI/2,8)
  const sim = city([driver],[crossing],17)
  let closest = Infinity, slowest = Infinity
  for (let i=0; i<360; i++) {
    sim.step()
    closest = Math.min(closest,clearance(crossing.p,driver))
    slowest = Math.min(slowest,driver.velocity)
  }
  assert.ok(closest>1.32)
  assert.ok(slowest<3)
  assert.ok(driver.p.x>0 && driver.velocity===8)
})

test('a new walker recovers, clears the parked car and rejoins the sidewalk',()=>{
  const parked = car(3.4,33)
  const crowd = []
  const sim = city([parked],crowd)
  const n = walker(1.8,33,-1)
  crowd.push(n)
  n.stun = 1
  n.panic = 4
  sim.run(.5)
  assert.equal(n.p.z,33)
  for (let i=0; i<360; i++) {
    sim.step()
    assert.ok(clearance(n.p,parked)>=1.3)
  }
  assert.equal(n.stun,0)
  assert.equal(n.panic,0)
  assert.ok(n.p.x>10 && n.p.x<11.5)
  assert.ok(n.p.z<23)
  assert.deepEqual(parked.p,{x:3.4,z:33})
})

test('cross traffic anticipates a fast downhill driver and then clears the junction',()=>{
  const ride = car(1.1,71)
  const crossing = car(-18,3.2,Math.PI/2,9)
  const sim = city([ride,crossing],[],17)
  for (let i=0; i<540; i++) {
    const next = {x:1.1,z:ride.p.z-39*dt}
    assert.ok(!sim.blocked(next,ride))
    ride.p = next
    sim.step({ride,p:ride.p})
  }
  assert.ok(ride.p.z< -279)
  assert.ok(crossing.p.x>10)
})

test('a car yields to a person in its lane, then passes once the person steps aside',()=>{
  const c = car(3.4,40,0,7)
  const sim = city([c])
  for (let i=0; i<180; i++) sim.step({p:{x:3.4,z:30}})
  assert.equal(c.velocity,0)
  assert.ok(c.p.z>33)
  for (let i=0; i<180; i++) sim.step({p:{x:1.6,z:30}})
  assert.ok(c.p.z<27)
})

test('a walker moves out of a vehicle path and returns to the sidewalk',()=>{
  const ride = car(10.5,48)
  const n = walker(10.7,32,-1)
  const sim = city([ride],[n])
  let closest = Infinity
  for (let i=0; i<120; i++) {
    ride.p.z -= 15*dt
    sim.step({ride,p:ride.p})
    closest = Math.min(closest,clearance(n.p,ride))
  }
  assert.ok(closest>1.32)
  assert.ok(n.panic>0)
  for (let i=0; i<180; i++) {
    ride.p.z -= 15*dt
    sim.step({ride,p:ride.p})
  }
  assert.equal(n.panic,0)
  assert.ok(Math.abs(n.p.x-10.4)<.05)
})

test('restoring traffic keeps a saved car in place and resets an overlapping walker to the curb',()=>{
  const saved = car(38,3.2,Math.PI/2,7)
  const n = walker(10.7,3,1)
  const sim = city([saved],[n])
  saved.p.x = 10.7
  sim.rebuild()
  assert.deepEqual(saved.p,{x:10.7,z:3.2})
  assert.ok(n.p.z< -8.5)
  assert.ok(clearance(n.p,saved)>1.32)
})
