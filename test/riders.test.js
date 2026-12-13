import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Scene,Vector3} from 'three'
import {makeActor} from '../src/rider.js'
import {person} from '../src/person.js'
import {car} from '../src/car.js'
import {pose} from '../src/driving.js'
import {night} from '../src/daylight.js'
import {nightFares} from '../src/night-fares.js'

const locals=[
  {name:'Moth',id:3,cap:0xffaf24,z:71.7,goal:-41},
  {name:'Crumb',id:2,cap:0x8cdbce,z:153,goal:94}
]
const joint=(body,name)=>body.getObjectByName(name)
const mesh=(body,name)=>joint(body,name).children.find(m=>m.isMesh)

test('rider portraits retain expression targets across LOD changes and leave the shared cast alone',()=>{
  const player=mesh(person(),'head').geometry
  const original=player.attributes.position.array.slice()
  const portraits=locals.map(local=>{
    const pedestrian=person(local.id)
    pedestrian.userData.setRange(0)
    const shared=mesh(pedestrian,'chest').geometry
    const chest=shared.index.array.slice()
    const {body,range}=makeActor(local,new Scene())
    range(0)
    const head=mesh(body,'head'),face=head.geometry
    const coat=mesh(body,'chest').geometry
    const hat=joint(body,'Watch cap'),close=hat.geometry
    assert.notEqual(coat,shared)
    assert.notEqual(face,mesh(pedestrian,'head').geometry)
    assert.deepEqual(head.morphTargetDictionary,{Blink:0,Gaze:1,Smile:2})
    for(const g of [coat,face,close]){
      assert.equal(g.index.count%3,0)
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
      for(const attr of [...Object.values(g.attributes),...Object.values(g.morphAttributes).flat()]){
        assert.equal(attr.count,g.attributes.position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
    }
    for(const distance of [12,35,16]){
      range(distance**2)
      assert.notEqual(head.geometry,face)
      assert.ok(hat.geometry.index.count<close.index.count/4)
      range(1)
      assert.equal(head.geometry,face)
      assert.equal(mesh(body,'chest').geometry,coat)
      assert.equal(hat.geometry,close)
    }
    assert.deepEqual(shared.index.array,chest)
    return face.attributes.position.array
  })
  assert.notDeepEqual(...portraits)
  assert.deepEqual(player.attributes.position.array,original)
})

for(const local of locals)test(local.name+' clears the coupe roof in both directions and settles in the passenger seat',()=>{
  const scene=new Scene(),obj=car(0xffbc00,0,0)
  const ride={obj,p:obj.position.set(3.4,0,local.z),a:0,variant:0}
  scene.add(obj)
  pose(ride)
  const {cabin}=obj.userData
  const fares=nightFares(scene,[ride],null,null,()=>{})
  let tick=0
  function step(){
    fares.step(1/60,++tick/60,ride.p,ride,false,0,{},null,false)
    return fares.status().state
  }
  night.value=1
  step()
  assert.equal(fares.status().rider,local.name)
  const body=scene.children.find(o=>o.userData.animate)
  const wool=joint(body,'Watch cap')
  const head=joint(body,'head')
  const arm=joint(body,'arm1')
  const wave=arm.quaternion.clone()
  const localPoint=(name,y=0)=>cabin.worldToLocal(joint(body,name).localToWorld(new Vector3(0,y,0)))
  const m=new Matrix4(),v=new Vector3()
  function clearance(){
    wool.updateWorldMatrix(true,false)
    m.copy(cabin.matrixWorld).invert().multiply(wool.matrixWorld)
    const p=wool.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(m)
      // Conservative plane under the sloping roof, lower at the jamb.
      if(v.z<-.18||v.z>.63||v.x>.71)continue
      assert.ok(v.y<(v.x>.625?1.27:1.30))
    }
  }
  fares.press()
  assert.equal(step(),'boarding')
  assert.ok(arm.quaternion.angleTo(wave)<.1)
  while(step()==='boarding'&&tick<400)clearance()
  assert.equal(fares.status().state,'riding')
  assert.equal(body.parent,cabin)
  const seated=tick
  for(let i=0;i<300;i++){
    step()
    if(i%10===0)clearance()
    if(i===30){
      assert.ok(head.rotation.y>.8)
      assert.ok(mesh(body,'head').morphTargetInfluences[2]>.7)
      for(const s of [-1,1]){
        const hand=localPoint('fore'+s,-.34),knee=localPoint('shin'+s),heel=localPoint('foot'+s)
        assert.ok(hand.y>knee.y+.04&&hand.y<.76)
        assert.ok(heel.y>.12&&heel.y<.22)
        assert.ok((heel.x-.4)*s>.09)
      }
      assert.equal(!!joint(body,'Field recorder'),local.id===3)
    }
  }
  assert.ok(head.rotation.y<.7)
  ride.p.z=local.goal
  pose(ride)
  assert.equal(step(),'leaving')
  while(step()==='leaving'&&tick<seated+420)clearance()
  assert.equal(fares.status().state,'walking')
  const release=body.quaternion.clone()
  step()
  assert.ok(body.quaternion.angleTo(release)<.1)
  for(let i=0;i<30;i++)step()
  assert.ok(body.quaternion.angleTo(release)>1)
})

test('reduced motion keeps the seated head still between lines, preserving blinks',()=>{
  const actor=makeActor(locals[0],new Scene())
  actor.range(0)
  const face=mesh(actor.body,'head'),q=actor.head.quaternion.clone()
  let blink=0
  for(let i=0;i<360;i++){
    actor.body.userData.animate(i/60,0,false,false,0,1)
    actor.lap(i/60,1,0,true)
    if(!i)q.copy(actor.head.quaternion)
    assert.ok(q.angleTo(actor.head.quaternion)<1e-6)
    blink=Math.max(blink,face.morphTargetInfluences[0])
  }
  assert.ok(blink>.97)
})
