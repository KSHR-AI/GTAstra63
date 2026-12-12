import { test } from 'node:test'
import assert from 'node:assert/strict'
import {createVehicleAudio,engineRPM,nextGear} from '../src/vehicle-audio.js'
import {vehicleMotion,vehicleProfiles} from '../src/vehicle-motion.js'

// Record the signals sent to the shared Web Audio graph before its ramps.
function device(){
  const loops=[]
  const body={frequency:{},gain:{},connect(){}}
  const motor={frequency:{},setPeriodicWave(wave){this.wave=wave}}
  const throttle={gain:{}}, filter={frequency:{}}
  const context={
    createPeriodicWave:(_,partials)=>partials,
    createBiquadFilter:()=>body
  }
  const mixer=createVehicleAudio(context,{},{
    gain:()=>throttle,
    lowpass:()=>filter,
    pan:()=>({pan:{}}),
    engineTone(bus,wave){motor.setPeriodicWave(wave);return motor},
    noise(bus,hz,type,q){
      const loop={bus,hz:{},gain:{},type,q}
      loops.push(loop)
      return loop
    },
    target(param,value,seconds){
      assert.ok(Number.isFinite(value))
      param.value=value
      param.seconds=seconds
    }
  })
  return {mixer,loops,body,motor,filter,throttle}
}

test('the coupe retains its firing rate, load response and shift hysteresis',()=>{
  const {mixer,motor,throttle,loops}=device()
  for(const [speed,frequency] of [[0,41],[9,131],[10,79],[9,72],[8,121],[19,87],[31,93],[39,117]]){
    mixer.engine(speed,0)
    assert.equal(motor.frequency.value,frequency/2)
    assert.equal(motor.frequency.seconds,.095)
  }
  const coupe={variant:0,a:0}
  const mix=mixer.drive(coupe,{x:0,y:0,z:70},10,0,false,true)
  assert.equal(mix.exterior,.42)
  assert.equal(mix.cabin,920)
  assert.equal(motor.frequency.value,(79+5*.12)/2)
  assert.equal(throttle.gain.value,.05+.02+.12*.039)
  assert.equal(loops.length,2)
})

test('gear changes follow each car and the tachometer stays in the same register',()=>{
  for(const [variant,cut] of [[0,10],[1,8.5],[2,7]]){
    assert.equal(nextGear(variant,cut-.05),0)
    assert.equal(nextGear(variant,cut),1)
    assert.equal(nextGear(variant,cut-.05,1),1)
    assert.equal(nextGear(variant,cut-2,1),0)
    assert.ok(engineRPM(variant,cut-.05)>engineRPM(variant,cut))
    if(variant)assert.equal(nextGear(variant,-11,3),0)
    for(let tick=0;tick<=100;tick++){
      const v=-12+tick*.51
      const rpm=engineRPM(variant,v)
      assert.ok(rpm>600&&rpm<8000)
    }
  }
  assert.ok(engineRPM(1,13)>engineRPM(0,13))
  assert.ok(engineRPM(2,13)<engineRPM(0,13))
})

test('car changes reuse the driver graph and retune its voice, cabin and tires',()=>{
  const {mixer,motor,loops,body,filter}=device()
  const p={x:0,y:0,z:70}
  const waveforms=new Set(), cabins=new Set()
  for(let i=0;i<90;i++){
    const ride={variant:i%3,a:0}
    const chase=mixer.drive(ride,p,12,i,false,false)
    const cutoff=filter.frequency.value
    const gain=body.gain.value
    waveforms.add(motor.wave)
    cabins.add(chase.cabin)
    const exterior=chase.exterior
    const inside=mixer.drive(ride,p,12,i+.1,false,true)
    if(ride.variant){
      assert.ok(filter.frequency.value<cutoff)
      assert.ok(body.gain.value>gain)
      assert.ok(inside.exterior<exterior)
    }else{
      assert.equal(body.frequency.value,137)
      assert.equal(body.gain.value,3.5)
    }
  }
  assert.equal(loops.length,3)
  assert.equal(waveforms.size,3)
  assert.equal(cabins.size,3)
})

