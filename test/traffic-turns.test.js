import test from 'node:test'
import assert from 'node:assert/strict'
import {createTraffic,clearance} from '../src/traffic.js'
import {createCableLine,blocksTramCar} from '../src/cable-line.js'
import {seedDistrict} from '../src/district.js'
import {snapshot} from '../src/saves.js'
import {wall} from '../src/world.js'

const dt = 1/60, p = {x:-1.6,z:74}
function car(x,z,a=0,auto=0) {
  return {p:{x,z},a,auto,obj:{userData:{drive(){}}}}
}
function walker(x,z,dir,alongX=false,route) {
  return {p:{x,z},dir,alongX,route,obj:{rotation:{},userData:{animate(){}}}}
}

// Keep the driver's district slot to preserve its route.
function hill(driver=car(3.4,85,0,8),crowd=[],extras=[],id=29,seed=630) {
  const cars = Array.from({length:id},(_,i)=>car(-200,6*i-240))
  cars.push(driver,...extras)
  const traffic = createTraffic({cars,crowd,seed,pose(){}})
  const step = (time,state)=>traffic.update({time,dt,p,...state})
  return {driver,cars,step}
}

test('a local driver slows, follows a tangent arc and resumes it exactly from a save',()=>{
  const {driver,cars,step} = hill()
  let restored
  for (let tick=1; tick<=360; tick++) {
    const {x,z} = driver.p, yaw = driver.a, time = tick*dt
    step(time)
    assert.ok(Math.hypot(driver.p.x-x,driver.p.z-z)<=driver.velocity*dt+1e-6)
    assert.ok(driver.a>=yaw-1e-6 && driver.a-yaw<.013)
    if (driver.a>.01 && driver.a<1.56) {
      assert.ok(driver.signalling)
      assert.ok(driver.velocity<=4.3)
      assert.ok(Math.abs(Math.hypot(driver.p.x-9.4,driver.p.z-69.2)-6)<1e-6)
    }
    if (restored) {
      restored.step(time)
      assert.deepEqual(restored.driver.p,driver.p)
      assert.equal(restored.driver.a,driver.a)
      assert.equal(restored.driver.velocity,driver.velocity)
    } else if (driver.a>.9) {
      const saved = snapshot({player:{position:p},cars,time}).cars[29]
      restored = hill({...car(saved.x,saved.z,saved.a,saved.auto),velocity:saved.velocity})
    }
  }
  assert.ok(restored && driver.p.x>16 && Math.abs(driver.p.z-63.2)<1e-6)
  assert.ok(!driver.signalling)
  assert.equal(driver.velocity,8)
})

test('turning traffic waits behind the stop bar on red and for a person in the exit',()=>{
  const {driver,step} = hill()
  const crossing = {x:10.7,z:63.2}
  for (let tick=1; tick<=24*60; tick++) {
    step(20+tick*dt,tick>15*60 && tick<=18*60 ? {p:crossing} : {})
    if (tick>4*60 && tick<=18*60) {
      assert.equal(driver.velocity,0)
      assert.ok(Math.abs(driver.p.z-74.9)<.05)
    }
  }
  assert.ok(driver.p.x>13)
})

test('a walker approaching the far crosswalk keeps priority and both clear the corner',()=>{
  const n = walker(10.7,66.8,-1)
  const {driver,step} = hill(undefined,[n])
  let stopped = false
  for (let tick=1; tick<=10*60; tick++) {
    step(tick*dt)
    if (driver.velocity===0) stopped = true
    assert.ok(clearance(n.p,driver)>1.32)
  }
  assert.ok(stopped && n.p.z<56 && driver.p.x>16)
})

test('a late pair on the far crossing has room to pass a turning driver',()=>{
  // The 30-minute soak at tick 42984. Both walkers are already crossing
  // from the far side as the driver rounds the corner. Keep their paces.
  const crowd = [walker(131.3,-184.79,1),walker(131.3,-183.71,1)]
  const a = .073
  const driver = car(129.4-6*Math.cos(a),-170.8-6*Math.sin(a),a,8)
  driver.velocity = 4.2
  const {step} = hill(driver,crowd,[],41,630+53)
  for (let tick=1; tick<=12*60; tick++) {
    step((42984+tick)*dt)
    for (const n of crowd) assert.ok(clearance(n.p,driver)>2.5)
  }
  assert.ok(driver.p.x>144 && crowd.every(n=>n.p.z> -170))
})

test('a walker beside the nose of a stopped turning car can finish crossing',()=>{
  // A restored turn can already occupy the edge of the crosswalk.
  const n = walker(10.82,123.11,-1)
  const a = 1.377
  const driver = car(9.4-6*Math.cos(a),129.2-6*Math.sin(a),a,6)
  driver.velocity = 0
  const {step} = hill(driver,[n],[],83)
  for (let tick=1; tick<=8*60; tick++) {
    step(tick*dt)
    assert.ok(clearance(n.p,driver)>1.32)
  }
  assert.ok(n.p.z<115 && driver.p.x>20)
})

test('a driver continues straight if a parked vehicle blocks the turn',()=>{
  const parked = car(11,63.2,Math.PI/2)
  const {driver,step} = hill(undefined,[],[parked])
  for (let tick=1; tick<=300; tick++) step(tick*dt)
  assert.ok(driver.p.z<50 && Math.abs(driver.p.x-3.4)<.01)
})

for (const stress of [false,true]) test(`local routes stay clear and keep moving in the ${stress?'double':'normal'} district`,()=>{
  const cars = [], crowd = [], tram = createCableLine()
  seedDistrict({stress,
    addCar:(x,z,a,v,color,auto)=>cars.push(car(x,z,a,auto)),
    pedestrian:(...args)=>crowd.push(walker(...args))})
  const sim = createTraffic({cars,crowd,tram,pose(){},seed:630})
  const drivers = cars.filter(c=>c.auto)
  for (const c of drivers) {
    c.start = c.a
    c.wait = 0
  }
  for (let tick=1; tick<=90*60; tick++) {
    sim.update({dt,time:tick*dt,p})
    for (const c of drivers) {
      c.wait = c.velocity<.01 ? c.wait+1 : 0
      assert.ok(c.wait<35*60)
      if (Math.abs(Math.sin(2*c.a))<.001) continue
      assert.ok(!blocksTramCar(tram,c.p,c.a) && !wall(c.p.x,c.p.z,2.2,c.a))
      for (const n of crowd) {
        if (Math.abs(n.p.x-c.p.x)<3 && Math.abs(n.p.z-c.p.z)<3) assert.ok(clearance(n.p,c)>=1.32)
      }
      for (const other of cars) {
        if (c===other || Math.abs(other.p.x-c.p.x)>5 || Math.abs(other.p.z-c.p.z)>5) continue
        for (const [a,b] of [[c,other],[other,c]]) for (const d of [-1.25,1.25]) {
          assert.ok(clearance({x:a.p.x+d*Math.sin(a.a),z:a.p.z-d*Math.cos(a.a)},b)>=1.96)
        }
      }
    }
  }
  assert.equal(drivers.filter(c=>c.a-c.start>Math.PI-.01).length,stress ? 17 : 9)
})
