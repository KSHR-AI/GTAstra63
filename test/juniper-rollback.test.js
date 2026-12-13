import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {seedDistrict} from '../src/district.js'
import {createOnFoot} from '../src/on-foot.js'
import {ground,wall,freePosition} from '../src/world.js'
import {clearance,restorePositions} from '../src/traffic.js'
import {advanceVehicle} from '../src/vehicle-impact.js'
import {snapshot,loadSave,writeSave,stageRestart,resumeRestart,validSave} from '../src/saves.js'

// Captured with Save game in the unmodified a8e6329 browser build. Pin the
// reader too, so this runs in source archives and shallow checkouts. Only
// resolve its five unchanged imports against this checkout.
const fixture=name=>readFileSync(new URL('./fixtures/a8e6329-'+name,import.meta.url),'utf8')
const original=fixture('saves.js.txt')
assert.equal(createHash('sha1').update('blob '+Buffer.byteLength(original)+'\0'+original).digest('hex'),
  'cfe1b76c583096945abf3a922d358ae7795e325c')
const source=original.replaceAll("from './","from '"+new URL('../src/',import.meta.url))
const base=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const baseline=JSON.parse(fixture('trip.json'))
const slot='astra.free-roam',resume='astra.updating',receipt='astra.updating.view'

function storage(t){
  for(const name of ['localStorage','sessionStorage']){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name),values=new Map()
    Object.defineProperty(globalThis,name,{configurable:true,value:{
      getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)
    }})
    t.after(()=>previous?Object.defineProperty(globalThis,name,previous):delete globalThis[name])
  }
}

function state(data){
  const cars=data.cars.map(({x,z,...c})=>({...c,p:{x,z}}))
  return {...data,cars,ride:cars[data.ride],player:{position:{...data.player}}}
}

function district(stress=false){
  const cars=[]
  seedDistrict({stress,south:true,pedestrian(){},addCar(x,z,a,variant,color,auto=0){
    cars.push({p:{x,z},a,auto})
  }})
  return snapshot({...state(baseline),cars})
}

test('the captured 83-car slot and restart upgrade without rewriting a single old vehicle',t=>{
  storage(t)
  assert.ok(base.validSave(baseline,83))
  const raw=JSON.stringify(baseline),initial=district()
  localStorage.setItem(slot,raw)
  assert.ok(base.stageRestart(state(baseline),'base'))
  for(const save of [loadSave(85,initial),resumeRestart(85,'current',initial)]){
    assert.ok(validSave(save,85))
    assert.deepEqual(save.cars.slice(0,83),baseline.cars)
    assert.deepEqual(save.cars.slice(83),initial.cars.slice(83))
    assert.deepEqual(save.player,baseline.player)
  }
  assert.equal(localStorage.getItem(slot),raw)
  assert.equal(resumeRestart(85,'current',initial),null)
})

for(const stress of [false,true])test('real v1 manual and live rollback preserve all '+(stress?139:85)+' cars',t=>{
  storage(t)
  const initial=district(stress),count=initial.cars.length,old=count-2,estate=stress?113:59
  for(const [x,z,ride,pitch] of [[-1.6,67,-1,1.38],[30,432,-1,-1.25],
    [-13,296,-1,.155],[15,-151,-1,.15],[0,67,0,.19],[0,432,0,.19],
    [6.6,335,old,.19],[-56.6,445,old+1,.19],[0,-286,old,.19]]){
    const current=state(initial)
    Object.assign(current,{firstPerson:true,inside:true,pitch,yaw:.3,ride:current.cars[ride]})
    current.player.position={x,z}
    if(current.ride)Object.assign(current.ride,{auto:0,p:{x,z}})
    current.cars[estate].p={x:60,z:364}
    current.recent=[old,estate,0].filter(id=>id!==ride)
    assert.ok(writeSave(current))
    const manual=localStorage.getItem(slot)
    const legacy=base.loadSave(old)
    assert.ok(base.validSave(legacy,old))
    assert.equal(legacy.ride,ride>=old?-1:ride)
    assert.deepEqual(legacy.recent,current.recent.filter(id=>id<old))
    assert.ok(legacy.player.z<=293.6&&!wall(legacy.player.x,legacy.player.z,.4))
    if(z===67)assert.deepEqual(legacy.player,{x,z})
    if(x===15)assert.ok(legacy.player.x<=13.6)
    for(const [id,car] of legacy.cars.entries()){
      if(id!==estate && id!==ride)assert.deepEqual(car,initial.cars[id])
      else assert.ok(car.z<=291.8&&!wall(car.x,car.z,2.2,car.a))
    }
    // The manual slot and live return deliberately have different cameras.
    assert.deepEqual(loadSave(count,initial),{...snapshot(current),savedAt:legacy.savedAt})
    current.pitch=ride===-1 ? .51 : .17
    assert.ok(stageRestart(current,'current'))
    const down=base.resumeRestart(old,'base')
    assert.equal(sessionStorage.getItem(resume),null)
    assert.ok(base.validSave(down,old))
    assert.deepEqual(down.player,legacy.player)
    if(down.ride!==-1)down.yaw=down.cars[down.ride].a
    assert.ok(base.stageRestart(state(down),'base'))
    const returned=resumeRestart(count,'current',initial)
    assert.deepEqual(returned,{...snapshot(current),savedAt:down.savedAt})
    assert.equal(sessionStorage.getItem(receipt),null)
    assert.equal(resumeRestart(count,'current',initial),null)
    assert.equal(localStorage.getItem(slot),manual)
    assert.equal(loadSave(count,initial).pitch,pitch)
  }
})

