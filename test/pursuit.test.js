import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {createPursuit,validate} from '../src/pursuit.js'
import {createCableLine,blocksTramCar} from '../src/cable-line.js'
import {createTraffic,vehicleGap} from '../src/traffic.js'
import {seedDistrict} from '../src/district.js'
import {wall} from '../src/world.js'
import {advanceVehicle} from '../src/vehicle-impact.js'
import {snapshot,writeAfterHours,afterHoursSave} from '../src/saves.js'
import {createCity} from '../src/city.js'

const event={kind:'vehicle-taken',x:1.1,z:-286,tick:0,intensity:1}
function setup(options={}){
  const p=new Vector3(event.x,0,event.z)
  const ride={p,a:0,auto:0}
  const events=[]
  const chase=createPursuit({cars:[ride],crowd:[],onIncident:e=>events.push(e),...options})
  let tick=0
  function run(n,overrides={}){
    for(let i=0;i<n;i++){
      chase.step({p,ride,time:++tick/60,speed:0,...overrides})
      assert.ok(validate(chase.snapshot()))
    }
  }
  return {chase,p,ride,events,run}
}

test('severe driver impact at the pier starts dispatch, repeated taps and scrapes do not',()=>{
  const {chase,p,ride,run}=setup()
  for(const speed of [1,8,17,19,38]){
    p.z=-285.999
    const motion={speed,course:0,heading:0}
    const hit=advanceVehicle(ride,motion,1/60,()=>false)
    assert.equal(hit.kind,'wall')
    assert.equal(chase.impact(hit,speed,0),speed===38)
    if(speed<20)assert.equal(chase.snapshot(),null)
  }
  run(1)
  assert.equal(chase.units.length,1)
  const quiet=setup().chase
  for(const intensity of [0,.2,.65,.77]){
    assert.equal(quiet.incident({...event,kind:'parked-impact',intensity}),false)
  }
  assert.equal(quiet.impact({force:1,closing:8},35,1),false)
  assert.equal(quiet.impact({force:1,closing:33},0,1),false)
  assert.equal(quiet.incident({...event,kind:'pursuit-caught'}),false)
  assert.equal(quiet.incident({...event,intensity:Infinity}),false)
})

test('caught at low speed once, grace, then free roam and a new response',()=>{
  const {chase,run,events}=setup()
  assert.ok(chase.incident(event))
  assert.equal(chase.incident(event),false)
  run(220)
  assert.ok(chase.snapshot().lock>0)
  const frozen=chase.snapshot()
  assert.deepEqual(chase.snapshot(),frozen)
  run(240,{busy:true,ride:null})
  assert.equal(chase.snapshot().lock,frozen.lock)
  assert.equal(events.length,0)
  run(330,{ride:null})
  assert.equal(events.length,1)
  assert.equal(events[0].kind,'pursuit-caught')
  assert.equal(events[0].vehicleId,undefined)
  assert.equal(chase.incident({...event,tick:800}),false)
  run(500)
  assert.equal(chase.snapshot(),null)
  assert.equal(chase.units.length,0)
  assert.equal(events.length,1)
  assert.ok(chase.incident({...event,tick:1300}))
  run(30)
  assert.ok(chase.restore(null))
  assert.equal(chase.units.length,0)
  assert.equal(chase.snapshot(),null)
})

test('After Hours warns on a first burst, escalates a repeat and settles once across saves',()=>{
  let tick=0
  const modules={},feedback=[],events=[]
  const city=createCity({now:()=>tick,vehicleCount:1,modules,feedback:(title)=>feedback.push(title),
    onIncident:e=>{events.push(e);chase.incident(e)}})
  const {chase,p,ride}=setup({city})
  modules.pursuit={validate,snapshot:chase.snapshot}
  function burst(){return city.emit({...event,tick,kind:'pulse-burst',intensity:.45})}
  function run(n,busy=false){
    for(let i=0;i<n;i++)chase.step({time:++tick/60,p,ride:null,speed:0,busy})
  }
  function reload(){
    const save=city.snapshot()
    assert.ok(city.restore(save,tick))
    chase.restore(null)
    assert.ok(chase.restore(city.read('pursuit')))
    assert.deepEqual(city.snapshot(),save)
  }
  assert.ok(burst())
  assert.equal(chase.pending,false)
  assert.equal(city.reputation(p.x,p.z),0)
  assert.match(feedback.at(-1),/no penalty/)
  run(901)
  assert.ok(burst())
  assert.equal(chase.pending,false)
  reload()
  run(180)
  assert.ok(burst())
  assert.equal(burst(),false)
  assert.equal(events.length,3)
  assert.equal(chase.active,true)
  run(230)
  reload()
  const locked=chase.snapshot().lock
  run(90,true)
  assert.equal(chase.snapshot().lock,locked)
  run(330)
  assert.equal(chase.snapshot().caught,true)
  assert.equal(city.cash,95)
  reload()
  run(480)
  assert.equal(city.cash,95)
  assert.equal(chase.pending,false)
  assert.equal(feedback.filter(f=>f==='Caught').length,1)
  assert.ok(city.emit({...event,tick,vehicleId:0}))
  assert.equal(chase.active,true)
  chase.step({time:++tick/60,p,ride,speed:5})
  p.z=-368
  run(480)
  assert.equal(feedback.at(-1),'All clear')
  assert.equal(city.cash,95)
})

