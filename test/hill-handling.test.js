import test from 'node:test'
import assert from 'node:assert/strict'
import {createTraction,stoppedForExit,vehicleMotion,vehicleProfiles} from '../src/vehicle-motion.js'
import {createController} from '../src/settings.js'
import {Object3D} from 'three'
import {pose} from '../src/driving.js'
import {createSlideDrive,measureSlide,startTurn,stopTurn} from '../src/slide-drive.js'
import {height} from '../src/street-surface.js'

const dt=1/60
const hill=Math.atan((height(0,35)-height(0,25))/10)
const car=(variant,pitch)=>({variant,a:0,obj:{rotation:{x:pitch}}})

test('a Hyde grade changes coasting and powered travel in both gears, without rolling away at rest',()=>{
  for(const variant of vehicleProfiles.keys())for(const dir of [1,-1]){
    const coast=pitch=>{
      const ride=car(variant,pitch)
      assert.equal(vehicleMotion(ride,0,0,0,0,false,dt).speed,0)
      let v=dir*10
      for(let i=0;i<60;i++)v=vehicleMotion(ride,v,0,0,0,false,dt).speed
      return dir*v
    }
    assert.ok(coast(-dir*hill)>coast(0)+1)
    assert.ok(coast(0)>coast(dir*hill)+1)
    const drive=pitch=>dir*vehicleMotion(car(variant,pitch),dir*7,0,dir,0,false,dt).speed
    assert.ok(drive(-dir*hill)>drive(0)&&drive(0)>drive(dir*hill))
  }
})

test('the foot brake overrides either pedal and holds on grades with or without rear lock',()=>{
  for(const variant of vehicleProfiles.keys())for(const dir of [-1,1])for(const pitch of [-hill,0,hill]){
    for(const lever of [false,true])for(const pedal of [-1,0,1]){
      const ride=car(variant,pitch),grip=createTraction()
      let speed=dir===1?vehicleProfiles[variant].limit:-12
      assert.ok(!stoppedForExit(speed))
      for(let i=0;i<180;i++){
        const m=grip.step(ride,speed,0,pedal,0,true,lever,1,dt)
        assert.equal(grip.brake,1)
        assert.equal(grip.throttle,0)
        assert.ok(dir*m.speed>=0 && dir*m.speed<=dir*speed)
        assert.ok(Math.abs(speed-m.speed)<.75)
        speed=m.speed
      }
      assert.equal(speed,0)
      assert.ok(stoppedForExit(speed))
    }
  }
})

test('changing gear brakes through zero and requires a second tick to pull away',()=>{
  for(const variant of vehicleProfiles.keys())for(const dir of [-1,1]){
    const ride=car(variant,dir*hill)
    const step=v=>vehicleMotion(ride,v,0,-dir,0,false,dt).speed
    assert.equal(step(dir*.1),0)
    assert.ok(step(0)*dir<0)
    assert.equal(stoppedForExit(dir*.05),false)
    assert.equal(stoppedForExit(dir*.049),true)
  }
})

test('Y is a fresh exit request after braking, in both directions on the standard controller',t=>{
  const buttons=Array.from({length:16},()=>({pressed:false,value:0}))
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[{mapping:'standard',axes:[],buttons}]}})
  t.after(()=>original?Object.defineProperty(globalThis,'navigator',original):delete globalThis.navigator)
  for(const dir of [1,-1]){
    const read=createController(),grip=createTraction(),ride=car(0,-dir*hill)
    let v=dir*10
    function tick(){
      const pad=read()
      assert.equal(pad.throttle,dir)
      const exit=pad.use&&stoppedForExit(v)
      v=grip.step(ride,v,0,pad.throttle,0,pad.brake,pad.handbrake,0,dt).speed
      return exit
    }
    const trigger=buttons[dir===1?7:6]
    trigger.value=1
    buttons[3].pressed=true
    assert.equal(tick(),false)
    assert.ok(v*dir>10)
    buttons[0].pressed=true
    for(let i=0;i<60;i++)assert.equal(tick(),false)
    assert.equal(v,0)
    buttons[3].pressed=false
    assert.equal(tick(),false)
    buttons[3].pressed=true
    assert.equal(tick(),true)
    buttons[0].pressed=buttons[3].pressed=false
    trigger.value=0
  }
})

test('the recorded Chestnut turn reaches the cross street and recovers grip in both weathers',()=>{
  function turn(wet){
    const keys=new Set(),play=createSlideDrive(),grip=createTraction(),poses=[]
    const obj=new Object3D()
    obj.userData.contact=()=>{}
    const ride={obj,p:obj.position.set(1.1,0,71.7),a:0,variant:0}
    pose(ride)
    let speed=0,steering=0
    for(let i=0;i<600;i++){
      play(i,keys,()=>{})
      const motion=grip.step(ride,speed,steering,Number(keys.has('KeyW')),Number(keys.has('KeyD')),
        keys.has('Space'),keys.has('ShiftLeft'),wet,dt)
      speed=motion.speed
      steering=motion.steering
      ride.a=motion.heading
      ride.p.x+=Math.sin(motion.course)*speed*dt
      ride.p.z-=Math.cos(motion.course)*speed*dt
      pose(ride)
      if(i+1>=startTurn&&i+1<=stopTurn){
        poses.push({step:i+1,mode:'drive',vehicle:{slide:{...grip}}})
      }
      if(i+1===stopTurn)assert.ok(ride.p.x>20&&Math.abs(ride.p.z)<6&&speed>15)
    }
    assert.equal(speed,0)
    const metrics=measureSlide(poses)
    assert.ok(metrics.peakSlipDeg>25&&metrics.recoveryMs>0)
    return metrics
  }
  const dry=turn(0),rain=turn(1)
  assert.ok(rain.peakSlipDeg>dry.peakSlipDeg&&rain.recoveryMs>dry.recoveryMs)
})
