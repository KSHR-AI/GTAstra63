import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { person } from '../src/person.js'
import { createOnFoot } from '../src/on-foot.js'

function jump(input,grade=0,hz=60,start=1){
  const actor=person()
  const ground=(x,z)=>.09*x-grade*z
  actor.userData.ground=ground
  const motion=createOnFoot(actor,ground,()=>false)
  const controls={f:0,r:0,yaw:0,...input}
  const hips=actor.getObjectByName('hips'),chest=actor.getObjectByName('chest')
  const pair=name=>[-1,1].map(s=>actor.getObjectByName(name+s))
  const feet=pair('foot'),knees=pair('shin'),arms=pair('fore')
  const frames=[],point=new Vector3()
  const relative=(node,y=0)=>node.localToWorld(new Vector3(0,y,0)).sub(actor.position)
  function clearance(foot){
    const vertices=foot.children.find(m=>m.isMesh).geometry.attributes.position
    let lowest=Infinity
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).applyMatrix4(foot.matrixWorld)
      lowest=Math.min(lowest,point.y-ground(point.x,point.z))
    }
    return lowest
  }
  const approach=Math.round(start*hz)
  for(let i=-approach;i<2*hz;i++){
    if(!i)motion.jump()
    const speed=motion.step(1/hz,controls)
    actor.userData.animate((i+approach)/hz,speed,motion.airborne,false,grade)
    if(i< -1)continue
    const flight=actor.userData.flight
    actor.updateMatrixWorld()
    frames.push({...flight,hip:hips.position.y,twist:chest.rotation.y,
      soles:feet.map(f=>f.localToWorld(new Vector3(0,-.086,-.05))),
      clearance:feet.map(clearance),knees:knees.map(k=>relative(k)),hands:arms.map(a=>relative(a,-.337))})
    if(i>0&&!flight)break
  }
  return frames
}
const at=(frames,phase,t=0)=>frames.find(f=>f.phase===phase && f.progress>=t)

test('standing takeoff loads both knees and the landing absorbs the fall over planted shoes',()=>{
  const frames=jump({})
  const load=at(frames,'lift',.6),top=at(frames,'air',.46),bend=at(frames,'land',.22)
  assert.ok(load.hip<frames[0].hip-.11 && bend.hip<load.hip-.02)
  assert.ok(Math.abs(frames.at(-1).hip-frames[0].hip)<.01)
  for(const i of [0,1]){
    assert.ok(top.knees[i].y>load.knees[i].y+.18)
    assert.ok(top.hands[i].z<load.hands[i].z-.38)
    for(const frame of frames){
      if(frame.height)continue
      assert.ok(frame.soles[i].distanceTo(frames[0].soles[i])<.001)
    }
  }
})

test('sprint takeoff follows the stride, drives the opposite hand, then reaches for touchdown',()=>{
  const leads=new Set()
  for(const start of [.8,.9,1,1.1]){
    const frames=jump({f:1,sprint:true},0,60,start)
    const top=at(frames,'air',.46),reach=at(frames,'air',.83)
    const lead=top.knees[0].y>top.knees[1].y?0:1
    leads.add(lead)
    assert.ok(Math.abs(top.twist)>.35)
    assert.ok(top.knees[lead].y>top.knees[1-lead].y+.32)
    assert.ok(top.hands[1-lead].z<top.hands[lead].z-.8)
    assert.ok(reach.knees[lead].y<top.knees[lead].y-.15)
    assert.ok(at(frames,'land').clearance[lead]<.004)
  }
  assert.equal(leads.size,2)
})

test('the full sneaker clears slopes and holds contact across takeoff and recovery',()=>{
  for(const grade of [-.25,.25])for(const hz of [30,60,120]){
    for(const input of [{},{f:1,walk:true},{f:1},{f:1,sprint:true}]){
      const frames=jump(input,grade,hz)
      for(const stage of ['air','land'])assert.ok(Math.min(...at(frames,stage).clearance)<.004)
      frames.forEach(({soles,clearance},i)=>{
        for(const j of [0,1]){
          assert.ok(clearance[j]>=0)
          if(i && clearance[j]<.00345 && frames[i-1].clearance[j]<.00345)
            assert.ok(soles[j].distanceTo(frames[i-1].soles[j])<.001)
        }
      })
    }
  }
})

test('the hips recover smoothly when braking releases the trailing shoe',()=>{
  for(const [sprint,stop,grade] of [[true,12,0],[false,37,0],[false,54,-.3]]){
    const actor=person()
    const ground=(x,z)=>-grade*z
    actor.userData.ground=ground
    actor.position.y=.02
    actor.userData.animate(0,0,false,false,grade)
    const motion=createOnFoot(actor,ground,()=>false)
    const hips=actor.getObjectByName('hips')
    for(let i=1;i<=stop+60;i++){
      const yaw=grade?2.2*Math.min(i,stop)/60:0
      const speed=motion.step(1/60,{f:i<=stop?1:0,r:0,yaw,sprint})
      const before=hips.position.y
      actor.userData.animate(i/60,speed,false,false,grade*Math.cos(actor.rotation.y))
      if(i>stop+6)assert.ok(Math.abs(hips.position.y-before)<.035)
    }
    assert.ok(hips.position.y>.87)
  }
})