test('a direct handoff and an early 85-car preview both keep the full Juniper roster',t=>{
  storage(t)
  const initial=district(),current=state(initial)
  current.player.position={x:30,z:432}
  current.firstPerson=true
  current.pitch=1.38
  const early=snapshot(current)
  localStorage.setItem(slot,JSON.stringify(early))
  assert.deepEqual(loadSave(85,initial),early)
  assert.ok(stageRestart(current,'preview'))
  const trip=resumeRestart(85,'later',initial)
  assert.deepEqual(trip,{...early,savedAt:trip.savedAt})
  assert.equal(sessionStorage.getItem(receipt),null)
  assert.equal(localStorage.getItem(slot),JSON.stringify(early))
})

test('the legacy game can change the weather, move and park cars without losing Juniper',t=>{
  storage(t)
  const initial=district(),manual=state(initial)
  manual.player.position={x:-1.6,z:67}
  manual.cars[83].p={x:-60,z:404}
  manual.sky={...manual.sky,weather:'fog'}
  assert.ok(writeSave(manual))
  const raw=localStorage.getItem(slot)
  for(const move of [false,true]){
    const live=state(initial)
    live.sky={...live.sky,weather:'clear'}
    live.player.position={x:30,z:432}
    Object.assign(live.cars[83],{p:{x:60,z:472},a:.43,damage:[{x:.96,z:1,force:.51}]})
    live.cars[59].p={x:0,z:364}
    live.recent=[83,59,0]
    live.firstPerson=true
    live.pitch=1.38
    assert.ok(stageRestart(live,'current'))
    const old=state(base.resumeRestart(83,'base'))
    old.sky.weather='rain'
    old.time+=2
    old.cars[0].p={x:5,z:70}
    if(move){
      old.player.position.z-=1
      old.yaw=1.1
      old.pitch=.22
      old.recent=[0,59]
    }
    assert.ok(base.stageRestart(old,'base'))
    const back=resumeRestart(85,'current',initial)
    assert.equal(back.sky.weather,'rain')
    assert.equal(back.time,live.time+2)
    assert.deepEqual(back.player,move?old.player.position:live.player.position)
    assert.equal(back.pitch,move ? .22 : 1.38)
    assert.equal(back.yaw,move?1.1:live.yaw)
    assert.equal(back.firstPerson,true)
    assert.deepEqual(back.cars[0],snapshot(old).cars[0])
    for(const id of [59,83,84])assert.deepEqual(back.cars[id],snapshot(live).cars[id])
    assert.deepEqual(back.recent,move?[0,83,59]:[83,59,0])
    assert.equal(sessionStorage.getItem(receipt),null)
    assert.equal(localStorage.getItem(slot),raw)
    assert.equal(loadSave(85,initial).sky.weather,'fog')
    assert.equal(loadSave(85,initial).cars[83].x,-60)
  }
})

