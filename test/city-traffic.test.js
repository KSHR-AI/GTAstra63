import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D} from 'three'
import {createCity} from '../src/city.js'
import {createPursuit} from '../src/pursuit.js'
import {seedDistrict} from '../src/district.js'
import {createTraffic,restorePositions} from '../src/traffic.js'
import {advanceVehicle} from '../src/vehicle-impact.js'
import {pose} from '../src/driving.js'
import {afterHoursSave,snapshot,writeAfterHours} from '../src/saves.js'

function seed(stress,south,afterHours=false){
  const cars=[]
  seedDistrict({stress,south,afterHours,pedestrian(){},addCar(x,z,a,variant,color,auto=0){
    cars.push({p:{x,z},a,auto,variant,color})
  }})
  return {cars,player:{position:{x:-1.6,z:74}},yaw:0,pitch:.155,time:0}
}

for(const stress of [false,true])test('Hyde drivers change only on a fresh '+(stress?139:85)+'-car start',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const store=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)
  }})
  t.after(()=>previous?Object.defineProperty(globalThis,'localStorage',previous):delete globalThis.localStorage)
  const original=seed(stress,false),juniper=seed(stress,true),fresh=seed(stress,true,true)
  const count=stress?139:85
  assert.equal(fresh.cars.length,count)
  assert.equal(original.cars.length,count-2)
  const starts=list=>[2,8].map(i=>{const {p,a,auto}=list[i];return [p.x,p.z,a,auto]})
  assert.deepEqual(starts(original.cars),[[-243.4,-19,Math.PI,6],[-183.4,108,Math.PI,7]])
  assert.deepEqual(starts(juniper.cars),starts(original.cars))
  assert.deepEqual(starts(seed(stress,false,true).cars),starts(original.cars))
  assert.deepEqual(starts(fresh.cars),[[3.4,90,0,6],[3.4,101,0,7]])
  for(const [i,car] of original.cars.entries()){
    const current=fresh.cars[i]
    if(i===2||i===8)assert.deepEqual({...current,p:car.p,a:car.a},car)
    else assert.deepEqual(current,car)
  }
  const initial=snapshot(fresh)
  const latest=snapshot(juniper)
  store.set('astra.free-roam',JSON.stringify(latest))
  assert.deepEqual(afterHoursSave(count,initial).data.cars,latest.cars)
  // A legacy trip has already moved both cars. No inferred rerouting on load.
  original.cars[2].p.z+=3
  original.cars[8].p.z-=4
  const imported=snapshot(original)
  const raw=JSON.stringify(imported)
  store.set('astra.free-roam',raw)
  const upgraded=afterHoursSave(count,initial).data
  assert.deepEqual(upgraded.cars.slice(0,count-2),imported.cars)
  assert.deepEqual(upgraded.cars.slice(-2),initial.cars.slice(-2))
  assert.deepEqual(restorePositions(upgraded).cars,upgraded.cars)
  assert.deepEqual(restorePositions(initial).cars,initial.cars)
  fresh.cars.splice(0,count-2,...original.cars)
  fresh.city=createCity({now:()=>0,vehicleCount:count}).snapshot()
  assert.ok(writeAfterHours(fresh))
  assert.deepEqual(afterHoursSave(count,initial).data.cars,upgraded.cars)
  assert.equal(store.get('astra.free-roam'),raw)
})

test('only a substantial parked impact yields one city reaction and no charge or permanent obstruction',()=>{
  for(const speed of [2,20]){
    const cars=[34.48,30].map(z=>{
      const obj=new Object3D()
      obj.userData={drive(){},contact(){}}
      const car={obj,p:obj.position.set(6.55,0,z),auto:0,a:0}
      pose(car)
      return car
    })
    const events=[]
    const city=createCity({now:()=>1,vehicleCount:cars.length,onIncident:e=>{events.push(e);chase.incident(e)}})
    const chase=createPursuit({cars,crowd:[],city})
    const traffic=createTraffic({cars,crowd:[],pose,onIncident:city.emit})
    const ride=cars[0],dt=1/60
    const hit=advanceVehicle(ride,{speed,heading:0,course:0},dt,traffic.blocked)
    assert.equal(hit.other,cars[1])
    traffic.deflect(hit,dt,ride)
    traffic.deflect(hit,dt,ride)
    assert.equal(events.length,speed===2?0:1)
    assert.equal(chase.active,speed===20)
    assert.equal(chase.impact(hit,speed,dt),false)
    assert.equal(city.cash,120)
    assert.equal(traffic.incidents.length,events.length)
    if(events.length)assert.equal(events[0].vehicleId,1)
    for(let tick=1;tick<=1900;tick++)traffic.update({time:tick*dt,dt,ride,p:ride.p})
    assert.equal(traffic.incidents.length,0)
    assert.ok(!cars[1].hazard)
    assert.ok(city.payForward(18,90))
    assert.ok(city.reputation(0,74)>0)
  }
})