test('the estate unloads on upshift and has a short intake tail on lift-off',()=>{
  const {mixer,loops,throttle}=device()
  const ride={variant:2,a:0}
  const p={x:0,y:0,z:0}
  const tick=(speed,time)=>mixer.drive(ride,p,speed,time,false,false)
  tick(6,0)
  tick(6.7,.1)
  const pulling=throttle.gain.value
  tick(7.4,.2)
  assert.ok(throttle.gain.value<pulling*.65)
  const shifting=throttle.gain.value
  tick(7.4,.2) // second display frame during the same simulation tick
  assert.equal(throttle.gain.value,shifting)
  tick(8.1,.3)
  tick(8.1*Math.exp(-vehicleProfiles[2].coast*.1),.4)
  const tail=loops[0].gain.value
  assert.ok(tail>.012)
  assert.equal(loops[2].gain.value,0)
  mixer.silence()
  assert.equal(throttle.gain.value,0)
  assert.ok(loops.every(l=>l.gain.value===0))
  tick(0,.5)
  assert.equal(loops[0].gain.value,.012)
})

test('the estate coasts on hills without false tire scrub',()=>{
  for(const grade of [-.28,.28]){
    const {mixer,loops}=device()
    const p={x:0,y:0,z:0}, ride={variant:2,a:0,obj:{rotation:{x:Math.atan(grade)}}}
    let speed=18
    mixer.drive(ride,p,speed,0,false,false)
    for(let i=1;i<=15;i++){
      speed=vehicleMotion(ride,speed,0,0,0,false,1/30).speed
      p.z-=speed/30
      p.y+=grade*speed/30
      mixer.drive(ride,p,speed,i/30,false,false)
      assert.equal(loops[2].gain.value,0)
    }
  }
})

test('hard corners and braking scrub tires, with less high-frequency sound on grass',()=>{
  for(const variant of [1,2]){
    const {mixer,loops}=device()
    const ride={variant,a:0}, p={x:0,y:0,z:0}
    const tick=(speed,t,rough=false)=>mixer.drive(ride,p,speed,t,rough,false)
    tick(20,0)
    const scrub=loops[2].gain
    assert.equal(scrub.value,0)
    ride.a=.12
    tick(20,.1)
    const road=scrub.value
    assert.ok(road>0)
    ride.a=.24
    tick(20,.2,true)
    assert.ok(scrub.value>0&&scrub.value<road)
    tick(20,.3)
    assert.equal(scrub.value,0)
    tick(13,.4)
    assert.ok(scrub.value>0)
    tick(0,.5)
    assert.equal(scrub.value,0)
  }
})

test('rear tire squeal follows loss of grip, tread motion and lock across all cars',()=>{
  for(const variant of [0,1,2]){
    const {mixer,loops}=device()
    const ride={variant,a:0}, p={x:0,y:0,z:0}
    const slide={slip:0,lock:0,gripLoss:0,yawRate:1}
    let time=0
    function drive(speed,rough=false){
      time+=1/60
      mixer.drive(ride,p,speed,time,rough,false,slide)
    }
    drive(17)
    slide.gripLoss=.04
    drive(17)
    slide.lock=1
    drive(1)
    const count=loops.length
    assert.equal(count,variant ? 3:2)
    slide.yawRate=0
    drive(9)
    const [ring,hiss]=loops.slice(count)
    assert.equal(ring.type,'bandpass')
    assert.ok(ring.q>hiss.q)
    const slow=ring.gain.value
    assert.ok(slow>0)
    drive(17)
    assert.ok(ring.gain.value>slow)
    Object.assign(slide,{lock:0,gripLoss:.7})
    drive(17)
    const straight=ring.gain.value
    slide.slip=.31
    drive(17)
    const lateral=ring.gain.value
    assert.ok(lateral>straight)
    slide.yawRate=1.1
    drive(17)
    assert.ok(ring.gain.value>lateral)
    assert.ok(ring.bus.pan.value<0)
    const outside=ring.gain.value
    Object.assign(slide,{slip:-.31,yawRate:-1.1})
    drive(-17,true)
    assert.ok(ring.gain.value>0&&ring.gain.value<outside)
    assert.ok(ring.bus.pan.value>0)
    const pitches=new Set()
    Object.assign(slide,{slip:1,lock:1,yawRate:3,gripLoss:1})
    for(let i=0;i<180;i++){
      drive(35)
      assert.ok(ring.gain.value<=1&&hiss.gain.value<=.3)
      assert.ok(ring.hz.value>600&&ring.hz.value<1200)
      pitches.add(ring.hz.value)
    }
    assert.ok(pitches.size>100)
    assert.equal(loops.length,count+2)
    mixer.drive(ride,p,35,time+.1,false,false)
    assert.equal(ring.gain.value,0)
    assert.equal(hiss.gain.value,0)
  }
})