test('an explicit v1 overwrite or fresh start does not resurrect a previous Juniper vehicle',t=>{
  storage(t)
  const initial=district(),current=state(initial)
  current.player.position={x:30,z:432}
  current.cars[83].p={x:60,z:472}
  current.recent=[83]
  assert.ok(writeSave(current))
  assert.ok(stageRestart(current,'current'))
  const old=state(base.resumeRestart(83,'base'))
  assert.ok(base.writeSave(old))
  const overwritten=localStorage.getItem(slot)
  const restored=loadSave(85,initial)
  assert.deepEqual(restored.player,old.player.position)
  assert.deepEqual(restored.cars[83],initial.cars[83])
  // Restart on the base, then spend longer in the new game than in the
  // original trip before installing the update in this very same tab.
  const fresh=state(baseline)
  fresh.time+=5
  assert.ok(base.stageRestart(fresh,'base'))
  const back=resumeRestart(85,'current',initial)
  assert.deepEqual(back.player,baseline.player)
  assert.deepEqual(back.cars[83],initial.cars[83])
  assert.deepEqual(back.recent,[])
  assert.equal(localStorage.getItem(slot),overwritten)
})

test('walking into a hidden roadster on v1 leaves the player free to move on return',t=>{
  storage(t)
  const initial=district(),live=state(initial)
  const spot={x:5.5,z:14}
  live.player.position={x:5.5,z:17.2}
  Object.assign(live.cars[83],{p:spot,a:0,damage:[{x:.96,z:1,force:.51}]})
  live.recent=[83]
  assert.ok(writeSave(live))
  const raw=localStorage.getItem(slot)
  assert.ok(stageRestart(live,'current'))
  const old=state(base.resumeRestart(83,'base'))
  old.player.position={...spot}
  old.time+=1
  assert.ok(base.stageRestart(old,'base'))
  const back=resumeRestart(85,'current',initial)
  assert.deepEqual(back.cars[83],snapshot(live).cars[83])
  assert.equal(localStorage.getItem(slot),raw)
  assert.deepEqual(loadSave(85,initial).player,live.player.position)

  // Check the same pose from a manual slot written by an affected build.
  assert.ok(writeSave(state(back)))
  for(const save of [back,loadSave(85,initial)]){
    const before=structuredClone(save)
    const {cars,player}=restorePositions(save)
    assert.deepEqual(player,spot)
    assert.deepEqual(save,before)
    assert.deepEqual(cars.slice(0,83),save.cars.slice(0,83))
    const vehicles=cars.map((p,i)=>({p,a:save.cars[i].a}))
    const blocked=p=>wall(p.x,p.z,.4)||vehicles.some(c=>clearance(p,c)<1.28)
    assert.ok(!blocked(player))
    assert.ok(Math.hypot(cars[83].x-spot.x,cars[83].z-spot.z)<1.5)
    assert.ok(!wall(cars[83].x,cars[83].z,2.2,0))
    const actor={position:{...player},rotation:{},userData:{}}
    const walk=createOnFoot(actor,ground,blocked)
    for(let i=0;i<20;i++)walk.step(1/60,{f:1,r:0,yaw:0})
    assert.ok(actor.position.z<spot.z-1)
  }
})

test('shared cars and seated players keep their spots when the Juniper roster rejoins',t=>{
  storage(t)
  for(const stress of [false,true]){
    const initial=district(stress),count=initial.cars.length,hidden=count-2
    assert.deepEqual(restorePositions(initial),{cars:initial.cars,player:initial.player})
    const live=state(initial),spot={x:5.5,z:14}
    Object.assign(live.cars[hidden],{p:spot,a:0})
    assert.ok(stageRestart(live,'current'))
    const old=state(base.resumeRestart(hidden,'base'))
    old.ride=old.cars[0]
    old.ride.p={...spot}
    old.time+=1
    assert.ok(base.stageRestart(old,'base'))
    const back=resumeRestart(count,'current',initial)
    assert.equal(back.ride,0)
    // Try the same conflict parked, driving the shared car, then driving
    // the higher-ID roadster. Never relocate the car under the driver.
    for(const id of [-1,0,hidden]){
      const trip=state(back)
      trip.ride=trip.cars[id]
      trip.player.position={x:-1.6,z:74}
      assert.ok(writeSave(trip))
      const save=loadSave(count,initial)
      const {cars,player}=restorePositions(save)
      const kept=id===hidden?hidden:0,other=kept===0?hidden:0
      assert.deepEqual(cars[kept],save.cars[kept])
      if(id!==-1)assert.equal(player,cars[id])
      else assert.deepEqual(player,trip.player.position)
      assert.ok(Math.abs(cars[other].x-spot.x)>=1.96)
      assert.ok(!wall(cars[other].x,cars[other].z,2.2,0))
      for(let i=0;i<count;i++)if(i!==other)assert.equal(cars[i],save.cars[i])
    }
  }
})

