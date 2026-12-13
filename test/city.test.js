import test from 'node:test'
import assert from 'node:assert/strict'
import {createCity,districtName,validCity} from '../src/city.js'
import {preferences,createController} from '../src/settings.js'
import {manualTrips,afterHoursSave,writeAfterHours,writeSave,stageRestart,resumeRestart,snapshot} from '../src/saves.js'
import {seedDistrict} from '../src/district.js'

function scene(options={}){
  let tick=0
  const messages=[],events=[]
  const city=createCity({vehicleCount:85,now:()=>tick,feedback:(...m)=>messages.push(m),
    onIncident:e=>events.push(e),...options})
  const event=(kind,extra={})=>({kind,x:10,z:90,tick,intensity:.5,...extra})
  const fare=(id,amount=30)=>city.commit('fares',{last:id,tick},{
    event:event('fare-complete',{riderId:id,amount})})
  return {city,event,events,fare,messages,advance:(steps=900)=>tick+=steps}
}

test('the counter spends once, unlocks neighborhood tips and remembers a returning passenger',()=>{
  const {city,fare,advance,messages}=scene()
  assert.equal(city.cash,120)
  assert.equal(city.payForward(14,90),false)
  assert.ok(city.payForward(18,90))
  assert.equal(city.payForward(18,90),false)
  assert.equal(city.cash,115)
  assert.equal(city.reputation(0,74),5)
  assert.equal(city.tip(0,74),3)
  assert.equal(city.tip(0,330),0)
  assert.ok(fare('Sam'))
  assert.equal(city.cash,148)
  assert.ok(city.payForward(18,90))
  advance()
  assert.ok(fare('Sam'))
  assert.equal(city.cash,176)
  assert.deepEqual(city.snapshot().riders,[{id:'Sam',tick:900,trips:2}])
  assert.match(messages.at(-1)[0],/Welcome back/)
})

test('a neighborhood remembers the purchase without a HUD or audio callback',()=>{
  const city=createCity({now:()=>0,vehicleCount:85})
  assert.ok(city.payForward(18,90))
  assert.equal(city.cash,115)
  assert.equal(city.reputation(0,74),5)
  assert.equal(city.tip(0,74),3)
})

test('district boundaries agree with the eight named neighborhoods',()=>{
  for(const [x,z,name] of [[0,74,'Russian Hill'],[0,126,'Nob Hill'],[-180,0,'Pacific Heights'],
    [126,57,'Financial District'],[126,56,'Chinatown'],[0,-210,'Fisherman’s Wharf'],
    [0,-301,'Hyde Street Pier'],[0,300,'Juniper Ridge']])assert.equal(districtName(x,z),name)
})

test('a completion must be current, paid once and coupled to the matching memory slot',()=>{
  const {city,fare,advance,event}=scene()
  const old=event('fare-complete',{amount:40,riderId:3})
  assert.equal(city.emit(old),false)
  assert.equal(city.commit('garage',{paid:true},{event:old}),false)
  assert.equal(city.commit('fares',null,{event:old}),false)
  for(const price of [0,-2,10.2,501,NaN,Infinity,'3'])assert.equal(fare(3,price),false)
  assert.ok(fare(3))
  const paid=city.snapshot()
  assert.ok(city.restore(paid,0))
  assert.equal(fare(3),false)
  advance(360)
  assert.equal(fare(3),false)
  assert.equal(city.commit('fares',{last:3},{event:old}),false)
  assert.deepEqual(city.snapshot(),paid)
  advance(900)
  assert.equal(city.commit('fares',city.read('fares'),{event:{...old,tick:1260}}),false)
  for(const pickupTick of [0,1260,1261,-1,1.5,NaN]){
    assert.equal(city.commit('fares',city.read('fares'),{event:{...old,tick:1260,pickupTick}}),false)
  }
  assert.ok(fare(4))
  assert.equal(city.cash,180)
})

