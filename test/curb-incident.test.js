import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D} from 'three'
import {createTraffic,clearance} from '../src/traffic.js'
import {advanceVehicle} from '../src/vehicle-impact.js'
import {createCableLine,blocksTramCar} from '../src/cable-line.js'
import {seedDistrict} from '../src/district.js'
import {createTraction} from '../src/vehicle-motion.js'
import {pose} from '../src/driving.js'
import {snapshot,validSave} from '../src/saves.js'
import {curbSound} from '../src/curb-sound.js'

const dt=1/60
function vehicle(x,z,a=0,variant=0,auto=0,ridge=false){
  const obj=new Object3D()
  obj.userData={drive(){},contact(){}}
  const c={obj,p:obj.position.set(x,0,z),a,auto,variant,ridge}
  pose(c)
  return c
}
function walker(x,z,dir=1,alongX=false,route){
  const obj=new Object3D()
  obj.userData.animate=()=>{}
  return {obj,p:obj.position.set(x,0,z),dir,alongX,route}
}

function street(cars,crowd=[],tram=createCableLine()){
  const events=[]
  const traffic=createTraffic({cars,crowd,tram,pose,seed:630,onIncident:event=>events.push(event)})
  let tick=0
  function step(ride=cars[0],p=ride.p){
    traffic.update({time:++tick*dt,dt,ride,p})
  }
  function contact(speed){
    const ride=cars[0]
    const hit=advanceVehicle(ride,{speed,heading:ride.a,course:ride.a},dt,traffic.blocked)
    if(hit?.kind==='car')traffic.deflect(hit,(tick+1)*dt,ride)
    return hit
  }
  return {traffic,tram,events,contact,step,run(seconds){
    for(let i=0;i<seconds*60;i++)step()
  }}
}

test('a passing car, quiet contact, moving target and unoccupied deflection stay silent',()=>{
  for(const [x,speed,auto,collides] of [[4.5,25,0,false],[6.55,2,0,true],[6.55,18,6,true]]){
    const ride=vehicle(x,34.48),other=vehicle(6.55,30,0,0,auto)
    const sim=street([ride,other])
    const hit=sim.contact(speed)
    assert.equal(!!hit,collides)
    if(hit)sim.traffic.deflect({...hit,closing:21})
    sim.run(2)
    assert.equal(sim.events.length,0)
    assert.equal(sim.traffic.incidents.length,0)
    assert.equal(sim.tram.warningAt,undefined)
  }
})

test('tangential contact trips one sensor, witnesses make space and resume, hazards outlast sound',()=>{
  const ride=vehicle(4.61,32.98),car=vehicle(6.55,30)
  const near=walker(10.4,31,-1),far=walker(70.4,31,-1),crossing=walker(10.4,6,-1)
  const sim=street([ride,car],[near,far,crossing])
  const hit=sim.contact(18)
  assert.ok(hit.closing<3 && Math.abs(hit.scrape)>17)
  assert.equal(sim.events.length,1)
  const [e]=sim.events
  assert.deepEqual(e,{kind:'parked-impact',x:hit.x,z:hit.z,tick:1,intensity:e.intensity,vehicleId:1})
  assert.ok(e.intensity>0 && e.intensity<.6)
  const [event]=sim.traffic.incidents
  assert.equal(far.witness,undefined)
  sim.run(1.05)
  assert.ok(near.p.x>11.1 && near.p.z>30)
  const toCar=Math.atan2(near.p.x-car.p.x,near.p.z-car.p.z)
  assert.ok(Math.cos(near.facing-toCar)>.98)
  assert.ok(far.p.z<30 && crossing.p.z<5)
  assert.ok(car.hazard>.9)
  sim.traffic.deflect(hit,1.1,ride)
  sim.run(7.2)
  assert.ok(event.sound<8 && event.life>16)
  assert.ok(near.p.z<26 && !near.witness)
  assert.equal(sim.events.length,1)
  assert.equal(sim.tram.warningAt,undefined)
  sim.run(23)
  assert.equal(car.hazard,0)
  assert.equal(sim.traffic.incidents.length,0)
  sim.traffic.deflect(hit,32,ride)
  assert.equal(sim.events.length,1)
  sim.run(10)
  sim.traffic.deflect(hit,42,ride)
  assert.equal(sim.events.length,2)
})

test('only a constrained cable car warns once, then reverses safely behind a stalled driver',()=>{
  for(const x of [-4.75,4.75]){
    const ride=vehicle(x,41.5,Math.PI),car=vehicle(Math.sign(x)*6.55,45,Math.PI)
    const sim=street([ride,car])
    assert.equal(sim.contact(18)?.other,car)
    let first
    for(let i=0;i<1200;i++){
      sim.step()
      if(sim.tram.warningAt!==undefined)first??=sim.tram.warningAt
      assert.equal(first,sim.tram.warningAt)
      assert.ok(!blocksTramCar(sim.tram,ride.p,ride.a))
    }
    if(x<0){
      assert.ok(first>0 && first<1)
      assert.equal(sim.tram.direction,-1)
    }else assert.equal(first,undefined)
  }
})