test('legal close parking and parallel lanes survive a restore without nudging neighbors',()=>{
  const data=district()
  Object.assign(data.cars[0],{x:3.4,z:14,a:0})
  Object.assign(data.cars[83],{x:5.5,z:14,a:0})
  data.player={x:6.8,z:14}
  assert.deepEqual(restorePositions(data),{cars:data.cars,player:data.player})
})

test('relocating a bumper covering the player leaves the approach clear in either direction',()=>{
  for(const yaw of [0,Math.PI]){
    const data=district()
    Object.assign(data.cars[83],{x:5.5,z:14,a:0})
    data.yaw=yaw
    data.player={x:5.5,z:14+Math.cos(yaw)*1.356325}
    const {player,cars}=restorePositions(data)
    assert.deepEqual(player,data.player)
    const moved={p:cars[83],a:0}
    const actor={position:{...player},rotation:{},userData:{}}
    const walk=createOnFoot(actor,ground,p=>wall(p.x,p.z,.4)||clearance(p,moved)<1.28)
    for(let i=0;i<30;i++)walk.step(1/60,{f:1,r:0,yaw})
    assert.ok((player.z-actor.position.z)*Math.cos(yaw)>2)
  }
})

test('moving after downgrade, a stale receipt or a broken copy cannot redirect a new trip',t=>{
  storage(t)
  const initial=district(),current=state(initial)
  current.player.position={x:30,z:432}
  for(const action of ['move','expired','damaged','same build']){
    assert.ok(stageRestart(current,'current'))
    if(action==='same build'){
      assert.equal(resumeRestart(85,'current',initial),null)
      assert.equal(sessionStorage.getItem(receipt),null)
      continue
    }
    const old=base.resumeRestart(83,'base')
    if(action==='move')old.player.x+=.4
    if(action==='expired'){
      const view=JSON.parse(sessionStorage.getItem(receipt))
      view.savedAt=view.juniper.savedAt=Date.now()-180001
      sessionStorage.setItem(receipt,JSON.stringify(view))
    }
    if(action==='damaged')sessionStorage.setItem(receipt,'{')
    assert.ok(base.stageRestart(state(old),'base'))
    assert.deepEqual(resumeRestart(85,'current',initial).player,old.player)
    assert.equal(sessionStorage.getItem(receipt),null)
  }
  assert.ok(writeSave(current))
  const raw=localStorage.getItem(slot)
  sessionStorage.setItem=()=>{throw Error('quota')}
  assert.equal(stageRestart(current,'current'),false)
  assert.equal(sessionStorage.getItem(resume),null)
  assert.equal(localStorage.getItem(slot),raw)
  const broken=JSON.parse(raw)
  broken.juniper.cars.pop()
  localStorage.setItem(slot,JSON.stringify(broken))
  assert.equal(loadSave(85,initial),null)
})

test('an old lower Hyde save clears the new frontage and a real forward step succeeds',t=>{
  storage(t)
  const initial=district()
  for(const x of [-13.3,13.3])for(const z of [-165,-155,-146,-221,-210,-201]){
    const player={x,z}
    // The old solid lots started at |x|=14, plus a 40 cm walking radius.
    if(!wall(x,z,.4))continue
    localStorage.setItem(slot,JSON.stringify({...baseline,player}))
    const saved=loadSave(85,initial)
    const start=freePosition(saved.player,.4)
    assert.ok(!wall(start.x,start.z,.4))
    assert.ok(Math.hypot(x-start.x,z-start.z)<2)
    let travel=0
    for(let i=0;i<8;i++){
      const actor={position:{...start},rotation:{},userData:{}}
      const walker=createOnFoot(actor,ground,p=>wall(p.x,p.z,.4))
      for(let j=0;j<20;j++)walker.step(1/60,{f:1,r:0,yaw:i*Math.PI/4})
      const distance=Math.hypot(actor.position.x-start.x,actor.position.z-start.z)
      if(x===-13.3&&z===-165&&i===0)assert.ok(distance>1)
      travel=Math.max(travel,distance)
    }
    assert.ok(travel>1)
    assert.deepEqual(saved.player,player)
  }
  const parked={x:-12.9,z:-165}
  assert.ok(wall(parked.x,parked.z,2.2))
  const car={p:freePosition(parked,2.2),a:0}
  assert.ok(!wall(car.p.x,car.p.z,2.2))
  for(let i=0;i<10;i++)assert.equal(advanceVehicle(car,{heading:0,course:0,speed:6},1/60,()=>false),null)
  assert.ok(car.p.z<parked.z-.9)
})
