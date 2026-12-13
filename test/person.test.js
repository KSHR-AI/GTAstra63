import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, Scene, Vector3 } from 'three'
import { person } from '../src/person.js'
import { car } from '../src/car.js'
import { pose, passage, beginTransfer, stepTransfer, sitInCar } from '../src/driving.js'
import { ground } from '../src/world.js'
import { clearance } from '../src/traffic.js'

const wrist=(actor,side)=>actor.getObjectByName('fore'+side).localToWorld(new Vector3(0,-.337,0))

test('hero surfaces share a material and stay within one draw per visible joint',()=>{
  const actor=person()
  const materials=new Set(),finishes=new Set()
  let draws=0
  actor.traverseVisible(node=>{
    if(!node.isMesh)return
    draws++
    materials.add(node.material)
    const {surface,position,normal}=node.geometry.attributes
    assert.equal(surface.count,position.count)
    assert.ok(surface.normalized && surface.itemSize===4)
    assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite))
    for(let i=0;i<surface.count;i++)finishes.add(surface.getX(i))
  })
  assert.equal(draws,13)
  assert.equal(materials.size,1)
  assert.ok(finishes.size>=7)
})

test('driver fits the coupe with hands on the wheel and feet above the floor',()=>{
  const actor=person()
  actor.position.set(-.4,-.04,.18)
  actor.userData.animate(1,0,false,false,0,1)
  actor.updateMatrixWorld()
  const hip=actor.getObjectByName('hips').getWorldPosition(new Vector3())
  assert.ok(hip.distanceTo(new Vector3(-.4,.44,.18))<1e-6)
  const head=new Box3().setFromObject(actor.getObjectByName('head'),true)
  assert.ok(head.max.y<1.36)
  for(const side of [-1,1]){
    const sole=new Box3().setFromObject(actor.getObjectByName('foot'+side),true)
    assert.ok(sole.min.y>.219 && sole.min.y<.245)
    assert.ok(wrist(actor,side).distanceTo(new Vector3(-.4+.169*side,.765,-.305))<.015)
  }
})

test('both entry poses align the latch and lift the inside heel first',()=>{
  for(const side of [-1,1]){
    const actor=person()
    actor.position.set(side*1.384,.02,.79)
    actor.rotation.y=side*Math.PI/2
    actor.userData.animate(1,0,false,false,0,0,1,side)
    assert.ok(wrist(actor,side).distanceTo(new Vector3(side*.949,.77,.58))<.01)
    actor.userData.animate(1.1,0,false,false,0,.2,.8,side)
    actor.updateMatrixWorld()
    const sole=s=>new Box3().setFromObject(actor.getObjectByName('foot'+s),true).min.y
    assert.ok(sole(-side)>sole(side)+.1)
    actor.userData.animate(1.2,0,false,false,0,.5,.5,side)
    actor.updateMatrixWorld()
    assert.ok(sole(-side)>.32 && sole(side)>.32)
  }
})

test('walking, running and sprinting plant each heel on flat and sloping streets',()=>{
  for(const speed of [1.8,4.8,9]) for(const grade of [-.3,0,.3]){
    const actor=person()
    const feet=[-1,1].map(side=>({joint:actor.getObjectByName('foot'+side),count:0}))
    const dt=1/120
    for(let i=0;i<240;i++){
      const time=dt*i
      actor.position.set(0,grade*time*speed,-time*speed)
      actor.userData.animate(time,speed,false,false,grade)
      if(time<.6) continue
      for(const foot of feet){
        const heel=foot.joint.localToWorld(new Vector3(0,-.086,.08))
        const clearance=heel.y+grade*heel.z
        assert.ok(clearance>-.006)
        if(clearance<1e-7 && foot.prev){
          assert.ok(heel.distanceTo(foot.prev)<.0005)
          foot.count++
        }
        foot.prev=clearance<1e-7?heel:null
      }
    }
    for(const foot of feet) assert.ok(foot.count>15)
  }
})

test('pedestrian copies retain shared geometry and skip the player texture',()=>{
  const first=person(1), second=person(1)
  let triangles=0
  first.traverse(node=>{
    if(!node.isMesh) return
    const sibling=second.getObjectByName(node.parent.name).children.find(child=>child.isMesh)
    assert.equal(node.geometry,sibling.geometry)
    assert.equal(node.material.map,null)
    triangles+=node.geometry.index.count/3
  })
  assert.ok(triangles<=2096)
})

