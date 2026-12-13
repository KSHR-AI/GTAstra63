import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D} from 'three'
import {car} from '../src/car.js'
import {person} from '../src/person.js'
import {blocksTram,createCableLine} from '../src/cable-line.js'
import {createDoorCheck,passage,pose,beginTransfer,stepTransfer} from '../src/driving.js'
import {clearance,createTraffic} from '../src/traffic.js'
import {atDestination,directions,instruction,sights} from '../src/navigation.js'

function parked(x,z=-272){
  const obj=new Object3D()
  return {obj,p:obj.position.set(x,0,z),a:0}
}

test('the stationary Sea lion dock handoff follows either door, traffic and the tram',()=>{
  const car=parked(0),left=parked(-2.6),right=parked(2.6)
  const cars=[car,left,right],tram=parked(-3,-210)
  const open=createDoorCheck(cars,clearance,tram)
  const route=directions(sights.find(place=>place.name==='Sea lion dock'),true)(car.p)
  function check(side){
    assert.equal(passage(car,car.p,cars,clearance,tram)?.side,side)
    const blocked=!open(car)
    assert.equal(blocked,side===undefined)
    const stopped=instruction(route,0,0,blocked)
    assert.equal(stopped.control,blocked?undefined:'KeyE')
    assert.equal(stopped.text,blocked?'Reposition car':'Exit and walk')
    assert.equal(instruction(route,0,6,blocked).control,'Space')
  }
  check(undefined)
  right.p.z=-255
  check(1)
  right.p.z=-272
  left.p.z=-255
  check(-1)
  tram.p.z=-272
  check(undefined)
  tram.p.z=-210
  check(-1)
})

test('a nearby selected car stays pending until a door is usable, even without a new route',()=>{
  const car=parked(0),left=parked(-2.6),right=parked(2.6),walker={x:0,z:-268.5}
  const cars=[car,left,right],open=createDoorCheck(cars,clearance)
  const route=directions({name:'Alta Coupe',id:0,plate:'BAY63',x:0,z:-272,walk:true},false)(walker)
  for(const z of [-272,-255,-272]){
    right.p.z=z
    const blocked=!open(car)
    assert.equal(blocked,!passage(car,walker,cars,clearance))
    assert.equal(atDestination(route,walker,true,0,blocked),z===-255)
    assert.equal(atDestination(route,walker,true,1,blocked),false)
    if(blocked)assert.equal(instruction(route,0,0,blocked).text,'Doors blocked')
  }
})

test('the door preview refreshes after turning or repositioning and skips distant traffic',()=>{
  const car=parked(0),distant=parked(60),cars=[car,parked(-2.6),parked(2.6),distant]
  const open=createDoorCheck(cars,(p,c)=>{
    assert.notEqual(c,distant)
    return clearance(p,c)
  })
  assert.equal(open(car),false)
  car.a=Math.PI/2
  car.obj.rotation.y=-car.a
  assert.equal(open(car),true)
  car.a=car.obj.rotation.y=0
  assert.equal(open(car),false)
  car.p.z=-265
  assert.equal(open(car),true)
})

test('a cached preview rechecks the landing as traffic and the tram pass',()=>{
  const car=parked(.54,32),right=parked(3.14,32),left=parked(-2.9,32)
  const cars=[car,right,left],tram=parked(-3,80)
  const open=createDoorCheck(cars,clearance,tram)
  function check(expected){
    assert.equal(open(car),expected)
    const route=passage(car,car.p,cars,clearance,tram)
    assert.equal(route?.side,expected?-1:undefined)
    if(route){
      assert.ok(!blocksTram(tram,route.outside))
      assert.ok(cars.every(c=>clearance(route.outside,c)>=1.28))
    }
  }
  // The left landing is 1.26 m from the other car's spine.
  check(false)
  left.p.x-=.04
  check(true)
  // At x=-1.64 the walker would overlap the passing cable car by 3 cm.
  tram.p.z=32
  check(true)
  car.p.x-=.1
  left.p.x-=.1
  check(false)
  tram.p.z=80
  check(true)
})

test('the sloped landing beside another parked car needs full walking clearance',()=>{
  const coupe=parked(60,150),other=parked(56.58,150)
  coupe.obj.userData.contact=()=>{}
  pose(coupe)
  const route=passage(coupe,coupe.p,[coupe,other],clearance)
  assert.equal(route.side,1)
  assert.ok(clearance(route.outside,other)>=1.28)
})

for(const cable of [false,true])test(`the approaching ${cable?'tram':'car'} yields to the landing throughout an exit`,()=>{
  const coupe=cable?parked(0,40):parked(66.6,150)
  coupe.obj=car()
  coupe.obj.position.copy(coupe.p)
  coupe.p=coupe.obj.position
  pose(coupe)
  const tram=cable?createCableLine():null
  const other=parked(63.4,162)
  other.auto=other.velocity=7
  other.obj.userData={contact(){},drive(){}}
  const cars=cable?[coupe]:[coupe,other]
  const traffic=createTraffic({cars,crowd:[],tram,pose,seed:630})
  const actor=person(),p=actor.position
  const route=passage(coupe,coupe.p,cars,clearance,tram)
  assert.equal(route.side,-1)
  const exit=beginTransfer(coupe,actor,route,false)
  for(let i=1;i<=120;i++){
    const dt=1/60,time=i*dt
    const done=stepTransfer(exit,actor,dt,time)
    traffic.update({time,dt,transfer:done?null:exit,p})
    assert.ok(!blocksTram(tram,route.outside))
    assert.ok(cars.every(c=>clearance(route.outside,c)>=1.28))
    if(done)break
  }
  assert.ok(p.distanceTo(route.outside)<1e-6)
  assert.ok(cable?tram.p.z>32:other.p.z<162)
})
