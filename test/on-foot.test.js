import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Group} from 'three'
import {person} from '../src/person.js'
import {createOnFoot,pace} from '../src/on-foot.js'
import {footfalls} from '../src/footfalls.js'
import {ground} from '../src/world.js'
import {createWharfDrive} from '../src/wharf-drive.js'

const dt=1/60,forward={f:1,r:0,yaw:0}
const flat=()=>0
function onStreet(surface=flat,blocked=()=>false){
  const player=person()
  player.position.set(-1.6,surface(-1.6,74)+.02,74)
  player.userData.ground=surface
  const motion=createOnFoot(player,surface,blocked)
  const feet=footfalls(player,surface)
  let t=0
  function move(keys=forward){
    t+=dt
    const v=motion.step(dt,keys)
    const {x,z}=player.position
    const grade=surface(x,z-1)-surface(x,z)
    player.userData.animate(t,v,motion.airborne,false,grade)
    return {v,contact:feet.sample(dt,v,motion.touchdown,.86,false)}
  }
  move({...forward,f:0})
  return {player,motion,feet,move}
}

test('walk, jog and sprint ramp smoothly, constrain diagonals and respond to analog input',()=>{
  const player=new Group()
  const motion=createOnFoot(player,flat,()=>false)
  for(const [input,speed] of [[{walk:true},pace.walk],[{},pace.run],[{sprint:true,walk:true},pace.sprint],[{f:.25,r:0},pace.run*.25]]){
    motion.reset()
    const keys={...forward,r:1,...input}
    const first=motion.step(dt,keys)
    assert.ok(first>.1 && first<speed*.3)
    let v
    for(let i=0;i<80;i++)v=motion.step(dt,keys)
    assert.ok(Math.abs(speed-v)<.00001)
    const heading=new Vector3(0,0,-1).applyQuaternion(player.quaternion)
    assert.ok(heading.dot(new Vector3(keys.r,0,-keys.f).normalize())>.99999)
    const braking=motion.step(dt,{...forward,f:0})
    assert.ok(braking>0 && braking<v)
  }
})

test('surface contacts follow alternating planted soles across a hill at all three speeds',()=>{
  for(const [input,count] of [[{walk:true},8],[{},14],[{sprint:true},22]]){
    const {player,move}=onStreet(ground)
    const point=new Vector3()
    const contacts=[]
    for(let tick=0;tick<240;tick++){
      const {contact}=move({...forward,...input})
      if(!contact)continue
      const {x,y,z,side,wet,impact}=contact
      const foot=player.getObjectByName('foot'+side)
      foot.localToWorld(point.set(0,-.086,-.054))
      assert.ok(Math.hypot(point.x-x,point.z-z)<1e-6)
      assert.ok(Math.abs(point.y-y)<.018)
      assert.equal(y,ground(x,z))
      assert.ok(impact>0 && impact<=4)
      assert.equal(wet,.86)
      assert.notEqual(contacts.at(-1),side)
      contacts.push(side)
    }
    assert.equal(contacts.length,count)
  }
})

test('walking into an obstacle drops actual speed and footfalls, and leaves sideways movement free',()=>{
  const {player,move}=onStreet(flat,p=>p.z<71)
  for(let i=0;i<90;i++)move()
  const z=player.position.z
  assert.ok(z>=71 && z<71.09)
  for(let i=0;i<60;i++){
    const {v,contact}=move()
    assert.equal(v,0)
    assert.equal(contact,undefined)
    assert.equal(player.position.z,z)
  }
  for(let i=0;i<30;i++)move({...forward,r:1})
  assert.ok(player.position.x>-.5)
  assert.equal(player.position.z,z)
})

test('takeoff preserves momentum, a new grade changes touchdown, and only one landing is emitted',()=>{
  const times=[]
  for(const slope of [.28,0,-.28]){
    const {player,motion,move}=onStreet((x,z)=>Math.max(0,67-z)*slope)
    const sprint={...forward,sprint:true}
    for(let i=0;i<29;i++)move(sprint)
    motion.jump()
    let takeoff=0,landing=0,previous=-Infinity
    for(let tick=1;tick<91;tick++){
      const {contact}=move(sprint)
      if(motion.takeoff){
        takeoff=tick
        assert.equal(takeoff,6)
        motion.jump()
      }
      if(motion.airborne){
        assert.equal(contact,undefined)
        const {progress,elapsed,vy}=player.userData.flight
        assert.ok(progress>=previous && progress<1)
        previous=progress
        assert.ok(Math.abs(vy-(5.68-17*elapsed))<1e-6)
        assert.ok(Math.abs(player.position.y-(.02+5.68*elapsed-8.5*elapsed**2))<1e-6)
      }
      if(contact?.landing){
        assert.equal(landing,0)
        assert.ok(contact.impact>4)
        assert.equal(motion.touchdown,true)
        times.push(tick)
        landing=tick
      }
    }
    assert.ok(landing>takeoff && takeoff>0)
    assert.equal(player.userData.flight,null)
  }
  assert.ok(times[0]<times[1] && times[1]<times[2])
})

test('the first walk to the coupe has the same foot contacts on launch and restart',()=>{
  const player=person()
  player.userData.ground=ground
  const spawn=new Vector3(-1.6,ground(-1.6,74)+.02,74)
  player.position.copy(spawn)
  const motion=createOnFoot(player,ground,()=>false)
  const feet=footfalls(player,ground)
  function approach(){
    const drive=createWharfDrive(),keys=new Set(),strikes=[]
    for(let tick=0;tick<30;tick++){
      drive(tick,keys,()=>assert.fail('unexpected boarding'))
      const speed=motion.step(dt,{f:+keys.has('KeyW'),r:+keys.has('KeyD'),yaw:0})
      const {x,z}=player.position,a=player.rotation.y
      player.userData.animate((tick+1)*dt,speed,false,false,ground(x-Math.sin(a),z-Math.cos(a))-ground(x,z))
      const contact=feet.sample(dt,speed,false,0,false)
      if(contact)strikes.push({tick,...contact})
    }
    return strikes
  }
  const first=approach()
  assert.ok(first.length)
  motion.reset()
  feet.reset()
  player.position.copy(spawn)
  player.rotation.set(0,0,0)
  player.userData.animate(0)
  assert.deepEqual(approach(),first)
})

test('a jump cannot step through a car or leave a delayed landing after reset',()=>{
  const {move,player,motion,feet}=onStreet(flat,p=>p.z<70)
  const sprint={...forward,sprint:true}
  for(let i=0;i<12;i++)move(sprint)
  motion.jump()
  for(let i=0;i<27;i++)move(sprint)
  assert.ok(motion.airborne)
  assert.ok(player.position.z>=70)
  motion.reset()
  feet.reset()
  assert.equal(motion.busy,false)
  assert.equal(player.userData.flight,null)
  for(let i=0;i<60;i++)assert.equal(move({...forward,f:0}).contact,undefined)
})
