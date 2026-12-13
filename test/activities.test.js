import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCity} from '../src/city.js'
import {cityPanel} from '../src/city-hud.js'
import {seedDistrict} from '../src/district.js'
import {motorworks,motorworksWaypoint} from '../src/motorworks.js'
import {nightFares} from '../src/night-fares.js'
import {night} from '../src/daylight.js'
import {directions,instruction} from '../src/navigation.js'
import {activityKeys,activityGuide,bearing,liftAdvice,serviceAdvice} from '../src/activities.js'

const basic={label:code=>code.slice(3),command:code=>code}
const keys=activityKeys(basic,false)
function start(stress){
  const cars=[]
  seedDistrict({stress,south:true,afterHours:true,pedestrian(){},addCar(x,z,a,variant,color,auto=0){
    cars.push({p:{x,z},a,variant,color,auto,obj:{userData:{plate:'ID'+cars.length}}})
  }})
  const city=createCity({now:()=>0,vehicleCount:cars.length})
  const garage=motorworks({cars,city})
  const fares=nightFares(null,cars,null,city,()=>{})
  const s={cars,garage,fares,ride:null,recent:[],p:{x:-1.6,z:74}}
  return {s,city,list:()=>activityGuide(s,keys,city).entries}
}

for(const stress of [false,true]){
  test('after-hours destinations track the live '+(stress?139:85)+'-car district without taking a car',()=>{
    const {s,city,list}=start(stress)
    const before=city.snapshot()
    const id=stress?109:55
    const nearest=()=>list().find(e=>e.place.claim)?.place
    assert.equal(nearest().id,id)
    assert.equal(bearing(s.p,nearest()),'29 m N')
    s.p={x:30,z:53}
    assert.equal(nearest().id,id+17)
    assert.match(serviceAdvice(s,keys)[1],new RegExp('ID'+(id+17)))
    s.recent.push(id+17)
    assert.equal(nearest().id,id)
    s.cars[id].p.z=-261
    assert.equal(nearest().id,id+24)
    assert.equal(nearest().x,s.cars[id+24].p.x)
    s.recent.push(id,id+24)
    assert.equal(nearest(),undefined)
    s.ride=s.cars[0]
    const workshop=list().find(e=>e.place===motorworksWaypoint)
    assert.equal(workshop.place.z,57)
    assert.ok(directions(workshop.place,true)(s.p).segments.every(seg=>!seg.walk))
    assert.match(serviceAdvice(s,keys)[0],/Motorworks/)
    assert.deepEqual(city.snapshot(),before)
    assert.deepEqual(s.garage.snapshot().claimed,[])
  })
}

test('Chestnut gives the current rider, compass and actionable next step at night and by day',()=>{
  const {s,list}=start(false)
  s.ride=s.cars[0]
  s.p={x:1.1,z:0}
  night.value=0
  assert.match(liftAdvice(s,keys)[1],/N → Night/)
  night.value=1
  assert.deepEqual(list().slice(0,2).map(e=>e.place.pickup),['Moth','Crumb'])
  assert.deepEqual(liftAdvice(s,keys),['Moth · 72 m S','I for route · Stop facing north on Hyde.'])
  const pickup=list()[0].place
  assert.equal(pickup.z,72)
  const route=directions(pickup,true)(s.p)
  assert.ok(route.segments.every(seg=>!seg.walk))
  assert.equal(instruction(route,0).text,'Turn around')
  assert.equal(instruction(route,Math.PI).text,'Moth · Hyde')
  s.p={x:0,z:140}
  assert.equal(list()[0].place.pickup,'Crumb')
  s.ride=null
  assert.match(liftAdvice(s,keys)[1],/E to take a car/)
  s.blocked='Step off the cable car first.'
  for(const advice of [liftAdvice,serviceAdvice])assert.equal(advice(s,keys)[1],s.blocked)
})

test('the next map opening uses current keyboard or controller shortcuts',()=>{
  const {s,city}=start(false)
  const swapped=activityKeys({label:c=>({KeyJ:'U',KeyU:'J'}[c]||basic.label(c)),command:()=> 'KeyW'},false)
  for(const k of [swapped,activityKeys(basic,true)]){
    const {entries,pulse}=activityGuide(s,k,city)
    assert.ok(entries[0].detail.includes(k.offer))
    assert.ok(entries.find(e=>e.place.claim).detail.includes(k.service))
    assert.ok(pulse.includes(k.pulse))
  }
  assert.deepEqual([swapped.offer,swapped.service,swapped.pulse],['U','J',']'])
})

test('the saved trip reminder expires, yields to live cues and stays dismissed on restart',t=>{
  const button={querySelector:()=>({})}
  const title={},detail={}
  const note={hidden:true,classList:{toggle(){}},querySelector:tag=>tag==='b'?title:detail}
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    getElementById:id=>id==='local'?button:note
  }})
  t.after(()=>old?Object.defineProperty(globalThis,'document',old):delete globalThis.document)
  let time=0
  const panel=cityPanel({cash:120},basic,()=>time)
  panel.update(false)
  assert.ok(note.hidden)
  panel.arrival(false)
  assert.equal(title.textContent,'Saved trip available')
  assert.equal(detail.textContent,'Esc or Menu → Load save')
  assert.ok(!note.hidden)
  time=12
  panel.update(true)
  assert.ok(note.hidden)
  panel.arrival(true)
  assert.equal(title.textContent,'Earlier trip available')
  panel.feedback('Fare paid','+$18')
  panel.dismissArrival()
  assert.ok(!note.hidden)
  assert.equal(title.textContent,'Fare paid')
  panel.arrival(false)
  panel.dismissArrival()
  panel.update(false)
  assert.ok(note.hidden)
  panel.arrival(false)
  panel.clear()
  time=0
  panel.update(true)
  assert.ok(note.hidden)
})