test('foot contacts follow the terrain across the width and length of each sole',()=>{
  const actor=person()
  const ground=(x,z)=>.22*x-.21*z
  actor.userData.ground=ground
  actor.position.y=.02
  for(const yaw of [0,.9,-1.4,Math.PI]){
    actor.rotation.y=yaw
    const grade=ground(-Math.sin(yaw),-Math.cos(yaw))
    for(let i=0;i<60;i++)actor.userData.animate(i/60,0,false,false,grade)
    for(const side of [-1,1])for(const x of [-.04,.04])for(const z of [-.14,.06]){
      const p=actor.getObjectByName('foot'+side).localToWorld(new Vector3(x,-.086,z))
      const clearance=p.y-ground(p.x,p.z)
      assert.ok(clearance>=0 && clearance<.006)
    }
  }
})

test('feet settle in two steps when a collision stops a sprint despite held input',()=>{
  const actor=person()
  const at=side=>actor.getObjectByName('foot'+side).getWorldPosition(new Vector3())
  for(let i=0;i<62;i++){
    actor.position.z-=9/60
    actor.userData.animate(i/60,9)
  }
  const before=[at(-1),at(1)]
  actor.userData.animate(62/60,9)
  for(const side of [-1,1])assert.ok(at(side).distanceTo(before[side<0?0:1])<.03)
  for(let i=63;i<98;i++)actor.userData.animate(i/60,9)
  assert.ok(Math.abs(at(-1).z-at(1).z)>.15)
  const planted=[at(-1),at(1)]
  for(let i=98;i<160;i++)actor.userData.animate(i/60,9)
  for(const side of [-1,1])assert.ok(at(side).distanceTo(planted[side<0?0:1])<.001)
})

test('a pivot turns the shoulders before the hips without overriding gameplay heading',()=>{
  const actor=person()
  actor.userData.animate(.1)
  actor.rotation.y=Math.PI/2
  actor.userData.animate(.116)
  const hips=actor.getObjectByName('hips')
  const chest=actor.getObjectByName('chest')
  assert.equal(actor.rotation.y,Math.PI/2)
  assert.ok(hips.rotation.y<-.6)
  assert.ok(chest.rotation.y>.2)
  for(let i=8;i<45;i++)actor.userData.animate(i/60)
  assert.ok(Math.abs(hips.rotation.y)<.15)
})

test('first step pushes off from the resting stance without snapping ahead',()=>{
  for(const speed of [1.8,4.8,9]){
    const actor=person()
    const shoes=()=>[-1,1].map(side=>actor.getObjectByName('foot'+side).getWorldPosition(new Vector3()))
    actor.userData.animate(.1)
    const start=shoes()
    actor.position.z-=speed/60
    actor.userData.animate(.1+1/60,speed)
    shoes().forEach((point,index)=>assert.ok(start[index].distanceTo(point)<.03))
  }
})

function driveway(side,heading){
  const obj=car(),actor=person(),scene=new Scene()
  const vehicle={obj,p:obj.position.set(1.1,0,32),a:heading}
  scene.add(obj,actor)
  pose(vehicle)
  actor.userData.ground=ground
  actor.position.set(1.1+side*2.3*Math.cos(heading),0,32+side*2.3*Math.sin(heading))
  actor.position.y=ground(actor.position.x,actor.position.z)+.02
  const route=passage(vehicle,actor.position,[vehicle],clearance)
  assert.equal(route.side,side)
  return {actor,vehicle,scene,route,cabin:obj.userData.cabin}
}

