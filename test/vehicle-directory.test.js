import test from 'node:test'
import assert from 'node:assert/strict'
import {seedDistrict} from '../src/district.js'
import {park,parkingSpots} from '../src/vehicle-directory.js'
import {vehicleMotion} from '../src/vehicle-motion.js'
import {car} from '../src/car.js'
import {loadSave,resumeRestart,snapshot,stageRestart,validSave,writeSave} from '../src/saves.js'

function district(stress=false){
  const cars=[]
  seedDistrict({stress,pedestrian(){},addCar(x,z,a,variant,color,auto=0){
    cars.push({p:{x,z},a,variant,color,auto,obj:{userData:{plate:'ID'+cars.length}}})
  }})
  const last=cars.at(-1)
  last.obj=car(last.color,last.variant,cars.length-1)
  return {cars,player:{position:{x:-1.6,z:74}},ride:null,yaw:0,pitch:.15,time:120}
}

function storage(t){
  for(const key of ['sessionStorage','localStorage']){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key)
    const entries=new Map()
    Object.defineProperty(globalThis,key,{configurable:true,value:{
      getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)
    }})
    t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key])
  }
}

test('the map identifies each model and follows parked cars between blocks',()=>{
  for(const stress of [false,true]){
    const {cars}=district(stress)
    const last=cars.length-1
    const places=parkingSpots(cars,[],null)
    assert.deepEqual(places.map(p=>p.name),['Alta Coupe','Marina Estate','Pacific Sedan'])
    assert.equal(places[1].id,last)
    assert.equal(places[1].z,-279)
    if(!stress)assert.equal(places[1].plate,'GFR636')
    cars[last].p={x:-6.55,z:79.36}
    const history=park(park(park([],last),0),last)
    assert.deepEqual(history,[last,0])
    const moved=parkingSpots(cars,history,null)
    assert.equal(moved[0].plate,places[1].plate)
    assert.equal(moved[0].z,79.36)
    assert.deepEqual(moved.map(p=>p.id),[last,0,places[2].id])
    const traffic=cars.findIndex(c=>c.auto)
    assert.deepEqual(parkingSpots(cars,[traffic,...history],cars[last]).map(p=>p.id),[0,places[2].id])
  }
})

for(const size of [55,59])test(size+'-car saves and update restarts leave occupied wharf bays intact',t=>{
  storage(t)
  const state=district()
  const initial=snapshot(state)
  state.cars.length=size
  state.cars[0].p={x:-6.6,z:-279}
  state.ride=state.cars[0]
  assert.ok(writeSave(state))
  const original=localStorage.getItem('astra.free-roam')
  assert.ok(stageRestart(state,'old'))
  for(const saved of [loadSave(60,initial),resumeRestart(60,'new',initial)]){
    assert.ok(validSave(saved,60))
    assert.equal(saved.ride,0)
    assert.deepEqual(saved.cars.slice(0,size),JSON.parse(original).cars)
    const wharf=saved.cars.at(-1)
    assert.equal(wharf.x,-6.6)
    assert.ok(Math.abs(wharf.z+279)>=4.7&&wharf.z<-250)
  }
  assert.equal(resumeRestart(60,'new',initial),null)
  assert.equal(localStorage.getItem('astra.free-roam'),original)
})

test('only parked IDs can be restored, and the selected cabin survives a manual save',t=>{
  storage(t)
  const state=district()
  state.ride=state.cars[59]
  state.recent=[0,56]
  state.inside=true
  assert.ok(writeSave(state))
  state.recent.reverse()
  const saved=loadSave(60)
  assert.deepEqual(saved.recent,[0,56])
  assert.equal(saved.ride,59)
  assert.equal(saved.inside,true)
  const traffic=state.cars.findIndex(c=>c.auto)
  for(const recent of [[59],[60],[traffic],[0,0],[-1],[2.1],['0'],false]){
    assert.equal(validSave({...saved,recent},60),false)
  }
  assert.equal(validSave({...saved,inside:'yes'},60),false)
})

test('the estate holds at rest, coasts downhill and steers more slowly than the coupe',()=>{
  const run=(variant,slope,v=10,gas=0,brake=false)=>vehicleMotion({
    variant,a:0,obj:{rotation:{x:slope}}
  },v,0,gas,1,brake,1/60)
  const level=run(2,0)
  assert.equal(run(2,-.3,0).speed,0)
  assert.ok(run(2,.25).speed<level.speed)
  assert.ok(run(2,-.25).speed>level.speed)
  assert.ok(run(2,-.25,10,0,true).speed<level.speed)
  assert.ok(run(2,0,10,1).speed<run(0,0,10,1).speed)
  assert.ok(level.steering<run(0,0).steering)
  assert.ok(level.heading>0&&run(2,0,-5).heading<0)
})
