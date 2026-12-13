import test from 'node:test'
import assert from 'node:assert/strict'
import {seedDistrict} from '../src/district.js'
import {directions,waypoint} from '../src/navigation.js'
import {loadSave,snapshot,validSave} from '../src/saves.js'
import {southEnd,waterworks} from '../src/south-ridge.js'
import {createTraffic} from '../src/traffic.js'
import {advanceVehicle} from '../src/vehicle-impact.js'
import {ground,wall} from '../src/world.js'

const loop=[[0,282],[0,480],[60,480],[60,300],[0,300],[0,282]]

test('player collision follows the loop in both directions and stops at the retaining walls',()=>{
  for(const points of [loop,loop.slice().reverse()]){
    const car={p:{x:points[0][0],z:points[0][1]},a:0}
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i],dx=x-car.p.x,dz=z-car.p.z
      const steps=Math.round(Math.hypot(dx,dz)*4)
      const heading=Math.atan2(dx,-dz)
      for(let k=0;k<steps;k++){
        const before=ground(car.p.x,car.p.z)
        assert.equal(advanceVehicle(car,{heading,course:heading,speed:6},1/24,()=>false),null)
        assert.ok(Math.abs(ground(car.p.x,car.p.z)-before)<.05)
      }
      assert.ok(Math.hypot(car.p.x-x,car.p.z-z)<1e-7)
    }
  }
  assert.equal(wall(0,490,2.2,Math.PI),true)
  assert.equal(wall(131,450,2.2,0),false)
  assert.equal(wall(132,450,2.2,0),true)
  assert.equal(wall(150,295,.4),true)
  assert.equal(wall(30,450,.4),true)
  assert.equal(wall(30,437,.4),false)
  assert.equal(wall(0,southEnd,.4),true)
})

test('atlas routes to the forecourt around solid lots and marks the final stretch on foot',()=>{
  const current={x:0,z:288}
  for(const inCar of [true,false]){
    const route=directions(waterworks,inCar)(current)
    assert.equal(route.segments.at(-1).name,waterworks.name)
    assert.equal(route.segments.at(-1).walk,true)
    for(const {from,to,meters,walk} of route.segments)for(let i=0;i<=Math.ceil(meters);i++){
      const t=i/Math.ceil(meters)
      assert.ok(!wall(from.x+(to.x-from.x)*t,from.z+(to.z-from.z)*t,inCar&&!walk?2.2:.4))
    }
  }
  assert.deepEqual(waypoint({x:82,z:482}),{x:82,z:480,name:'Reservoir Avenue'})
})

function district(stress,south){
  const cars=[],crowd=[]
  seedDistrict({stress,south,addCar(x,z,a,variant,color,auto=0,ridge=false){
    cars.push({p:{x,z},a,variant,color,auto,ridge,obj:{userData:{drive(){}}}})
  },pedestrian(x,z,dir,alongX,route){
    crowd.push({p:{x,z},dir,alongX,route,obj:{rotation:{},userData:{animate(){}}}})
  }})
  return {cars,crowd}
}

test('the new district appends deterministic local traffic after the original saves and replays',()=>{
  for(const stress of [false,true]){
    const original=district(stress,false),expanded=district(stress,true)
    assert.deepEqual(expanded.cars.slice(0,-2).map(c=>c.p),original.cars.map(c=>c.p))
    const position={x:-1.6,z:74}
    const save=cars=>snapshot({cars,player:{position},yaw:0,pitch:0,time:0})
    const legacy=save(original.cars)
    const previous=globalThis.localStorage
    globalThis.localStorage={getItem:()=>JSON.stringify(legacy)}
    try{
      const loaded=loadSave(expanded.cars.length,save(expanded.cars))
      assert.deepEqual(loaded.cars.slice(0,-2),legacy.cars)
      assert.ok(validSave({...loaded,player:{x:15,z:468}},expanded.cars.length))
      assert.ok(!validSave({...loaded,player:{x:153,z:468}},expanded.cars.length))
      assert.ok(!validSave({...loaded,player:{x:15,z:southEnd+1}},expanded.cars.length))
    }finally{globalThis.localStorage=previous}
  }

  const {cars,crowd}=district(false,true)
  const driver=cars.at(-1),locals=crowd.slice(-5),p={x:0,z:337}
  const sim=createTraffic({cars:cars.slice(-2),crowd:locals,pose(){},seed:630})
  let corners=0,heading=driver.a
  const origin=locals.map(n=>({...n.p}))
  const travel=locals.map(()=>0)
  for(let i=1;i<=7200;i++){
    sim.update({p,dt:1/60,time:i/60})
    assert.ok(!wall(driver.p.x,driver.p.z,2.2,driver.a))
    const arm=Math.floor(driver.a/(Math.PI/2)+1e-6)
    if(arm>heading)corners++
    heading=arm
    locals.forEach((n,i)=>{
      assert.ok(n.p.z>300 && !wall(n.p.x,n.p.z,.36))
      travel[i]=Math.max(travel[i],Math.hypot(n.p.x-origin[i].x,n.p.z-origin[i].z))
    })
  }
  assert.ok(corners>=4,`only ${corners} corners, ended at ${JSON.stringify(driver.p)}`)
  assert.ok(travel.every(distance=>distance>10))
})
