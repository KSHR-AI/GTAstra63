import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceVehicle} from '../src/vehicle-impact.js'
import {addDamage,panelContact} from '../src/bodywork.js'
import {createTraffic} from '../src/traffic.js'
import {snapshot,validSave} from '../src/saves.js'
import {ground,wall} from '../src/world.js'
import {record,resetObstacles} from '../src/obstacles.js'

const dt=1/60
const car=(x,z,a=0)=>({p:{x,z},a,auto:0,variant:0,obj:{userData:{drive(){}}}})
function drive(ride,speed,blocked=()=>false,heading=ride.a,course=heading){
  const state={speed,heading,course}
  const hit=advanceVehicle(ride,state,dt,blocked)
  return {hit,speed:state.speed}
}

test('open road retains signed distance, handbrake course and steering heading',()=>{
  const c=car(0,90)
  const {hit,speed}=drive(c,-9,undefined,.54,.2)
  assert.equal(hit,null)
  assert.equal(speed,-9)
  assert.equal(c.a,.54)
  assert.equal(c.p.x,Math.sin(.2)*(-9*dt))
  assert.equal(c.p.z,90+Math.cos(.2)*(9*dt))
})

test('reversing into a post resolves the last free pose, rear contact and rebound',t=>{
  t.after(resetObstacles)
  record(.1,99,.21)
  const c=car(0,96.52)
  const {hit,speed}=drive(c,-12)
  assert.equal(hit.kind,'prop')
  assert.ok(hit.nz<-.98 && hit.nx<0)
  assert.ok(Math.abs(Math.hypot(hit.x-.1,hit.z-99)-.21)<.002)
  assert.ok(c.p.z>96.56 && !wall(c.p.x,c.p.z,2.2,c.a))
  assert.equal(hit.y,ground(hit.x,hit.z)+.52)
  assert.ok(speed>0 && speed<3)
  const mark=panelContact(c,hit)
  assert.ok(mark.z>2 && mark.x>0 && mark.force>.45)
  assert.equal(drive(c,speed).hit,null)
})

test('low pressure does not dent or repeatedly bounce against the waterfront',()=>{
  const c=car(0,-286)
  const {hit,speed}=drive(c,.15)
  assert.equal(hit.kind,'wall')
  assert.equal(speed,0)
  assert.equal(hit.force,0)
  assert.deepEqual(addDamage([],panelContact(c,hit)),[])
  assert.equal(drive(c,-1).hit,null)
})

test('a parallel car can roll along a wall after a shallow scrape',()=>{
  const c=car(292.81,0,.16)
  const {hit,speed}=drive(c,20)
  assert.equal(hit.kind,'wall')
  assert.equal(hit.nx,-1)
  assert.ok(Math.abs(hit.scrape)>19)
  assert.ok(hit.force<.3 && speed>18 && speed<20)
  assert.ok(c.a<.16 && c.p.z<-.31)
  assert.equal(panelContact(c,hit).x,.96)
  assert.equal(wall(c.p.x,c.p.z,2.2,c.a),false)
  for(let i=0;i<6;i++)drive(c,15)
  assert.ok(c.p.z< -1.65)
  assert.equal(wall(c.p.x,c.p.z,2.2,c.a),false)
})

test('a downhill hit dents both cars on opposing ends and sends the parked car forward',()=>{
  const c=car(6.59,35.9),parked=car(6.59,31.3)
  const cars=[c,parked],traffic=createTraffic({cars,crowd:[],pose(){}})
  const {hit,speed}=drive(c,25,traffic.blocked)
  assert.equal(hit.kind,'car')
  assert.equal(hit.other,parked)
  assert.ok(speed< -3 && speed> -4)
  assert.deepEqual(panelContact(c,hit),{x:0,z:-2.24,force:1})
  assert.deepEqual(panelContact(parked,hit),{x:0,z:2.24,force:1})
  assert.ok(c.p.z>=35.76 && c.p.z<35.764)
  traffic.deflect(hit)
  const step=()=>traffic.update({time:1,dt,ride:c,p:c.p})
  for(let n=0;n<60;n++)step()
  assert.ok(parked.p.z<30 && parked.p.z>28.8)
  const saved=parked.p.z
  step()
  assert.equal(parked.p.z,saved)
  assert.equal(drive(c,speed,traffic.blocked).hit,null)
})

test('a struck car pivots without crossing props and clears its momentum on load',t=>{
  t.after(resetObstacles)
  record(0,26.5,.18)
  const other=car(0,30)
  const traffic=createTraffic({cars:[other],crowd:[],pose(){}})
  const hit={other,nx:0,nz:1,closing:26,x:.5,z:32.1}
  traffic.deflect(hit)
  const step=()=>traffic.update({dt,time:0,p:{x:-6,z:40}})
  for(let n=0;n<60;n++)step()
  assert.ok(other.a<0 && other.p.z>28.8 && other.p.z<29.1)
  assert.ok(!wall(other.p.x,other.p.z,2.2,other.a))
  const before={...other.p}
  traffic.deflect({...hit,nz:-1,z:26})
  traffic.rebuild()
  step()
  assert.deepEqual(other.p,before)
})

test('a secondary slide stops before a parked car, a pedestrian or the player',()=>{
  for(const obstacle of ['parked','walker','player']){
    const other=car(0,30),cars=[other],crowd=[]
    const p=obstacle==='player'?{x:0,z:27}:{x:-7,z:40}
    if(obstacle==='parked')cars.push(car(0,25))
    if(obstacle==='walker')crowd.push({p:{x:0,z:27},dir:1,seated:true,obj:{userData:{}}})
    const traffic=createTraffic({cars,crowd,pose(){}})
    traffic.deflect({other,nx:0,nz:1,closing:26,x:0,z:32.1})
    for(let n=0;n<60;n++)traffic.update({dt,time:0,p})
    assert.ok(other.p.z<30 && other.p.z>29.4,obstacle)
  }
})

test('bounded contact history keeps the strongest local marks and validates older saves',()=>{
  const c=car(0,0,Math.PI/2)
  const state={cars:[c],ride:c,yaw:0,pitch:.19,time:3}
  const original=snapshot(state)
  assert.ok(!('damage' in original.cars[0]) && validSave(original,1))
  for(const x of [-2,0,2])for(const z of [-1,1])
    c.damage=addDamage(c.damage,panelContact(c,{x,z,force:.43}))
  assert.equal(c.damage.length,6)
  const strong=panelContact(c,{x:2.2,z:.95,force:.98})
  assert.ok(strong.x>0 && strong.z< -2)
  c.damage=addDamage(c.damage,strong)
  assert.equal(c.damage.length,6)
  assert.equal(addDamage(c.damage,{...strong,force:.22}),c.damage)
  c.damage=addDamage(c.damage,{x:0,z:2,force:.9})
  assert.equal(c.damage.length,6)
  assert.ok(c.damage.includes(strong))
  const saved=snapshot(state)
  c.damage.length=0
  assert.equal(saved.cars[0].damage.length,6)
  assert.ok(validSave(saved,1))
  for(const bad of [null,{},[null],Array(7).fill(strong),[{...strong,x:Infinity}],
    [{...strong,z:-4}],[{...strong,force:1.2}],[{...strong,force:'1'}]]){
    saved.cars[0].damage=bad
    assert.equal(validSave(saved,1),false)
  }
})
