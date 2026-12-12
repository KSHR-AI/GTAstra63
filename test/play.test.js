import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {car} from '../src/car.js'
import {axle,track} from '../src/car-model.js'
import {person} from '../src/person.js'
import {pose,passage,beginTransfer,stepTransfer,followGrade} from '../src/driving.js'
import {ground,windingCenter} from '../src/world.js'
import {clearance} from '../src/traffic.js'
import {validSave,loadSave,writeSave,snapshot} from '../src/saves.js'
import {preferences} from '../src/settings.js'

function coupe(x,z,a=0){
 const obj=car()
 const vehicle={p:obj.position.set(x,0,z),obj,a,auto:0}
 pose(vehicle)
 return vehicle
}

test('tire patches stay grounded on the vertical curves in both directions',()=>{
 let maxError=0
 const c=coupe(0,72)
 const pt=new Vector3()
 for(let dir of [0,Math.PI])for(const winding of [true,false]){
  for(let z=winding?-120:-283;z<=(winding?0:110);z+=.125){
   c.p.x=winding?windingCenter(z):1.1
   c.p.z=z
   c.a=dir+(winding?Math.atan((windingCenter(z-.08)-windingCenter(z+.08))/.16):0)
   pose(c)
   assert.ok(Number.isFinite(followGrade(c.p,c.a,true)))
   for(const [i,h] of c.obj.userData.wheelHeights.entries()){
    pt.set(i%2?track:-track,h,i<2?-axle:axle)
    c.obj.localToWorld(pt)
    maxError=Math.max(maxError,Math.abs(pt.y-ground(pt.x,pt.z)))
   }
  }
 }
 assert.ok(maxError<.03,'largest gap '+maxError)
})

test('the player remains visible through both doors, including on a slope',()=>{
 for(const z of [74,32])for(const side of [-1,1]){
  const c=coupe(1.1,z)
  const player=person(),scene=new Scene()
  scene.add(c.obj,player)
  player.position.set(1.1+side*2.3,ground(1.1+side*2.3,z)+.02,z)
  const route=passage(c,player.position,[c],clearance)
  assert.equal(route.side,side)
  for(const enter of [true,false]){
   if(!enter)scene.attach(player)
   const action=beginTransfer(c,player,route,enter)
   const door=c.obj.getObjectByName(side===-1?'Left door':'Right door')
   let opened=false
   for(let step=0;step<245;step++){
    const done=stepTransfer(action,player,1/60,step/60)
    opened ||= Math.abs(door.rotation.y)>1
    assert.equal(player.visible,true)
    assert.ok(player.getWorldPosition(new Vector3()).toArray().every(Number.isFinite))
    if(done)break
   }
   assert.ok(opened)
   assert.equal(Math.abs(door.rotation.y),0)
   assert.ok(player.parent===(enter?c.obj.userData.cabin:scene))
   if(!enter){
    assert.ok(player.position.distanceTo(route.outside)<1e-5)
    // A pitch/roll half-turn can encode the right final pose but reverse
    // the next movement when the controller replaces just the yaw.
    for(const yaw of [0,.6,Math.PI,-2.8]){
     player.rotation.y=yaw
     const actual=new Vector3(0,0,-1).applyQuaternion(player.quaternion)
     assert.ok(actual.distanceTo(new Vector3(-Math.sin(yaw),0,-Math.cos(yaw)))<1e-6,
       'incorrect forward vector after door '+side+' at z='+z)
    }
   }
  }
 }
})

test('a parked car can obstruct one door or both',()=>{
 const c=coupe(0,72),a=coupe(-2.4,72),b=coupe(2.4,72)
 assert.equal(passage(c,a.p,[c,a],clearance).side,1)
 assert.equal(passage(c,a.p,[c,a,b],clearance),null)
})

test('save validation rejects missing cars and invalid ride states before restoring',()=>{
 const c=coupe(0,72), player=person()
 const state={cars:[c],player,ride:c,time:10,yaw:.1,pitch:.2}
 const data=snapshot(state)
 assert.ok(validSave(data,1))
 for(const changed of [{version:0},{ride:2},{time:Infinity},{player:{x:2000,z:25}},{cars:[{...data.cars[0],auto:6}]}]){
  assert.ok(!validSave({...data,...changed},1))
 }
 assert.ok(!validSave(data,2))
 let saved
 const old=globalThis.localStorage
 try{
  globalThis.localStorage={setItem:(k,v)=>{saved=v},getItem:()=>saved}
  assert.ok(writeSave(state))
  c.p.x=24
  assert.equal(loadSave(1).cars[0].x,0)
  saved='bad json'
  assert.equal(loadSave(1),null)
  globalThis.localStorage={getItem(){throw Error()},setItem(){throw Error()}}
  assert.equal(loadSave(1),null)
  assert.equal(writeSave(state),false)
 }finally{globalThis.localStorage=old}
})

test('settings validate saved bindings and use the OS motion preference by default',()=>{
 const defaults=preferences(null,true)
 assert.equal(defaults.reduced,true)
 const data={mapping:{...defaults.mapping,KeyE:'KeyQ'},volume:2,sensitivity:.1}
 delete data.mapping.KeyQ
 const next=preferences(data)
 assert.equal(next.mapping.KeyE,'KeyQ')
 assert.equal(next.mapping.KeyQ,'KeyE')
 assert.equal(next.volume,1)
 assert.equal(next.sensitivity,.25)
 for(const bad of ['KeyH','Space','<x>','ArrowUp']){
  assert.deepEqual(preferences({mapping:{...data.mapping,KeyE:bad}}).mapping,defaults.mapping)
 }
})

