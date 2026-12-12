import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Object3D} from 'three'
import {clearance,createTraffic,strolls} from '../src/traffic.js'
import {seedDistrict} from '../src/district.js'
import {passage,pose} from '../src/driving.js'
import {blocksTramCar,createCableLine} from '../src/cable-line.js'
import {wall} from '../src/world.js'

const dt = 1/60
function car(x,z,a=0,auto=0) {
  const obj = new Object3D()
  obj.userData = {drive(){},contact(){}}
  const c = {p:obj.position.set(x,0,z),a,auto,obj}
  pose(c)
  return c
}
const walker = (x,z,dir,alongX=false,route) => ({p:{x,z},dir,alongX,route,
  obj:{rotation:{},userData:{animate(){}}}})
const simulation = (cars,crowd=[],tram) => createTraffic({cars,crowd,tram,pose,seed:630})

function separated(a,b) {
  for (const [c,other] of [[a,b],[b,a]]) {
    for (const end of [-1.25,1.25]) {
      const p = {x:c.p.x+end*Math.sin(c.a),z:c.p.z-end*Math.cos(c.a)}
      if (clearance(p,other)<1.96) return false
    }
  }
  return true
}

test('turning beside the Wharf wagon checks its bumper against the full length of the door',()=>{
  const wagon = car(-6.6,-279,Math.PI)
  const ride = car(-6.08,-275.8,Math.PI/2-.03)
  const city = simulation([ride,wagon])
  assert.ok(separated(ride,wagon))
  ride.a = Math.PI/2
  const next = {x:-5.98,z:-275.8}
  assert.ok(!separated({...ride,p:next},wagon))
  assert.ok(city.blocked(next,ride))
  // An old save already touching the bumper must still allow reversing out.
  Object.assign(ride.p,next)
  city.rebuild()
  ride.a -= .03
  assert.ok(!city.blocked({x:-6.08,z:-275.797},ride))
})

test('the wagon can leave the Wharf and back into its space with the coach at the platform',()=>{
  for (const stress of [false,true]) {
    const cars = [], crowd = [], tram = createCableLine()
    seedDistrict({stress,
      addCar:(x,z,a,variant,color,auto)=>cars.push(car(x,z,a,auto)),
      pedestrian:(...args)=>crowd.push(walker(...args))})
    const ride = cars.find(c=>c.p.x===-6.6 && c.p.z===-279)
    const city = simulation(cars,crowd,tram)
    city.rebuild({tramState:{stop:'Wharf',direction:1}})
    tram.riding = false
    assert.ok(tram.stopped && tram.current==='Wharf')
    assert.ok(passage(ride,{x:-4.32,z:-281.7},cars,clearance,tram))
    for (let tick=1; tick<=420; tick++) {
      const next = {x:ride.p.x,z:ride.p.z+(tick<=210 ? 4 : -4)*dt}
      assert.ok(!wall(next.x,next.z,2.2,ride.a) && !city.blocked(next,ride))
      ride.p.z = next.z
      pose(ride)
      city.update({dt,time:tick*dt,ride,p:ride.p})
      for (const n of crowd) assert.ok(clearance(n.p,ride)>=1.32)
      for (const c of cars) {
        if (c.p.z> -260) continue
        assert.ok(!blocksTramCar(tram,c.p,c.a))
        for (const other of cars) {
          if (c===other || Math.abs(c.p.x-other.p.x)>5 || Math.abs(c.p.z-other.p.z)>5) continue
          assert.ok(separated(c,other))
        }
      }
    }
    assert.ok(Math.abs(ride.p.z+279)<.001)
    assert.ok(passage(ride,ride.p,cars,clearance,tram))
  }
})