test('garage changes are atomic, detached and idempotent across a reload',()=>{
  const {city,advance,events,event}=scene()
  const lease={owned:[3],colors:['brass']}
  const before=city.snapshot()
  for(const cost of [-50,1.2,121,'2',Infinity])assert.equal(city.commit('garage',lease,{cost}),false)
  assert.equal(city.commit('other',lease,{cost:10}),false)
  assert.equal(city.commit('garage',lease,{cost:20,event:event('vehicle-taken',{vehicleId:85})}),false)
  assert.deepEqual(city.snapshot(),before)
  assert.ok(city.commit('garage',lease,{cost:50,event:event('vehicle-taken',{vehicleId:3})}))
  lease.owned.pop()
  city.read('garage').colors.pop()
  const saved=city.snapshot()
  assert.ok(city.restore(saved,0))
  saved.modules.garage.owned.pop()
  assert.deepEqual(city.read('garage'),{owned:[3],colors:['brass']})
  assert.equal(city.commit('garage',{owned:[3,4]},{cost:30}),false)
  advance()
  assert.equal(city.commit('garage',city.read('garage'),{cost:50}),false)
  assert.equal(events.length,1)
  assert.equal(city.cash,70)
})

test('pursuit sees accepted triggers once, with an authoritative district, and can settle only once',()=>{
  const {city,event,advance,events}=scene()
  const incident=event('parked-impact',{vehicleId:0,district:'Nob Hill'})
  const emit=city.emit
  assert.equal(emit(event('pursuit-caught')),false)
  assert.ok(emit(incident))
  assert.equal(emit(incident),false)
  assert.equal(events[0].district,'Russian Hill')
  assert.ok(city.commit('pursuit',{active:true}))
  advance(60)
  assert.ok(city.restore(city.snapshot(),60))
  assert.deepEqual(city.read('pursuit'),{active:true})
  assert.ok(city.commit('pursuit',null,{event:event('pursuit-caught')}))
  assert.equal(city.cash,95)
  assert.equal(city.read('pursuit'),null)
  advance()
  assert.equal(emit(event('pursuit-ended')),false)
  assert.equal(emit(event('pursuit-caught')),false)
  assert.ok(emit(event('pulse-burst')))
  assert.ok(emit(event('pursuit-ended')))
  assert.equal(city.cash,95)
  assert.equal(events.length,2)
  assert.equal(city.reputation(0,70),-8)
})

test('reputation, rider history and cash are bounded even after long sessions',()=>{
  const {city,fare,advance,event}=scene()
  for(let i=0;i<100;i++){
    advance()
    assert.ok(city.emit(event('vehicle-taken',{vehicleId:2})))
    assert.ok(city.emit(event('pursuit-caught')))
  }
  assert.equal(city.cash,0)
  assert.equal(city.payForward(18,90),false)
  assert.equal(city.reputation(0,0),-100)
  for(let i=0;i<100;i++){advance();assert.ok(fare(i))}
  assert.equal(city.snapshot().riders.length,16)
  assert.equal(city.reputation(0,0),100)
  assert.equal(city.tip(0,0),6)
  assert.ok(validCity(city.snapshot(),180000))
})

test('untrusted data cannot replace a valid state or trigger dispatch',()=>{
  const {city,event,events}=scene()
  const before=city.snapshot()
  for(const bad of [{tick:-1},{tick:1},{tick:.5},{x:301},{z:501},{x:NaN},{intensity:'1'},
    {kind:'unknown'},{kind:'vehicle-taken'},{vehicleId:-1},{amount:500},{intensity:1.01}])
    assert.equal(city.emit(event('pulse-burst',bad)),false)
  const loop={};loop.self=loop
  for(const invalid of [loop,[],{x:NaN},{x:new Date()},{x:new Array(8000)},
    JSON.parse('{"__proto__":{"v":1}}'),{long:'界'.repeat(1400)},{x:{a:undefined}}])
    assert.equal(city.commit('pulse',invalid),false)
  for(const corrupt of [{v:2},{cash:-1},{cash:1000000},{rep:{unknown:3}},{rep:{'Nob Hill':101}},
    {last:{'vehicle-taken':10}},{riders:[{id:'One',tick:0,trips:1}]},{modules:{other:{}}},{extra:1}])
    assert.equal(city.restore({...before,...corrupt},0),false)
  assert.deepEqual(city.snapshot(),before)
  assert.equal(events.length,0)
})

