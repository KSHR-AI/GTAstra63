import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {car} from '../src/car.js'
import {seedDistrict} from '../src/district.js'
import {applyPanelDamage} from '../src/panel-damage.js'
import {vehicleMotion} from '../src/vehicle-motion.js'
import {advanceVehicle} from '../src/vehicle-impact.js'
import {pose,passage} from '../src/driving.js'
import {createCableLine} from '../src/cable-line.js'
import {restorePositions,clearance,createTraffic} from '../src/traffic.js'
import {resetDistrict,ground,wall} from '../src/world.js'
import {directions,atDestination} from '../src/navigation.js'
import {motorworks,motorworksWaypoint,inBay,validate,lacquers,rims} from '../src/motorworks.js'
import {createCity} from '../src/city.js'
import {createPursuit} from '../src/pursuit.js'

test('one completed claim triggers patrols, ordinary entry and retrieval stay quiet, repair-only work is charged once',()=>{
  const {cars,setDamage}=fleet()
  let tick=1
  const events=[],modules={}
  const city=createCity({now:()=>tick,vehicleCount:cars.length,modules,
    onIncident:e=>{events.push(e);patrol.incident(e)}})
  const garage=motorworks({cars,city,setDamage})
  modules.garage={validate,snapshot:garage.snapshot,damaged:id=>!!cars[id].damage?.length}
  const patrol=createPursuit({city,cars,crowd:[]})
  const car=cars[55],entry={car,enter:true}
  garage.complete(entry,tick/60)
  assert.equal(patrol.active,false)
  assert.ok(garage.begin(entry,'claim',[]))
  assert.ok(garage.complete(entry,tick/60))
  garage.complete(entry,tick/60)
  assert.ok(patrol.active)
  assert.equal(events.length,1)
  assert.equal(city.reputation(car.p.x,car.p.z),-6)
  car.p.set(-30,0,41)
  tick++
  setDamage(car,[{x:.38,z:-2.24,force:.85}])
  assert.ok(garage.purchase(car,0,0,true))
  assert.equal(city.cash,95)
  assert.equal(car.damage.length,0)
  tick++
  assert.equal(garage.purchase(car,0,0,true),false)
  assert.equal(city.commit('garage',garage.snapshot(),{cost:25,repairId:55}),false)
  assert.ok(garage.purchase(car,1,1,false))
  tick++
  assert.equal(city.cash,30)
  assert.equal(garage.purchase(car,2,1,false),false)
  assert.deepEqual(garage.finish(car),[1,1])
  const leave={car,enter:false}
  assert.ok(garage.begin(leave,'store',[]))
  assert.ok(garage.complete(leave,tick/60))
  const saved=city.snapshot()
  garage.restore(null)
  assert.ok(city.restore(saved,tick))
  assert.ok(garage.restore(city.read('garage')))
  assert.equal(garage.stored(),car)
  assert.ok(garage.begin(entry,'retrieve',[]))
  assert.ok(garage.complete(entry,++tick/60))
  assert.equal(events.length,1)
  assert.equal(city.cash,30)
})

function fleet(stress=false){
  const cars=[],writes=[]
  seedDistrict({afterHours:true,stress,south:true,pedestrian(){},addCar(x,z,a,variant,color,auto=0){
    const obj=car(color,variant,cars.length)
    const vehicle={obj,p:obj.position.set(x,0,z),a,variant,color,auto}
    pose(vehicle)
    cars.push(vehicle)
  }})
  const city={cash:120,read:()=>null,commit(slot,next,{cost=0,event}={}){
    if(this.reject)return false
    assert.equal(slot,'garage')
    assert.ok(validate(next))
    writes.push({next,cost,event})
    this.cash-=cost
    return true
  }}
  function setDamage(c,marks){
    c.damage=marks
    applyPanelDamage(c.obj,marks)
  }
  const garage=motorworks({cars,city,setDamage})
  return {city,cars,garage,writes,setDamage}
}

for(const stress of [false,true])test('only the confirmed entry emits once, stress='+stress,()=>{
  const {cars,garage,writes}=fleet(stress)
  const id=stress?109:55,car=cars[id],action={car,enter:true}
  assert.equal(garage.available(cars[0],[]),false)
  assert.equal(garage.available(cars[2],[]),false)
  assert.equal(garage.available(car,[id]),false)
  assert.equal(garage.begin({car,enter:false},'claim',[]),false)
  garage.complete(action,1)
  assert.ok(garage.begin(action,'claim',[]))
  garage.complete({...action},2)
  garage.restore(null)
  garage.complete(action,3)
  assert.equal(writes.length,0)
  assert.ok(garage.begin(action,'claim',[]))
  garage.complete(action,4.123)
  garage.complete(action,5)
  assert.deepEqual(writes.map(w=>w.event),[
    {kind:'vehicle-taken',x:-6.56,z:45,tick:247,intensity:1,vehicleId:id}])
  assert.equal(garage.begin(action,'claim',[]),false)
  const record=garage.snapshot()
  assert.equal(garage.restore({...record,roster:stress?85:139}),false)
  assert.equal(garage.restore({...record,claimed:[0]}),false)
  record.claimed.length=0
  assert.deepEqual(garage.snapshot().claimed,[id])
})