test('boarding the struck car cancels, and a restore discards transient effects without changing a save',()=>{
  const ride=vehicle(126.55,43.6),car=vehicle(126.55,39.5)
  const cars=[ride,car],n=walker(131,40)
  const sim=street(cars,[n])
  sim.contact(22)
  sim.run(.25)
  assert.equal(car.hazard,1)
  const save=snapshot({cars,ride,player:{position:ride.p},yaw:0,pitch:0,time:.25})
  assert.ok(validSave(save,2))
  assert.doesNotMatch(JSON.stringify(save),/hazard|witness|incident/)
  sim.step(car)
  assert.equal(car.hazard,0)
  assert.equal(sim.traffic.incidents.length,0)
  sim.traffic.rebuild()
  assert.equal(n.witness,undefined)
  assert.equal(sim.events.length,1)
})

// Normal controls after the door closes. No traffic relocation, direct
// incident injection, renderer timing or view-dependent simulation.
function downhill(stress,remote){
  const cars=[],crowd=[]
  seedDistrict({afterHours:true,south:true,stress,addCar(x,z,a,v,color,speed,ridge){
    cars.push(vehicle(x,z,a,v,speed,ridge))
  },pedestrian(...args){crowd.push(walker(...args))}})
  const sim=street(cars,crowd)
  const slide=createTraction(),ride=cars[0],lead=cars[2],tail=cars[8]
  let speed=0,steering=0,queued=false,released=false
  for(let t=1;t<=60*45;t++){
    if(t>180){
      const motion=slide.step(ride,speed,steering,t<=334?1:0,t>272&&t<=278?1:0,t>334,false,0,dt)
      const hit=advanceVehicle(ride,motion,dt,sim.traffic.blocked)
      if(hit){
        slide.reset()
        if(hit.kind==='car' && hit.force>=.04)sim.traffic.deflect(hit,t*dt,ride)
      }
      speed=motion.speed
      steering=motion.steering
      pose(ride)
    }
    sim.step(ride,remote ? {x:-240,z:200} : ride.p)
    if(lead.p.z<45 && lead.p.z>35 && !lead.velocity && !tail.velocity)queued=true
    if(queued && tail.p.z<26 && lead.p.z<tail.p.z)released=true
    assert.ok(clearance(ride.p,lead)>1.95 && clearance(ride.p,tail)>1.95)
  }
  assert.ok(queued && released && tail.p.z<0)
  assert.equal(sim.events.length,1)
  assert.equal(sim.events[0].tick,337)
  assert.equal(sim.traffic.incidents.length,0)
  assert.ok(cars.every(c=>!c.hazard) && crowd.every(n=>!n.witness))
  return [sim.events,cars.map(c=>[c.p.x,c.p.z,c.a,c.velocity]),crowd.map(n=>[n.p.x,n.p.z,n.facing])]
}

test('the real Hyde pair stops, threads past and clears on both rosters, independent of drawing distance',()=>{
  assert.deepEqual(downhill(false,false),downhill(false,true))
  downhill(true,false)
})

test('alarm has a finite audio-clock budget, follows the listener and stops on interruption',()=>{
  const sources=[]
  const context={currentTime:1,
    createBuffer(channels,length,rate){
      const data=new Float32Array(length)
      return {duration:length/rate,getChannelData:()=>data}
    },
    createBufferSource(){
      const node={connect(filter){this.filter=filter},start(...args){this.args=args},stop(t){this.end=t}}
      sources.push(node)
      return node
    }}
  const mix=curbSound(context,{},{
    pan:()=>({pan:{}}),gain:out=>({out,gain:{}}),lowpass:out=>({out,frequency:{}}),
    target(param,value){param.value=value}
  })
  const event={car:vehicle(6.55,31),time:3,sound:5.6,intensity:.5}
  mix([event],{x:120,z:31},0,3)
  assert.equal(sources.length,0)
  mix([event],{x:3,z:31},0,3.5)
  const [source]=sources,level=source.filter.out,stereo=level.out
  assert.deepEqual(source.args,[0,.5,5.1])
  assert.ok(Math.max(...source.buffer.getChannelData(0))>.1)
  assert.equal(source.buffer.duration,.8)
  assert.ok(stereo.pan.value>0)
  const volume=level.gain.value
  mix([event],{x:-25,z:31},Math.PI,4)
  assert.ok(stereo.pan.value<0 && level.gain.value<volume)
  mix()
  assert.ok(source.end<1.05 && level.gain.value===0)
  mix([event],{x:3,z:31},0,5)
  assert.equal(sources[1].buffer,source.buffer)
  mix([],{x:3,z:31},0,5.2)
  assert.ok(sources[1].end)
})

test('only the affected lane queues even when the driver is safely at the curb',()=>{
  function approach(speed){
    const ride=vehicle(6.55,34.48),car=vehicle(6.55,30)
    const lead=vehicle(3.4,53,0,1,7),tail=vehicle(3.4,62,0,0,7)
    const parallel=vehicle(63.4,53,0,1,7)
    const sim=street([ride,car,lead,tail,parallel])
    assert.equal(sim.contact(speed).other,car)
    sim.run(5)
    const sample=[lead.velocity,tail.velocity,parallel.p.z]
    sim.run(6)
    assert.ok(lead.p.z<30)
    return sample
  }
  const [a,b,z]=approach(2)
  assert.ok(a>5 && b>5)
  assert.deepEqual(approach(20),[0,0,z])
})
