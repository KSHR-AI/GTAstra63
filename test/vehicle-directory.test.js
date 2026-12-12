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
  const id=stress?113:59, estate=cars[id]
  estate.obj=car(estate.color,estate.variant,id)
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
    const estate=stress?113:59
    const places=parkingSpots(cars,[],null)
    assert.deepEqual(places.map(p=>p.name),['Alta Coupe','Marina Estate','Pacific Sedan','Cabrillo Roadster'])
    assert.equal(places[1].id,estate)
    assert.equal(places[1].z,-279)
    if(!stress)assert.equal(places[1].plate,'GFR636')
    cars[estate].p={x:-6.55,z:79.36}
    const history=park(park(park([],estate),0),estate)
    assert.deepEqual(history,[estate,0])
    const moved=parkingSpots(cars,history,null)
    assert.equal(moved[0].plate,places[1].plate)
    assert.equal(moved[0].z,79.36)
    assert.deepEqual(moved.map(p=>p.id),[estate,0,places[2].id,places[3].id])
    const traffic=cars.findIndex(c=>c.auto)
    assert.deepEqual(parkingSpots(cars,[traffic,...history],cars[estate]).map(p=>p.id),[0,places[2].id,places[3].id])
  }
})

test('Taylor Street bays keep both traffic rosters clear and preserve the Hyde roadster ID',()=>{
  for(const stress of [false,true]){
    const {cars}=district(stress)
    const first=stress?133:79
    assert.equal(cars.length,first+4)
    assert.equal(cars[first-1].variant,3)
    assert.deepEqual(cars[first-1].p,{x:6.55,z:84})
    assert.equal(cars[first].variant,3)
    assert.deepEqual(cars[first].p,{x:126.55,z:39.5})
    for(const c of cars.slice(first)){
      assert.equal(c.auto,0)
      assert.equal(c.a,c.p.x>120?0:Math.PI)
      for(const other of cars){
        if(other===c||other.auto||Math.abs(c.p.x-other.p.x)>2.2)continue
        assert.ok(Math.abs(c.p.z-other.p.z)>7)
      }
    }
  }
})

for(const size of [55,59])test(size+'-car saves and update restarts leave occupied wharf bays intact',t=>{
  storage(t)
  const state=district()
  const initial=snapshot(state), count=initial.cars.length
  state.cars.length=size
  state.cars[0].p={x:-6.6,z:-279}
  state.ride=state.cars[0]
  assert.ok(writeSave(state))
  const original=localStorage.getItem('astra.free-roam')
  assert.ok(stageRestart(state,'old'))
  for(const saved of [loadSave(count,initial),resumeRestart(count,'new',initial)]){
    assert.ok(validSave(saved,count))
    assert.equal(saved.ride,0)
    assert.deepEqual(saved.cars.slice(0,size),JSON.parse(original).cars)
    const wharf=saved.cars[59]
    assert.equal(wharf.x,-6.6)
    assert.ok(Math.abs(wharf.z+279)>=4.7&&wharf.z<-250)
  }
  assert.equal(resumeRestart(count,'new',initial),null)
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
  const count=state.cars.length, saved=loadSave(count)
  assert.deepEqual(saved.recent,[0,56])
  assert.equal(saved.ride,59)
  assert.equal(saved.inside,true)
  const traffic=state.cars.findIndex(c=>c.auto)
  for(const recent of [[59],[count],[traffic],[0,0],[-1],[2.1],['0'],false]){
    assert.equal(validSave({...saved,recent},count),false)
  }
  assert.equal(validSave({...saved,inside:'yes'},count),false)
})

test('older rosters keep the active estate, parking history and occupied Bay Street spots',t=>{
  storage(t)
  for(const stress of [false,true]){
    const state=district(stress)
    const initial=snapshot(state), count=initial.cars.length
    const size=stress?114:60, occupied=size+8
    state.cars.length=size
    state.cars[0].p={x:initial.cars[occupied].x,z:initial.cars[occupied].z}
    state.cars[0].a=-Math.PI/2
    state.ride=state.cars[size-1]
    state.ride.p={x:-6.55,z:79.36}
    state.recent=[0]
    assert.ok(writeSave(state))
    const saved=loadSave(count,initial)
    assert.ok(validSave(saved,count))
    assert.equal(saved.ride,size-1)
    assert.deepEqual(saved.recent,[0])
    assert.deepEqual(saved.cars.slice(0,size),snapshot(state).cars)
    for(let i=size;i<count;i++){
      if(i!==occupied)assert.deepEqual(saved.cars[i],initial.cars[i])
    }
    const relocated=saved.cars[occupied]
    assert.equal(relocated.z,state.cars[0].p.z)
    assert.equal(relocated.a,-Math.PI/2)
    assert.ok(Math.abs(relocated.x-state.cars[0].p.x)>4.46)
    assert.equal(loadSave(stress?83:137,initial),null)
  }
})

for(const size of [78,79,132,133])test(size+'-car saves and restarts relocate only the blocked roadster',t=>{
  storage(t)
  const state=district(size>100)
  const initial=snapshot(state), count=initial.cars.length
  const target=state.cars[size]
  assert.equal(target.variant,3)
  state.cars.length=size
  state.cars[0].p={...target.p}
  state.cars[0].a=target.a
  state.ride=state.cars[0]
  state.recent=[size-1]
  assert.ok(writeSave(state))
  assert.ok(stageRestart(state,'old'))
  for(const saved of [loadSave(count,initial),resumeRestart(count,'new',initial)]){
    assert.ok(validSave(saved,count))
    assert.deepEqual(saved.cars.slice(0,size),snapshot(state).cars)
    assert.deepEqual(saved.cars.slice(size+1),initial.cars.slice(size+1))
    assert.deepEqual(saved.recent,state.recent)
    assert.equal(saved.ride,0)
    const {x,z}=saved.cars[size]
    assert.ok(Math.hypot(x-target.p.x,z-target.p.z)>4.6)
  }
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