test('city receives the terminal event atomically once, even across a transfer',()=>{
  const commits=[]
  const city={commit(...args){commits.push(args);return true}}
  const {chase,run,events,p}=setup({city})
  assert.equal(chase.impact({force:1,closing:33},35,1),false)
  chase.incident(event)
  run(30)
  chase.incident({...event,kind:'pulse-burst',tick:30})
  run(30)
  assert.equal(chase.snapshot().level,2)
  chase.incident({...event,kind:'parked-impact',tick:60})
  run(10,{busy:true})
  assert.equal(chase.snapshot().level,3)
  run(10,{ride:null,speed:5})
  assert.equal(chase.units.length,3)
  p.z=-368
  run(479,{ride:null,speed:5})
  assert.ok(chase.active)
  run(1,{ride:null,speed:5})
  assert.equal(chase.active,false)
  const outcomes=commits.filter(c=>c[2])
  assert.equal(outcomes.length,1)
  const [[slot,next,{event:outcome}]]=outcomes
  assert.equal(slot,'pursuit')
  assert.deepEqual(next,chase.snapshot())
  assert.deepEqual(outcome,{kind:'pursuit-ended',tick:560,x:p.x,z:p.z,intensity:1})
  assert.equal(events.length,0)
  run(480)
  assert.deepEqual(commits.at(-1),['pursuit',null])
  assert.ok(commits.length<16)
})

test('manual save round trip preserves live units, catch time, and grace without re-emitting',()=>{
  const {chase,run,ride,events}=setup()
  chase.incident(event)
  run(430)
  const data=chase.snapshot()
  assert.ok(data.units.some(u=>u.next!==null))
  assert.ok(JSON.stringify(data).length<4096)
  let slot
  globalThis.localStorage={setItem(k,v){slot=v},getItem(){return slot}}
  try{
    const city=createCity({now:()=>430,vehicleCount:1,modules:{pursuit:chase}})
    const game={cars:[ride],ride,time:430/60,yaw:0,pitch:.1,city:city.snapshot()}
    assert.equal(snapshot(game).cars.length,1)
    assert.ok(writeAfterHours(game))
    run(80)
    const outcome=chase.snapshot()
    assert.equal(outcome.caught,true)
    const resume=setup()
    assert.ok(resume.chase.restore(afterHoursSave(1).data.city.modules.pursuit))
    assert.deepEqual(resume.chase.snapshot(),data)
    data.units[0].s=0
    assert.notDeepEqual(resume.chase.snapshot(),data)
    run(100)
    assert.ok(chase.restore(outcome))
    run(80)
    assert.equal(events.length,1)
    resume.run(80)
    assert.deepEqual(resume.chase.snapshot(),outcome)
  }finally{delete globalThis.localStorage}
})

test('malformed and oversized snapshots fail before mutation',()=>{
  const {chase,run}=setup()
  chase.incident(event)
  run(10)
  const good=chase.snapshot()
  for(const patch of [{age:Infinity},{lost:480},{lock:-1},{last:'2'},{level:4},{extra:'x'.repeat(5000)},
    {units:[null]},{units:[{...good.units[0],lane:32100}]},{units:[{...good.units[0],t:9}]}]){
    assert.equal(chase.restore({...good,...patch}),false)
    assert.deepEqual(chase.snapshot(),good)
  }
})