test('standard pad maps axes, analog triggers and button edges without repeats',async()=>{
 const {createController}=await import('../src/settings.js')
 const buttons=Array.from({length:16},()=>({pressed:false,value:0}))
 const pad={mapping:'standard',buttons,axes:[.1,-1,.9,-.1]}
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
 const pads=[null,pad]
 try{
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>pads}})
  const poll=createController()
  buttons[4].pressed=buttons[2].pressed=buttons[3].pressed=buttons[8].pressed=buttons[9].pressed=true
  buttons[7].value=.75
  buttons[6].value=.25
  const input=poll()
  assert.equal(input.throttle,.5)
  assert.equal(input.x,0)
  assert.equal(input.y,-1)
  assert.equal(input.ry,0)
  assert.ok(input.use&&input.pause&&input.map&&input.camera)
  const held=poll()
  assert.ok(!held.use&&!held.pause&&!held.map&&!held.camera)
  assert.ok(held.walk)
  pads.pop()
  assert.equal(poll(),null)
  pads.push(pad)
  assert.ok(poll().use)
 }finally{
  if(original)Object.defineProperty(globalThis,'navigator',original)
  else delete globalThis.navigator
 }
})

test('a 55-car save keeps its ride and occupied parking spaces after the street fills in',()=>{
 const make=(x,z)=>({x,z,a:0,auto:0,velocity:0})
 const data={version:1,savedAt:10,time:36,yaw:0,pitch:.2,ride:0,
   player:{x:-6.56,z:39},cars:Array.from({length:55},(_,i)=>make(i*4,60))}
 data.cars[0]=make(-6.56,39)
 const spots=[make(-6.56,39),make(-6.57,31),make(6.55,23),make(6.59,-30)]
 const initial={cars:[...data.cars,...spots]}
 const old=globalThis.localStorage
 try{
  let written=false
  globalThis.localStorage={getItem:()=>JSON.stringify(data),setItem(){written=true}}
  const next=loadSave(59,initial)
  assert.ok(validSave(next,59))
  assert.deepEqual(next.cars.slice(0,55),data.cars)
  assert.deepEqual(next.player,data.player)
  assert.equal(next.ride,0)
  assert.notEqual(next.cars[55].z,data.player.z)
  assert.deepEqual(next.cars.slice(56),spots.slice(1))
  assert.equal(written,false)
  data.cars[55]=spots[0]
  assert.equal(loadSave(59,initial),null)
 }finally{globalThis.localStorage=old}
})

test('an update resumes in the same car exactly once without touching the manual slot',async()=>{
 const {stageRestart,resumeRestart}=await import('../src/saves.js')
 const vehicle=coupe(1.1,71.7)
 const state={cars:[vehicle],ride:vehicle,player:person(),time:156,yaw:.68,pitch:.12}
 const old=globalThis.sessionStorage
 const values=new Map()
 try{
  globalThis.sessionStorage={setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k),removeItem:k=>values.delete(k)}
  assert.ok(stageRestart(state,'first'))
  assert.equal(resumeRestart(1,'first'),null)
  assert.equal(values.size,0)
  assert.ok(stageRestart(state,'first'))
  const saved=resumeRestart(1,'second')
  assert.equal(saved.ride,0)
  assert.equal(saved.player.z,71.7)
  assert.equal(saved.yaw,.68)
  assert.equal(resumeRestart(1,'second'),null)
  assert.ok(stageRestart(state,'second'))
  assert.equal(resumeRestart(2,'third'),null)
  globalThis.sessionStorage={setItem(){throw Error()},getItem(){throw Error()}}
  assert.equal(stageRestart(state,'second'),false)
  assert.equal(resumeRestart(1,'third'),null)
 }finally{globalThis.sessionStorage=old}
})

test('adding the map, cockpit, cable, weather, photo and clip shortcuts preserves previous bindings',()=>{
 const old=preferences().mapping
 delete old.KeyM
 delete old.KeyC
 delete old.KeyT
 delete old.KeyV
 delete old.KeyP
 delete old.KeyN
 delete old.KeyB
 old.KeyZ='KeyB'
 old.KeyW='KeyN'
 old.KeyS='KeyP'
 old.KeyX='KeyV'
 old.KeyA='KeyM'
 old.KeyD='KeyC'
 old.KeyE='KeyT'
 const settings=preferences({mapping:old})
 for(const [key,value] of Object.entries(old))assert.equal(settings.mapping[key],value)
 assert.equal(new Set(Object.values(settings.mapping)).size,19)
 assert.deepEqual(preferences(settings),settings)
})

test('a layout that already uses B to move gets an independent clip shortcut',()=>{
 const old=preferences().mapping
 delete old.KeyB
 old.KeyW='KeyB'
 const {mapping}=preferences({mapping:old})
 assert.equal(mapping.KeyW,'KeyB')
 assert.equal(mapping.KeyB,'KeyW')
 assert.equal(new Set(Object.values(mapping)).size,19)
})

test('radio bindings coexist with earlier layouts and have an independent volume',()=>{
 const old=preferences().mapping
 delete old.KeyK
 delete old.KeyL
 old.KeyQ='KeyK'
 old.KeyW='KeyL'
 const {mapping,music}=preferences({mapping:old,volume:.8,music:.35})
 assert.equal(music,.35)
 assert.equal(mapping.KeyQ,'KeyK')
 assert.equal(mapping.KeyW,'KeyL')
 assert.deepEqual(new Set([mapping.KeyK,mapping.KeyL]),new Set(['KeyW','KeyQ']))
 assert.equal(preferences({music:-1}).music,0)
 assert.equal(preferences({music:1.2}).music,1)
})