test('live modules validate their own state before replacing a trip and reset on legacy load',()=>{
  let active={ticks:3}
  const {city}=scene({modules:{pursuit:{snapshot:()=>active,restore:v=>active=v,
    validate:value=>Number.isInteger(value.ticks)&&value.ticks>=0}}})
  const save=city.snapshot()
  assert.equal(city.commit('pursuit',{ticks:-1}),false)
  save.modules.pursuit.ticks=-2
  assert.equal(city.restore(save,0),false)
  assert.equal(active.ticks,3)
  assert.ok(city.restore(undefined,0))
  assert.equal(active,null)
})

test('the new local shortcut yields to legacy remaps and R3 fires only on the press edge',t=>{
  const old=preferences()
  old.mapping.KeyW='KeyI'
  const {mapping}=preferences(old,false,{KeyI:'Local reputation'})
  assert.equal(mapping.KeyW,'KeyI')
  assert.equal(mapping.KeyI,'KeyW')
  const buttons=Array.from({length:16},()=>({pressed:false,value:0}))
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{configurable:true,
    value:{getGamepads:()=>[{mapping:'standard',buttons,axes:[]}]}})
  t.after(()=>original?Object.defineProperty(globalThis,'navigator',original):delete globalThis.navigator)
  const poll=createController()
  buttons[11].pressed=true
  assert.equal(poll().local,true)
  assert.equal(poll().local,false)
})

function storage(t){
  for(const name of ['localStorage','sessionStorage']){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name),values=new Map()
    Object.defineProperty(globalThis,name,{configurable:true,value:{
      getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)
    }})
    t.after(()=>previous?Object.defineProperty(globalThis,name,previous):delete globalThis[name])
  }
}
function trip(stress=false){
  const cars=[]
  seedDistrict({stress,south:true,pedestrian(){},addCar(x,z,a,variant,color,auto=0){
    cars.push({p:{x,z},a,auto})
  }})
  return {time:12,yaw:.4,pitch:1.22,firstPerson:true,player:{position:{x:0,z:74}},cars}
}

test('manual saves protect an unloaded or restarted trip until explicitly replaced',t=>{
  storage(t)
  const state=trip(),initial=snapshot(state),key='astra.after-hours.v1'
  assert.ok(writeSave(state))
  const legacy=localStorage.getItem('astra.free-roam')
  const slot=()=>afterHoursSave(85,initial)
  const open=()=>manualTrips(slot,()=>true,initial)
  state.city=scene().city.snapshot()
  const first=open()
  assert.ok(first.load()) // A legacy load never writes either slot.
  assert.equal(localStorage.getItem(key),null)
  assert.equal(first.save(state),true)
  state.city.cash=167
  assert.equal(first.save(state),true)
  const saved=localStorage.getItem(key)
  const fresh=open()
  state.city.cash=120
  for(let i=0;i<2;i++){
    const request=fresh.save(state)
    assert.equal(request.saved,'$167 · Russian Hill')
    assert.equal(localStorage.getItem(key),saved)
  }
  const failed=manualTrips(slot,()=>false,initial)
  assert.equal(failed.load(),false)
  assert.equal(failed.save(state).raw,saved)
  assert.ok(fresh.load())
  fresh.reset()
  const request=fresh.save(state)
  assert.equal(request.raw,saved)
  assert.equal(fresh.save(state,request),true)
  assert.equal(slot().data.city.cash,120)
  assert.equal(fresh.save(state),true)
  assert.equal(localStorage.getItem('astra.free-roam'),legacy)
})

test('a second tab invalidates both serial updates and open overwrite confirmations',t=>{
  storage(t)
  const state=trip(),initial=snapshot(state),slot=()=>afterHoursSave(85,initial)
  const a=manualTrips(slot,()=>true,initial),b=manualTrips(slot,()=>true,initial)
  t.mock.method(Date,'now',()=>1234)
  state.city=scene().city.snapshot()
  assert.equal(a.save(state),true)
  assert.ok(b.load())
  state.city.cash=153
  assert.equal(a.save(state),true)
  const request=b.save(state)
  assert.equal(request.changed,true)
  state.city.cash=167
  assert.equal(a.save(state),true)
  state.city.cash=120
  assert.match(b.save(state,request),/changed/i)
  assert.equal(slot().data.city.cash,167)
  assert.ok(b.load())
  assert.equal(b.save(state),true)
  assert.equal(a.save(state).saved,'$120 · Russian Hill')
})

