import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D} from 'three'
import {pose} from '../src/driving.js'
import {advanceVehicle} from '../src/vehicle-impact.js'
import {createTraction,vehicleMotion} from '../src/vehicle-motion.js'

const dt=1/60
const car=(pitch=0,variant=3)=>({a:0,variant,obj:{rotation:{x:pitch}}})

test('Cabrillo pulls away on a grade, brakes to zero and engages reverse from rest',()=>{
  const run=(v,pitch,f=0,brake=false)=>vehicleMotion(car(pitch),v,0,f,0,brake,dt).speed
  for(const f of [0,1]){
    assert.ok(run(10,-.3,f)>run(10,0,f))
    assert.ok(run(10,0,f)>run(10,.3,f))
  }
  assert.equal(run(0,-.3),0)
  assert.ok(run(-8,.3,-1)<run(-8,0,-1))
  let speed=0
  for(let i=0;i<300;i++)speed=run(speed,0,1)
  assert.equal(speed,42)
  assert.ok(run(speed,.3,1,true)<run(speed,.3))
  let distance=0
  for(let i=0;i<90;i++){
    speed=run(speed,-.3,1,true)
    distance+=speed*dt
  }
  assert.equal(speed,0)
  assert.ok(distance<30)

  const slide=createTraction(),ride=car(.25)
  const reverse=v=>slide.step(ride,v,1,-.6,1,false,false,0,dt)
  const stop=reverse(.1)
  assert.equal(stop.speed,0)
  assert.equal(stop.heading,ride.a)
  assert.equal(slide.brake,.6)
  assert.equal(slide.throttle,0)
  const backing=reverse(stop.speed)
  assert.ok(backing.speed<0&&backing.heading<ride.a)
  assert.equal(slide.brake,0)
  assert.equal(slide.throttle,.6)
  for(let i=0;i<100;i++)speed=run(speed,0,-1)
  assert.equal(speed,-12)
  slide.reset()
  assert.equal(slide.throttle,0)
})

test('a short steering tap turns in quickly, centers faster at speed and leaves power for exit',()=>{
  function tap(speed,variant){
    const ride=car(0,variant)
    let steering=0,initial
    for(let tick=0;tick<30;tick++){
      const m=vehicleMotion(ride,speed,steering,1,tick<6?1:0,false,dt)
      speed=m.speed
      steering=m.steering
      ride.a=m.heading
      if(tick===5)initial=ride.a
    }
    return {initial,angle:ride.a,steering}
  }
  const city=tap(10,3),fast=tap(42,3)
  assert.ok(city.initial>tap(10,0).initial)
  assert.ok(city.angle>.13&&city.angle<.2)
  assert.ok(fast.angle>.04&&fast.angle<city.angle/2)
  assert.ok(fast.steering<city.steering&&city.steering<.01)
  const pull=r=>vehicleMotion(car(),20,r,1,r,false,dt).speed
  assert.ok(pull(0)>pull(.5)&&pull(.5)>pull(1)&&pull(1)>20)
  assert.equal(pull(-1),pull(1))
})

test('the rear wheels regain grip sooner on dry streets and both brakes hold on a hill',()=>{
  function sweep(wet){
    const ride=car(),slide=createTraction()
    let speed=20,steering=0,remaining
    for(let tick=0;tick<135;tick++){
      const lever=tick<44
      const m=slide.step(ride,speed,steering,1,lever?1:0,false,lever,wet,dt)
      assert.ok(Math.abs(m.heading-ride.a)<.06)
      if(tick===43)assert.ok(slide.gripLoss>.9&&m.heading-m.course>.65)
      if(tick===53)assert.equal(slide.lock,0)
      if(tick===71)remaining=slide.slip
      speed=m.speed
      steering=m.steering
      ride.a=m.heading
    }
    assert.equal(slide.gripLoss,0)
    assert.equal(slide.slip,0)
    return remaining
  }
  const dry=sweep(0),wet=sweep(1)
  assert.ok(dry>0&&dry<wet)
  const slide=createTraction(),ride=car(-.3)
  let speed=12
  for(let i=0;i<30;i++)speed=slide.step(ride,speed,0,1,0,true,true,1,dt).speed
  assert.equal(speed,0)
  assert.equal(slide.brake,1)
  assert.equal(slide.throttle,0)
})

test('a keyboard turn from Hyde follows the cross street to the next junction',()=>{
  const obj=new Object3D(),slide=createTraction()
  obj.userData.contact=()=>{}
  const ride={obj,p:obj.position.set(0,0,90),a:0,variant:3}
  pose(ride)
  let speed=0,steering=0
  function drive(ticks,f,r,brake=false){
    for(let i=0;i<ticks;i++){
      const motion=slide.step(ride,speed,steering,f,r,brake,false,0,dt)
      assert.equal(advanceVehicle(ride,motion,dt,()=>false),null)
      pose(ride)
      assert.ok(Math.min(Math.abs(ride.p.x),Math.abs(ride.p.z-60))<3)
      speed=motion.speed
      steering=motion.steering
    }
  }
  drive(111,1,0)
  drive(50,0,1)
  drive(110,1,0)
  drive(70,0,0,true)
  assert.equal(speed,0)
  assert.ok(Math.abs(ride.a-Math.PI/2)<.03)
  assert.ok(Math.hypot(ride.p.x-60,ride.p.z-60)<5)
})