test('close entries turn smoothly into either handle, even when already at the door',()=>{
  for(const side of [-1,1])for(const offset of [0,.1,.4])for(const turn of [Math.PI/2,Math.PI]){
    const {actor,vehicle,route}=driveway(side,Math.PI/2)
    const yaw=-vehicle.a+side*Math.PI/2
    actor.rotation.set(0,yaw,0)
    const facing=actor.quaternion.clone()
    actor.rotation.y+=turn
    actor.position.copy(route.atDoor)
    actor.position.z+=side*offset
    actor.position.y=ground(actor.position.x,actor.position.z)+.02
    const action=beginTransfer(vehicle,actor,route,true)
    assert.ok(action.walk>0 && action.walk<.4)
    while(action.elapsed<action.walk){
      const previous=actor.quaternion.clone(),start=actor.position.clone()
      stepTransfer(action,actor,Math.min(1/60,action.walk-action.elapsed),action.elapsed)
      assert.ok(previous.angleTo(actor.quaternion)<13*Math.PI/180)
      assert.ok(start.distanceTo(actor.position)<.05)
    }
    assert.ok(actor.quaternion.angleTo(facing)<1e-6)
    assert.ok(actor.position.distanceTo(route.atDoor)<1e-6)
  }
})

test('door pulls and sill clearance hold on both sides uphill, downhill and across the hill',()=>{
  const matrix=new Matrix4(),point=new Vector3()
  for(const side of [-1,1])for(const heading of [0,Math.PI/2,Math.PI]){
    const {actor,vehicle,scene,route,cabin}=driveway(side,heading)
    const door=cabin.getObjectByName(side<0?'Left door':'Right door')
    const shoes=[-1,1].map(s=>actor.getObjectByName('foot'+s).children.find(n=>n.isMesh))
    for(const enter of [true,false]){
      if(!enter)scene.attach(actor)
      const action=beginTransfer(vehicle,actor,route,enter)
      assert.equal(action.duration,action.walk+1.35)
      let pulls=0, closes=0, crossings=0
      for(let frame=1;frame<=Math.ceil(60*action.duration);frame++){
        const done=stepTransfer(action,actor,1/60,frame/60)
        const t=((enter?action.elapsed:action.duration-action.elapsed)-action.walk)/1.35
        if(t<0)assert.equal(Math.abs(door.rotation.y),0)
        if(t>.12 && t<.239){
          const position=door.localToWorld(point.set(side*.122,.766,1.38))
          assert.ok(wrist(actor,side).distanceTo(position)<.01)
          pulls++
        }
        if(t>.72 && Math.abs(door.rotation.y)>.38 && Math.abs(door.rotation.y)<.64){
          const position=door.localToWorld(point.set(-side*.186,.746,.51))
          assert.ok(wrist(actor,side).distanceTo(position)<.017)
          closes++
        }
        if(t>.33 && t<.8){
          scene.updateMatrixWorld()
          for(const shoe of shoes){
            matrix.copy(cabin.matrixWorld).invert().multiply(shoe.matrixWorld)
            const vertices=shoe.geometry.attributes.position
            for(let i=0;i<vertices.count;i++){
              point.fromBufferAttribute(vertices,i).applyMatrix4(matrix)
              if(side*point.x<.7 || side*point.x>.95)continue
              assert.ok(point.y>.268)
              crossings++
            }
          }
        }
        if(done)break
      }
      assert.ok(pulls>5 && closes>0 && crossings>0)
    }
  }
})

test('steering moves the grip along the rim and resetting clears the driver pose',()=>{
  const {actor,vehicle,scene,cabin}=driveway(-1,0)
  const wheel=cabin.getObjectByName('Steering wheel')
  sitInCar(actor,vehicle,10)
  for(const steer of [-1,0,1]){
    vehicle.obj.userData.drive(.25,8,steer)
    actor.userData.animate(11+steer,0,false,false,0,1)
    for(const side of [-1,1]){
      const p=wheel.worldToLocal(wrist(actor,side))
      assert.ok(Math.abs(Math.hypot(p.x,p.y)-.167)<.005 && Math.abs(p.z-.035)<.005)
    }
  }
  scene.add(actor)
  actor.position.set(0,ground(0,74)+.02,74)
  actor.rotation.set(0,0,0)
  actor.userData.animate(0,0)
  const fresh=person()
  fresh.userData.ground=ground
  fresh.position.copy(actor.position)
  fresh.userData.animate(0,0)
  for(const side of [-1,1]){
    assert.ok(wrist(actor,side).distanceTo(wrist(fresh,side))<.001)
    const name='foot'+side
    assert.ok(actor.getObjectByName(name).quaternion.angleTo(fresh.getObjectByName(name).quaternion)<.001)
  }
})