test('unavailable storage, damaged data and failed writes never grant overwrite permission',t=>{
  storage(t)
  const state=trip(),initial=snapshot(state),slot=()=>afterHoursSave(85,initial)
  const tab=manualTrips(slot,()=>true,initial),key='astra.after-hours.v1'
  state.city=scene().city.snapshot()
  localStorage.setItem(key,'{')
  assert.equal(tab.load(),false)
  const request=tab.save(state)
  assert.match(request.saved,/Unavailable/)
  assert.equal(localStorage.getItem(key),'{')
  const write=localStorage.setItem
  localStorage.setItem=()=>{throw Error('quota')}
  assert.equal(tab.save(state,request),false)
  localStorage.setItem=write
  assert.equal(tab.save(state).raw,'{')
  state.city.cash=-4
  assert.equal(tab.save(state,request),false)
  state.city.cash=120
  const get=localStorage.getItem
  localStorage.getItem=()=>{throw Error('blocked')}
  assert.match(tab.save(state,request),/unavailable/)
  assert.equal(get(key),'{')
})

for(const count of [85,139])test('manual load imports '+count+' cars only on an empty After Hours slot',t=>{
  storage(t)
  const state=trip(count===139),initial=snapshot(state)
  const legacy='astra.free-roam',slot='astra.after-hours.v1'
  assert.ok(writeSave(state))
  const old=localStorage.getItem(legacy)
  assert.deepEqual(afterHoursSave(count,initial).data.player,initial.player)
  assert.equal(localStorage.getItem(slot),null)
  const {city}=scene()
  assert.ok(city.payForward(18,90))
  state.city=city.snapshot()
  assert.equal(writeSave(state),false)
  assert.ok(writeAfterHours(state))
  const saved=localStorage.getItem(slot)
  assert.deepEqual(afterHoursSave(count,initial).data.city,state.city)
  assert.equal(afterHoursSave(count,initial).data.pitch,1.22)
  assert.equal(afterHoursSave(count===85?139:85).data,null)
  state.city.cash=-1
  assert.equal(writeAfterHours(state),false)
  assert.equal(localStorage.getItem(slot),saved)
  for(const broken of ['{','null',JSON.stringify(initial),JSON.stringify(snapshot(state))]){
    localStorage.setItem(slot,broken)
    assert.equal(afterHoursSave(count,initial).data,null)
  }
  localStorage.setItem(slot,saved)
  localStorage.setItem=()=>{throw Error('quota')}
  state.city.cash=20
  assert.equal(writeAfterHours(state),false)
  assert.equal(localStorage.getItem(slot),saved)
  assert.equal(localStorage.getItem(legacy),old)
})

test('live update consumes city memory once and leaves the manual slot alone',t=>{
  storage(t)
  const state=trip(),initial=snapshot(state)
  const {city,fare}=scene()
  assert.ok(fare('Maya'))
  assert.ok(city.commit('pursuit',{active:true,seconds:12}))
  state.city=city.snapshot()
  assert.ok(stageRestart(state,'old'))
  const resumed=resumeRestart(85,'new',initial)
  assert.equal(resumed.time,state.time)
  assert.deepEqual(resumed.city,state.city)
  assert.equal(resumeRestart(85,'new',initial),null)
  assert.equal(localStorage.getItem('astra.after-hours.v1'),null)
})

