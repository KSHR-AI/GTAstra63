import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTraction,vehicleMotion} from '../src/vehicle-motion.js'
import {createController} from '../src/settings.js'

const dt=1/60
const car=(variant,slope=0)=>({a:0,variant,obj:{rotation:{x:slope}}})

test('steering, coasting and the foot brake keep the existing route on all surfaces',()=>{
  for(const variant of [0,1,2])for(const wet of [0,.36,1]){
    const ride=car(variant,-.19),traction=createTraction()
    let speed=0,steering=0
    for(let tick=0;tick<360;tick++){
      const throttle=tick<130?1:tick<190?0:-1
      const inputs=[ride,speed,steering,throttle,Math.sin(tick*.05),tick>300]
      const original=vehicleMotion(...inputs,dt)
      const result=traction.step(...inputs,false,wet,dt)
      assert.deepEqual(result,{...original,course:original.heading})
      assert.equal(traction.gripLoss,0)
      speed=result.speed
      steering=result.steering
      ride.a=result.heading
    }
  }
})

function sweep(variant,wet,side,counter=0){
  const ride=car(variant),traction=createTraction()
  let speed=20,steering=0
  const samples=[]
  for(let t=1;t<=180;t++){
    const lever=t<=44
    const steer=lever?side:t<=56?counter:0
    const m=traction.step(ride,speed,steering,1,steer,false,lever,wet,dt)
    assert.ok(Math.abs(m.heading-ride.a)<.06)
    assert.ok(Math.abs(m.heading-m.course-traction.slip)<1e-8)
    if(lever)assert.ok(m.speed<speed)
    speed=m.speed
    steering=m.steering
    ride.a=m.heading
    samples[t]={...m,...traction}
  }
  return samples
}

test('rear lock creates directional slip, countersteering catches the turn and dry pavement restores grip sooner',()=>{
  for(const variant of [0,1,2]){
    const right=sweep(variant,0,1),left=sweep(variant,0,-1)
    const wet=sweep(variant,1,1),counter=sweep(variant,0,1,-1)
    assert.ok(right[1].lock>0 && right[1].lock<1)
    assert.equal(right[44].lock,1)
    assert.ok(right[44].slip>.65 && right[44].course>0)
    assert.ok(right[44].gripLoss>.9)
    assert.equal(right[44].slip,-left[44].slip)
    assert.equal(right[44].course,-left[44].course)
    assert.ok(counter[75].heading<right[75].heading-.2)
    assert.ok(wet[44].speed>right[44].speed)
    assert.ok(wet[72].slip>right[72].slip)
    for(const run of [right,left,wet,counter]){
      assert.equal(run[60].lock,0)
      assert.equal(run[180].gripLoss,0)
      assert.equal(run[180].course,run[180].heading)
    }
  }
})

test('the handbrake holds a car at rest on a hill and never reverses it',()=>{
  for(const variant of [0,1,2])for(const direction of [-1,1]){
    const grip=createTraction(),ride=car(variant,-direction*.31)
    let v=9*direction
    for(let i=0;i<300;i++){
      const m=grip.step(ride,v,.4,-direction,1,false,true,1,dt)
      assert.ok(direction*m.speed>=0 && Math.abs(m.speed)<=Math.abs(v))
      ride.a=m.heading
      v=m.speed
    }
    assert.ok(v===0 && grip.gripLoss===0 && grip.slip===0 && grip.yawRate===0)
    assert.equal(grip.lock,1)
    grip.reset()
    assert.equal(grip.lock,0)
    const move=grip.step(ride,0,0,1,0,false,false,0,dt)
    assert.ok(move.speed>0 && move.heading===move.course)
  }
})

test('the controller handbrake stays held on B and does not bind to stick presses',t=>{
  const buttons=Array.from({length:16},()=>({pressed:false,value:0}))
  const before=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
    getGamepads:()=>[{mapping:'standard',axes:[],buttons}]
  }})
  t.after(()=>before?Object.defineProperty(globalThis,'navigator',before):delete globalThis.navigator)
  const read=createController()
  buttons[10].pressed=true
  assert.equal(read().handbrake,false)
  buttons[1].pressed=true
  assert.equal(read().handbrake,true)
  assert.equal(read().handbrake,true)
  buttons[1].pressed=false
  assert.equal(read().handbrake,false)
})