for(const stress of [false,true])test('drive from Hyde to the enclosed bay, stress='+stress,t=>{
  resetDistrict(true)
  t.after(()=>resetDistrict())
  for(const radius of [.4,2.2]){
    for(let z=57;z>=37;z-=.2)assert.ok(!wall(-30,z,radius))
    assert.ok(wall(-30,34,radius))
    assert.ok(wall(-30,29,radius))
    for(const x of [-35,-25])assert.ok(wall(x,41,radius))
    assert.ok(!wall(-30,41,radius,Math.PI))
  }
  const route=directions(motorworksWaypoint,true)({x:1.1,z:71.7})
  assert.ok(!route.segments.some(s=>s.walk))
  assert.ok(atDestination(route,motorworksWaypoint))
  const {cars}=fleet(stress)
  const c=cars[0]
  const traffic=createTraffic({cars,crowd:[],pose,seed:630,tram:createCableLine()})
  let tick=0
  const step=()=>traffic.update({dt:1/60,time:++tick/60,ride:c,p:c.p})
  for(let i=0;i<153;i++)step()
  let speed=0,steer=0
  for(const [frames,f,r,brake] of [[6,1,0],[2,1,-1],[4,0,-1],[5,1,0],[3,0,0],[7,1,1],[8,0,0,true]]){
    for(let i=0;i<9*frames;i++){
      const m=vehicleMotion(c,speed,steer,f,r,brake,1/60)
      m.course=m.heading
      assert.equal(advanceVehicle(c,m,1/60,traffic.blocked)?.kind,undefined)
      speed=m.speed;steer=m.steering;pose(c);step()
    }
  }
  assert.equal(speed,0)
  assert.ok(inBay(c.p))
  assert.ok(Math.abs(c.p.y-ground(c.p.x,c.p.z))<.08)
  const saved={cars:cars.map(c=>({...c.p,a:c.a})),ride:0,player:c.p,yaw:c.a}
  assert.deepEqual(restorePositions(saved).cars[0],saved.cars[0])
  const door=passage(c,c.p,cars,clearance)
  assert.ok(door)
  saved.ride=-1
  saved.player=door.outside
  assert.deepEqual(restorePositions(saved).player,door.outside)
  const blocked=[-1,1].map(side=>({p:new Vector3(c.p.x+side*2,0,c.p.z),a:0}))
  assert.equal(passage(c,c.p,[c,...blocked],clearance),null)
  resetDistrict()
  assert.ok(wall(-30,41,2.2))
})

test('only the serviced registration changes, even after rejection, restore and LOD changes',()=>{
  const {cars,garage,writes,setDamage,city}=fleet()
  const c=cars[55],other=cars[59],old=c.color
  const damage=[{x:.38,z:-2.24,force:.85}]
  const pristine=c.obj.userData.cabin.geometry
  setDamage(c,damage)
  setDamage(other,damage)
  const dent=c.obj.userData.cabin.geometry
  assert.notEqual(dent,pristine)
  function inspect(material){
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader)
    return shader.uniforms
  }
  const paint=inspect(c.obj.userData.cabin.material).paint
  const far=inspect(c.obj.levels[2].object.material)
  const wheel=inspect(c.obj.userData.reflectionMaterials[2]).wheelTint
  garage.preview(c,1,1)
  assert.equal(c.color,old)
  assert.equal(paint.value.getHex(),lacquers[1][1])
  assert.equal(garage.purchase(c,1,1,true),false)
  c.p.set(-30,0,41)
  city.reject=true
  assert.equal(garage.purchase(c,1,1,true),false)
  assert.equal(c.obj.userData.cabin.geometry,dent)
  assert.equal(c.color,old)
  city.reject=false
  assert.ok(garage.purchase(c,1,1,true))
  assert.equal(c.obj.userData.cabin.geometry,pristine)
  assert.deepEqual(other.damage,damage)
  assert.equal(inspect(other.obj.userData.cabin.material).paint.value.getHex(),other.color)
  assert.equal(city.cash,30)
  assert.equal(garage.purchase(c,1,1,true),false)
  assert.equal(garage.purchase(c,2,1,false),false)
  assert.equal(writes.length,1)
  const leave={car:c,enter:false}
  assert.ok(garage.begin(leave,'store',[]))
  assert.ok(garage.complete(leave,2))
  const record=JSON.parse(JSON.stringify(garage.snapshot()))
  garage.restore(null)
  assert.equal(paint.value.getHex(),old)
  assert.ok(garage.restore(record))
  assert.equal(garage.stored(),c)
  assert.equal(far.paint.value.getHex(),c.color)
  assert.equal(wheel.value.getHex(),rims[1][1])
  assert.equal(far.wheelTint.value.getHex(),rims[1][1])
  const enter={car:c,enter:true}
  assert.ok(!garage.begin({...enter,car:other},'retrieve',[]))
  assert.ok(garage.begin(enter,'retrieve',[]))
  assert.ok(garage.complete(enter,3))
  assert.equal(garage.stored(),undefined)
  assert.equal(cars.length,85)
})