test('a returning Juniper restart can recover the wallet only from the same live trip',t=>{
  storage(t)
  const {city,fare}=scene()
  assert.ok(fare(2))
  const state={...trip(),city:city.snapshot()},initial=snapshot(state)
  for(const same of [true,false]){
    assert.ok(stageRestart(state,'AH'))
    // Juniper reads the full roster, then rewrites the trip without newer fields.
    const full=JSON.parse(sessionStorage.getItem('astra.updating')).save.juniper
    const time=(same?full.time:state.time)+1
    const earlier={...state,time,city:undefined}
    const receipt=sessionStorage.getItem('astra.updating.city')
    assert.ok(stageRestart(earlier,'Juniper'))
    sessionStorage.setItem('astra.updating.city',receipt)
    const restored=resumeRestart(85,'AH',initial)
    assert.equal(restored.time,state.time+1)
    assert.deepEqual(restored.city,same?state.city:undefined)
    assert.equal(sessionStorage.getItem('astra.updating.city'),null)
  }
})

test('stowing Pulse on a save does not let one demonstration cause a second incident',()=>{
  const {city,event,advance,events}=scene()
  assert.ok(city.emit(event('pulse-burst')))
  assert.ok(city.restore(city.snapshot(),0))
  advance(179)
  assert.equal(city.emit(event('pulse-burst')),false)
  assert.equal(events.length,1)
  advance(1)
  assert.ok(city.emit(event('pulse-burst')))
  assert.equal(events.length,2)
})

test('a returning Juniper trip releases a favorite moved outside the old solid lot without touching the manual slot',t=>{
  storage(t)
  const state=trip(),initial=snapshot(state)
  const {city}=scene()
  const garage={version:1,roster:85,claimed:[],stored:0,finishes:[[0,2,1]]}
  state.cars[0].p={x:-30,z:41}
  assert.ok(city.commit('garage',garage,{cost:65}))
  state.city=city.snapshot()
  assert.ok(writeAfterHours(state))
  assert.ok(stageRestart(state,'after-hours'))
  const full=JSON.parse(sessionStorage.getItem('astra.updating')).save.juniper
  const receipt=sessionStorage.getItem('astra.updating.city')
  state.cars[0].p={x:-30,z:50}
  assert.ok(stageRestart({...state,time:full.time+1,city:undefined},'Juniper'))
  sessionStorage.setItem('astra.updating.city',receipt)
  const back=resumeRestart(85,'after-hours',initial)
  assert.equal(back.cars[0].z,50)
  assert.equal(back.city.cash,55)
  assert.deepEqual(back.city.modules.garage,{...garage,stored:null})
  assert.deepEqual(afterHoursSave(85).data.city.modules.garage,garage)
})

test('stowed Pulse retains the quiet interval on manual and live restart paths',t=>{
  storage(t)
  const state=trip(),initial=snapshot(state)
  state.time=2981/60
  const city=createCity({now:()=>2748,vehicleCount:85,
    modules:{pulse:{snapshot:()=>({v:1,release:2964})}}})
  assert.ok(city.emit({kind:'pulse-burst',intensity:.45,tick:2748,x:0,z:74}))
  state.city=city.snapshot()
  assert.ok(writeAfterHours(state))
  assert.ok(stageRestart(state,'old'))
  for(const save of [afterHoursSave(85,initial).data,resumeRestart(85,'new',initial)]){
    assert.deepEqual(save.city.modules.pulse,{v:1,release:2964})
    assert.equal(save.city.last['pulse-burst'],2748)
    for(const release of [-1,2747,2964.5,2982,null]){
      save.city.modules.pulse.release=release
      assert.equal(validCity(save.city,2981),false)
    }
    delete save.city.modules.pulse
    assert.ok(validCity(save.city,2981))
  }
})

test('looking for a saved trip checks the live module formats without restoring or charging',()=>{
  let calls=0
  const {city}=scene({modules:{fares:{
    validate:value=>value.v===1,
    restore:()=>calls++
  }}})
  const before=city.snapshot()
  const saved={...before,cash:52,modules:{fares:{v:1}}}
  assert.ok(city.canRestore(saved,0))
  assert.ok(city.canRestore(undefined,0))
  assert.equal(city.canRestore({...saved,cash:-1},0),false)
  assert.equal(city.canRestore({...saved,modules:{fares:{v:2}}},0),false)
  assert.equal(calls,0)
  assert.deepEqual(city.snapshot(),before)
  assert.ok(city.restore(saved,0))
  assert.equal(calls,1)
  assert.equal(city.cash,52)
})