test('ambient cars clear an angled parked car on the final block and return to their lane',()=>{
  const parked = car(3.4,-266,.36)
  const driver = car(3.4,-246,0,8)
  const city = simulation([driver,parked])
  let widest = 0
  for (let tick=1; tick<=600 && driver.p.z> -284; tick++) {
    city.update({dt,time:tick*dt,p:{x:-8,z:-279}})
    widest = Math.max(widest,driver.p.x)
    assert.ok(separated(parked,driver))
  }
  assert.ok(widest>5.6 && driver.p.z< -283 && Math.abs(driver.p.x-3.4)<.2)
})

test('a walker in the Bay crossing waits out a slow car in either gear and finishes crossing',()=>{
  for (const direction of [-1,1]) {
    const n = walker(-7,-229,1,true)
    const ride = car(3.4,-228.7+direction*9)
    const city = simulation([ride],[n])
    let waiting = 0
    for (let tick=1; tick<=18*60; tick++) {
      ride.p.z -= direction*dt
      const x = n.p.x
      city.update({dt,time:20+tick*dt,ride,p:ride.p})
      if (n.p.x===x) waiting++
      assert.ok(clearance(n.p,ride)>1.5)
    }
    assert.ok(waiting>120 && n.p.x>10)
  }
})

test('a walker at the sidewalk turnaround gives slow traffic room, then resumes uphill',()=>{
  for (const direction of [-1,1]) {
    const n = walker(10.4,-276,-1)
    const ride = car(10.4,-276-direction*8,Math.PI)
    const city = simulation([ride],[n])
    for (let tick=1; tick<=540; tick++) {
      ride.p.z = Math.max(-285,ride.p.z+direction*3*dt)
      city.update({dt,time:tick*dt,ride,p:ride.p})
      assert.ok(clearance(n.p,ride)>1.5)
    }
    assert.ok(n.dir===1 && n.p.z> -275 && Math.abs(n.p.x-11.3)<.06)
  }
})

test('a nearby bystander looks toward an opening car door and gives it space',()=>{
  const ride = car(-7.8,-272,Math.PI)
  const n = walker(-10.4,-277,1)
  const city = simulation([ride],[n])
  const transfer = {car:ride,enter:true,side:1,atDoor:{x:-9.184,z:-272.79}}
  for (let tick=1; tick<=360; tick++) {
    city.update({dt,time:tick*dt,ride,p:ride.p,transfer:tick<=96 ? transfer : null})
    if (tick===72) assert.ok(n.look>.25 && n.p.x< -10.7)
  }
  assert.ok(n.p.z> -269 && Math.abs(n.p.x+10.4)<.04 && Math.abs(n.look)<.01)
})

test('a driver joining the crowd from either side of a stopped car reaches the sidewalk',()=>{
  for (const side of [-1,1]) {
    const ride = car(3.4,-270)
    const route = passage(ride,{x:ride.p.x+side,z:-270},[ride],clearance)
    const crowd = [], city = simulation([ride],crowd)
    const n = walker(route.outside.x,route.outside.z,1)
    n.panic = 5
    crowd.push(n)
    const transfer = {car:ride,enter:true,side,atDoor:route.atDoor}
    for (let tick=1; tick<=480; tick++) {
      city.update({dt,time:tick*dt,ride,p:ride.p,transfer:tick<=92 ? transfer : null})
      assert.ok(clearance(n.p,ride)>=1.32)
    }
    assert.ok(n.p.z> -256 && Math.abs(n.p.x-11.3)<.05)
  }
})

test('a seeded promenade walker notices a passing car without stepping off the boardwalk',()=>{
  const {x,z,dir,alongX,route} = strolls(630)[0]
  const n = walker(x,z,dir,alongX,route)
  const ride = car(x-8,-285,Math.PI/2)
  const city = simulation([ride],[n])
  for (let tick=1; tick<=240; tick++) {
    ride.p.x += 3*dt
    city.update({dt,time:tick*dt,ride,p:ride.p})
    if (tick===90) assert.ok(n.look>.7)
    assert.ok(n.p.z< -289 && !wall(n.p.x,n.p.z,.36))
  }
  assert.ok(n.p.x<x-5 && Math.abs(n.look)<.01)
})
