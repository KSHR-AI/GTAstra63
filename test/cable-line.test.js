import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {blocksTram,blocksTramCar,cableStops,createCableLine,saveTram} from '../src/cable-line.js'
import {createTraffic,signalPhase} from '../src/traffic.js'
import {seedDistrict} from '../src/district.js'
import {ground} from '../src/world.js'

const dt = 1/60, spawn = {x:-1.6,z:74}
const vehicle = (x,z,a=0,auto=0) => ({p:{x,z},a,auto,obj:{userData:{drive(){}}}})
const walker = (x,z,dir,alongX=false,route=null) =>
  ({p:{x,z},dir,alongX,route,obj:{rotation:{},userData:{animate(){}}}})

function service(cars=[],crowd=[]) {
  const tram = createCableLine()
  const traffic = createTraffic({cars,crowd,tram,seed:630,pose(){}})
  let tick = 0
  function step(state={}) {
    traffic.update({time:++tick*dt,dt,p:spawn,...state})
  }
  return {tram,...traffic,step,run(seconds,state) {
    for (let i=0; i<seconds*60; i++) step(state)
  }}
}

test('Hyde service stops in order, holds at red, and reverses at each terminus',()=>{
  const {tram,step} = service()
  const arrivals = []
  let redWait = 0
  for (let i=1; i<=580*60; i++) {
    const last = tram.p.z, velocity = tram.velocity, stopped = tram.stopped
    step()
    assert.equal(tram.p.x,-3)
    assert.equal(tram.p.y,ground(-3,tram.p.z))
    assert.equal(tram.a,0)
    assert.ok(!blocksTram(tram,spawn))
    assert.ok(Math.abs(tram.velocity)<=4.4)
    assert.ok(Math.abs(velocity-tram.velocity)<3.11*dt)
    assert.ok(Math.abs(tram.p.z-last)<=4.4*dt+1e-6)
    if (tram.velocity) assert.equal(Math.sign(tram.velocity),-tram.direction)
    if (tram.stopped) {
      assert.equal(tram.velocity,0)
      assert.ok(tram.dwell>0)
      const index = cableStops.findIndex(s=>s.name===tram.current)
      assert.equal(tram.p.z,cableStops[index].z)
      assert.equal(tram.next,cableStops[index+tram.direction].name)
      if (!stopped) arrivals.push(tram.current)
    }
    if (!tram.velocity && Math.abs(tram.p.z-103.8)<.001 && signalPhase(i*dt,0,120)==='east') redWait++
  }
  assert.ok(redWait>60)
  assert.deepEqual(arrivals,[4,5,6,5,4,3,2,1,0,1,2,3,4,5,6].map(i=>cableStops[i].name))
})

test('both ends of the tram block walking and driving, leaving the adjacent lane free',()=>{
  const driver = vehicle(-3,38)
  const {tram,blocked} = service([driver])
  assert.ok(tram.p instanceof Vector3)
  assert.ok(blocksTram(tram,{x:-3,z:28.5}))
  assert.ok(blocksTram(tram,{x:-3,z:35.5}))
  assert.ok(!blocksTram(tram,{x:-1.6,z:32}))
  assert.ok(blocked({x:-3,z:37.5},driver))
  assert.ok(!blocked({x:-3,z:38.2},driver))
  for (let z=24; z<=40; z+=.2) assert.ok(!blocked({x:.13,z},driver))
  assert.ok(blocksTramCar(tram,{x:0,z:32},Math.PI/2))
})

test('the service waits for a person on foot but can depart with a passenger',()=>{
  const {tram,step,run} = service()
  const p = {x:-3,z:45}
  run(7,{p})
  assert.equal(tram.velocity,0)
  assert.equal(tram.stopped,false)
  assert.ok(tram.p.z>40 && !blocksTram(tram,p))
  run(13)
  assert.equal(tram.current,'Russian Hill')
  assert.ok(tram.stopped)
  tram.riding = true
  for (let i=0; i<600; i++) step({p:tram.p})
  assert.ok(tram.p.z>83)
})

test('an abandoned car stays put and the shuttle reverses after waiting',()=>{
  const parked = vehicle(-3,56)
  const {tram,step} = service([parked])
  let held = 0
  for (let i=0; i<23*60; i++) {
    step()
    if (tram.blockedTime>0) held++
    assert.ok(!blocksTramCar(tram,parked.p,parked.a))
  }
  assert.ok(held>=7.9*60)
  assert.equal(tram.direction,-1)
  assert.equal(tram.next,'Hyde Gardens')
  assert.ok(tram.p.z<42)
  assert.deepEqual(parked.p,{x:-3,z:56})
})

test('rebuilding migrates old powered traffic and avoids parked cars and the player',()=>{
  const parked = vehicle(-3,32)
  const old = vehicle(-3.4,-31,Math.PI,6)
  const {tram,rebuild} = service([old,parked])
  const vector = tram.p
  assert.ok(Math.abs(old.p.x)>10)
  assert.deepEqual(parked.p,{x:-3,z:32})
  assert.equal(tram.current,'Russian Hill')
  rebuild({p:{x:-3,z:78}})
  assert.equal(tram.current,'Hyde Gardens')
  assert.equal(tram.p,vector)
  assert.equal(saveTram(tram),undefined)
})

test('a passenger save restores the nearest free platform and the direction of travel',()=>{
  const cars = []
  const {tram,rebuild,run} = service(cars)
  tram.riding = true
  run(9,{p:tram.p})
  assert.ok(!tram.stopped)
  const tramState = saveTram(tram)
  assert.deepEqual(tramState,{stop:'Russian Hill',direction:1})
  rebuild({tramState,p:tram.p})
  assert.ok(tram.riding && tram.stopped)
  assert.equal(tram.next,'Filbert')
  cars.push(vehicle(-3,78))
  rebuild({tramState})
  assert.equal(tram.current,'Filbert')
  assert.equal(tram.next,'Union')
  assert.ok(!blocksTramCar(tram,cars[0].p,cars[0].a))
  rebuild({tramState:{stop:'Wharf',direction:-1}})
  assert.equal(tram.direction,1)
  assert.equal(tram.next,'North Point')
})

for (const stress of [false,true]) test(`the seeded ${stress ? 'double' : 'normal'} district clears the first minute of service`,()=>{
  const cars = [], crowd = []
  seedDistrict({stress,
    addCar(x,z,a,variant,color,auto) { cars.push(vehicle(x,z,a,auto)) },
    pedestrian(...args) { crowd.push(walker(...args)) }
  })
  assert.equal(cars.length,stress ? 133 : 79)
  const {tram,step} = service(cars,crowd)
  for (let i=0; i<3600; i++) {
    step()
    for (const car of cars) assert.ok(!blocksTramCar(tram,car.p,car.a))
    for (const n of crowd) assert.ok(!blocksTram(tram,n.p))
  }
  assert.equal(tram.current,'Filbert')
  assert.equal(tram.next,'Union')
})

test('when every platform is blocked the controller finds clear track without moving cars',()=>{
  const cars = cableStops.map(s=>vehicle(-3,s.z))
  const {tram,rebuild} = service(cars)
  rebuild({tramState:{stop:'Union',direction:-1}})
  assert.equal(tram.riding,true)
  assert.equal(tram.direction,-1)
  assert.equal(tram.next,'Filbert')
  assert.equal(tram.stopped,false)
  for (const [i,c] of cars.entries()) {
    assert.equal(c.p.z,cableStops[i].z)
    assert.ok(!blocksTramCar(tram,c.p,c.a))
  }
})