test('double-density rolling district, rail, walkers and opposing cars share the road',()=>{
  const cars=[],crowd=[],tram=createCableLine()
  const noop=()=>{}
  seedDistrict({afterHours:true,stress:true,south:true,
    addCar(x,z,a,variant,color,auto=0,ridge){
      cars.push({p:new Vector3(x,0,z),a,auto,ridge,obj:{userData:{drive:noop}}})
    },
    pedestrian(x,z,dir,alongX=false,route){
      crowd.push({p:new Vector3(x,0,z),dir,alongX,route,panic:0,
        obj:{rotation:{},userData:{animate:noop}}})
    }
  })
  const chase=createPursuit({cars,crowd,tram})
  const traffic=createTraffic({cars,crowd,tram,responders:chase.units,pose:noop})
  const ride=cars[0],p=ride.p
  chase.incident({...event,x:p.x,z:p.z})
  const seen=new Set()
  let peak=0,travel=0
  for(let tick=1;tick<=3300&&chase.active;tick++){
    const time=tick/60
    const frame={time,p,ride,speed:7}
    traffic.update({...frame,dt:1/60})
    const prev=new Map(chase.units.map(u=>[u,u.p.clone()]))
    chase.step(frame)
    if(prev.size!==chase.units.length)traffic.reindex()
    peak=Math.max(peak,chase.units.length)
    for(const u of chase.units){
      if(prev.has(u)){
        const d=u.p.distanceTo(prev.get(u))
        assert.ok(d<.42,'continuous travel')
        travel+=d
      }
      seen.add(u.lane.id)
      assert.ok(!blocksTramCar(tram,u.p,u.a))
      assert.ok(!wall(u.p.x,u.p.z,2.2,u.a))
      assert.ok(cars.every(c=>vehicleGap(u.p,u.a,c)>=1.959))
      assert.ok(chase.units.every(c=>c===u||vehicleGap(u.p,u.a,c)>=1.959))
    }
  }
  assert.equal(cars.length,139)
  assert.equal(peak,3)
  assert.ok(seen.size>=3&&travel>90)
  assert.equal(chase.active,false)
})

test('moving target draws units from separate blocks, then a sustained gap ends the chase',()=>{
  const {p,ride,chase,events}=setup()
  chase.incident(event)
  let distance=0
  const previous=new Map()
  for(let tick=1;tick<=720;tick++){
    const speed=-Math.min(8,tick/5)
    p.z-=speed/60
    chase.step({time:tick/60,p,ride,speed})
    assert.ok(validate(chase.snapshot()))
    assert.equal(chase.snapshot().lock,0)
    for(const unit of chase.units){
      const prior=previous.get(unit)
      if(prior){
        const step=prior.distanceTo(unit.p)
        assert.ok(step<.45)
        distance+=step
      }
      previous.set(unit,unit.p.clone())
    }
  }
  assert.ok(distance>180)
  assert.equal(chase.units.length,3)
  assert.equal(chase.snapshot().level,3)
  assert.ok(chase.units.some(unit=>Math.abs(unit.p.x)>15))
  for(let tick=721;tick<=1600&&chase.active;tick++){
    const speed=-Math.min(35,8+(tick-720)/6)
    p.z-=speed/60
    chase.step({time:tick/60,p,ride,speed})
  }
  assert.equal(events.length,1)
  assert.equal(events[0].kind,'pursuit-ended')
  assert.equal(events[0].vehicleId,0)
})

test('interrupted turn can resume, but a fresh tram or pedestrian takes precedence',()=>{
  const {chase,run}=setup()
  chase.incident(event)
  run(195)
  const current=chase.snapshot()
  assert.ok(current.units[0].next!==null)
  const {p}=chase.units[0]
  for(const options of [{crowd:[{p:p.clone()}]},{tram:{p:p.clone()}}]){
    const other=setup(options).chase
    assert.ok(other.restore(current))
    assert.equal(other.units.length,0)
    assert.equal(other.snapshot().age,current.age)
    assert.equal(other.snapshot().lock,current.lock)
    assert.ok(other.active)
  }
})

test('a vehicle change keeps progress and reports the current driver slot only',()=>{
  const cars=[{p:{x:5,z:-190},a:0,auto:0},{p:{x:1.1,z:-286},a:0,auto:0}]
  const {chase,events,run}=setup({cars})
  chase.incident(event)
  run(210,{ride:null})
  const lock=chase.snapshot().lock
  run(100,{busy:true,ride:cars[1]})
  assert.equal(chase.snapshot().lock,lock)
  run(330,{ride:cars[1]})
  assert.equal(events.length,1)
  assert.equal(events[0].vehicleId,1)
})
