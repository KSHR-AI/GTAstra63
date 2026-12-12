import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D} from 'three'
import {createDoorCheck,passage} from '../src/driving.js'
import {clearance} from '../src/traffic.js'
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