test('bounded state rejects duplicate identities, out-of-range choices and unexpected fields',()=>{
  const state={version:1,roster:139,claimed:[],stored:0,finishes:Array.from({length:139},(_,i)=>[i,1,3])}
  assert.ok(validate(state))
  assert.ok(JSON.stringify(state).length<12*1024)
  for(const bad of [{stored:-1},{stored:139},{extra:true},{claimed:[109,109]},
    {finishes:[[0,0,0],[0,1,1]]},{finishes:[[2,9,2]]},{finishes:[[1,1,4]]}]){
    assert.ok(!validate({...state,...bad}))
  }
})

test('a rejected claim grants nothing and restores cannot secure roaming traffic',()=>{
  const {city,cars,garage}=fleet()
  const action={car:cars[72],enter:true}
  city.reject=true
  assert.ok(garage.begin(action,'claim',[]))
  assert.equal(garage.complete(action,2),false)
  const state=garage.snapshot()
  assert.deepEqual(state.claimed,[])
  assert.equal(garage.restore({...state,stored:2}),false)
  assert.equal(garage.restore({...state,stored:0}),false)
  assert.equal(garage.restore({...state,finishes:[[2,1,1]]}),false)
  assert.deepEqual(garage.snapshot(),state)
})

test('all four real drivetrains retain distinct pickup and lift-off behavior',t=>{
  resetDistrict(true)
  t.after(()=>resetDistrict())
  const {cars,garage}=fleet()
  const gains=[],coasts=[]
  for(const id of [0,72,55,79]){
    const c=cars[id]
    c.a=0
    c.p.set(-30,0,41)
    pose(c)
    function run(speed,f){
      for(let i=0;i<60;i++)speed=vehicleMotion(c,speed,0,f,0,false,1/60).speed
      return speed
    }
    gains.push(run(0,1))
    coasts.push(run(10,0))
    assert.ok(garage.purchase(c,0,1,false))
    assert.equal(run(0,1),gains.at(-1))
    assert.equal(run(10,0),coasts.at(-1))
  }
  assert.ok(gains[3]>gains[0]&&gains[0]>gains[1]&&gains[1]>gains[2])
  assert.ok(coasts[2]>coasts[1]&&coasts[1]>coasts[0]&&coasts[0]>coasts[3])
})

test('one paused visit accepts separate quotes once each, including after a same-tick reload',()=>{
  const {cars,setDamage}=fleet()
  const receipts=[]
  const modules={}
  const city=createCity({now:()=>42,vehicleCount:cars.length,modules,feedback:(...m)=>receipts.push(m)})
  const garage=motorworks({cars,city,setDamage})
  modules.garage={validate,snapshot:garage.snapshot,damaged:id=>!!cars[id].damage?.length}
  const car=cars[0]
  car.p.set(-30,0,41)
  assert.ok(garage.purchase(car,1,0,false))
  assert.equal(city.cash,75)
  assert.equal(garage.purchase(car,1,0,false),false)
  const paint=city.snapshot()
  assert.ok(garage.purchase(car,1,1,false))
  const paid=city.snapshot()
  assert.equal(paid.last.purchase,42)
  assert.equal(paid.cash,55)
  assert.equal(garage.purchase(car,1,1,false),false)
  assert.equal(garage.purchase(car,2,2,false),false)
  assert.equal(garage.purchase(car,2,999,false),false)
  assert.deepEqual(city.snapshot(),paid)
  assert.ok(city.restore(JSON.parse(JSON.stringify(paid)),42))
  assert.ok(garage.restore(city.read('garage')))
  assert.deepEqual(garage.finish(car),[1,1])
  assert.equal(city.commit('garage',paint.modules.garage,{cost:45,quotedCash:120}),false)
  assert.equal(city.commit('garage',paint.modules.garage,{cost:20}),false)
  assert.equal(city.commit('garage',paid.modules.garage,{cost:20,quotedCash:55}),false)
  assert.equal(city.commit('garage',{...paid.modules.garage,claimed:[0]},{cost:20,quotedCash:55}),false)
  assert.equal(city.cash,55)
  assert.equal(receipts.length,2)
  setDamage(car,[{x:.38,z:-2.24,force:.85}])
  assert.ok(garage.purchase(car,1,1,true))
  assert.equal(garage.purchase(car,1,1,true),false)
  assert.equal(city.cash,30)
  assert.equal(receipts.length,3)
})
