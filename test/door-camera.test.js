import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Euler,PerspectiveCamera,Quaternion,Scene,Triangle,Vector3} from 'three'
import {doorCamera} from '../src/door-camera.js'
import {driverCamera} from '../src/driver-camera.js'
import {createCockpit} from '../src/cockpit.js'
import {eyeCamera} from '../src/eye-camera.js'
import {beginTransfer,passage,pose,stepTransfer} from '../src/driving.js'
import {occupiedEntry,stepOccupiedEntry} from '../src/driver-exit.js'
import {car} from '../src/car.js'
import {person} from '../src/person.js'
import {ground} from '../src/world.js'
import {clearance} from '../src/traffic.js'

const dt=1/60

function setup(variant,side,a=0,z=0){
  const scene=new Scene(),player=person(),camera=new PerspectiveCamera(68,16/9,.06,2000)
  const obj=car(undefined,variant),p=obj.position.set(-3.4,0,32)
  const ride={obj,p,a,variant}
  scene.add(obj,player)
  pose(ride)
  player.userData.ground=ground
  obj.localToWorld(player.position.set(side*2.46,0,z))
  player.position.y=ground(player.position.x,player.position.z)+.02
  const route=passage(ride,player.position,[ride],clearance)
  assert.equal(route.side,side)
  const view=doorCamera(camera,player)
  eyeCamera(camera,player).follow({dt,time:0,speed:0,pitch:.19,yaw:a})
  return {scene,player,camera,ride,route,view,cabin:obj.userData.cabin}
}

// Enclose every corner of the near plane in a sphere. Check that whole
// sphere against the live hinged panels, glass, cabin trim, seats and wheel.
function shell(cabin){
  const meshes=[],point=new Vector3(),nearest=new Vector3()
  cabin.traverse(mesh=>{
    if(!mesh.isMesh)return
    const {index,attributes}=mesh.geometry
    const vertex=i=>new Vector3().fromBufferAttribute(attributes.position,index.getX(i))
    const faces=[]
    for(let i=0;i<index.count;i+=3){
      const a=vertex(i),b=vertex(i+1),c=vertex(i+2)
      if(Math.max(a.y,b.y,c.y)+mesh.position.y>.78)faces.push(new Triangle(a,b,c))
    }
    meshes.push({mesh,faces})
  })
  return camera=>{
    const height=Math.tan(camera.fov*Math.PI/360)
    const radius=camera.near*Math.hypot(1,height,height*camera.aspect)
    let distance=Infinity
    for(const {mesh,faces} of meshes){
      mesh.worldToLocal(point.copy(camera.position))
      for(const triangle of faces){
        triangle.closestPointToPoint(point,nearest)
        distance=Math.min(distance,point.distanceToSquared(nearest))
      }
    }
    return Math.sqrt(distance)-radius
  }
}

test('both doors clear the moving bodywork and frame the latch on each car',()=>{
  for(const variant of [0,1,2,3])for(const side of [-1,1]){
    const {scene,player,camera,ride,route,view,cabin}=setup(variant,side,[0,Math.PI,-Math.PI/2,Math.PI/2][variant])
    const cockpit=createCockpit()
    cockpit.update(0,0,variant,0)
    cabin.add(cockpit.object)
    const gap=shell(cabin)
    const arm=player.getObjectByName('fore'+side)
    for(const enter of [true,false]){
      if(!enter)scene.attach(player)
      const action=beginTransfer(ride,player,route,enter)
      let pulls=0,min=Infinity,max=0,angle=0
      for(let i=0;i<200;i++){
        const last=camera.position.clone(),previous=camera.quaternion.clone()
        const done=stepTransfer(action,player,dt,i*dt)
        view.follow(action,dt)
        max=Math.max(max,last.distanceTo(camera.position))
        angle=Math.max(angle,previous.angleTo(camera.quaternion))
        min=Math.min(min,gap(camera))
        const t=action.contact.progress
        if(enter&&t>.115&&t<.239){
          camera.updateMatrixWorld()
          const hand=arm.localToWorld(new Vector3(0,-.337,0)).project(camera)
          assert.ok(Math.abs(hand.x)<.55&&Math.abs(hand.y)<.65&&hand.z<1)
          pulls++
        }
        if(done)break
      }
      assert.ok(min>.05,`body clearance ${min}`)
      assert.ok(max<.125,`step ${max}`)
      assert.ok(angle<.11,`rotation ${angle}`)
      if(enter)assert.ok(pulls>=8)
      const endpoint=enter?cabin.localToWorld(new Vector3(-.4,1.16,.15)):
        player.position.clone().add(new Vector3(.13*Math.sin(ride.a),1.6,-.13*Math.cos(ride.a)))
      const facing=enter?cabin.getWorldQuaternion(new Quaternion()).multiply(new Quaternion().setFromEuler(new Euler(-.16,0,0))):
        new Quaternion().setFromEuler(new Euler(-.155,-ride.a,0,'YXZ'))
      assert.ok(camera.position.distanceTo(endpoint)<1e-6)
      assert.ok(camera.quaternion.angleTo(facing)<1e-6)
      assert.equal(camera.fov,enter?73:68)
    }
  }
})

test('changing motion preferences during a transfer keeps the chosen camera until the next one',()=>{
  const {scene,player,camera,ride,route,cabin}=setup(0,-1)
  let exterior=0
  const driver=driverCamera(camera,player,{reset(){},follow(){exterior++}})
  const head=player.getObjectByName('head')
  const state={ride,dt,inside:true,yaw:ride.a,pitch:.19,speed:0,steering:0}
  const transfer=beginTransfer(ride,player,route,true)
  transfer.immersive=true
  let time=0
  while(!stepTransfer(transfer,player,dt,time+=dt)){
    const before=camera.position.clone()
    driver.follow({...state,transfer,time,reduced:time>.75})
    assert.equal(exterior,0)
    assert.ok(camera.position.distanceTo(before)<.125)
    const mounted=transfer.contact.progress>.26
    assert.equal(!!cabin.getObjectByName('Cockpit'),mounted)
    assert.equal(ride.obj.userData.windowGlass.visible,!mounted)
    assert.ok(head.visible)
  }
  driver.follow({...state,time,reduced:true})
  assert.equal(camera.fov,73)
  assert.equal(head.visible,false)
  scene.attach(player)
  const exit=beginTransfer(ride,player,route,false)
  exit.immersive=false
  driver.follow({...state,time,reduced:true,ride:null,transfer:exit})
  assert.equal(exterior,1)
  assert.ok(head.visible && ride.obj.userData.windowGlass.visible)
  assert.equal(cabin.getObjectByName('Cockpit'),undefined)
})

test('an occupied car keeps the same eye during the wait, approach and seat exchange',()=>{
  for(const z of [-2,2])for(const side of [-1,1])for(const shared of [false,true]){
    const {scene,player,camera,ride,route,view,cabin}=setup(2,side,0,z)
    const cars=[ride]
    if(shared){
      const obj=car()
      const blocker={obj,p:obj.position.copy(ride.p),a:ride.a}
      blocker.p.x-=side*2.6
      pose(blocker)
      cars.push(blocker)
    }
    const action=occupiedEntry(ride,player,route,cars,null,()=>{
      const obj=person(1)
      scene.add(obj)
      return {obj,p:obj.position}
    },0)
    assert.equal(!!action.staging,shared)
    const gap=shell(cabin)
    let angle=0,min=Infinity,max=0
    for(let i=0;i<300;i++){
      const last=camera.position.clone(),previous=camera.quaternion.clone()
      const done=stepOccupiedEntry(action,player,dt,i*dt,()=>{})
      view.follow(action,dt)
      max=Math.max(max,last.distanceTo(camera.position))
      angle=Math.max(angle,previous.angleTo(camera.quaternion))
      min=Math.min(min,gap(camera))
      if(done)break
    }
    assert.ok(min>.05,`body clearance ${min}`)
    assert.ok(max<.125,`step ${max}`)
    assert.ok(angle<.11,`rotation ${angle}`)
    assert.equal(player.parent,cabin)
  }
})

test('short approaches and extreme looks across the yaw seam start at the current eye',()=>{
  for(const side of [-1,1]){
    const {camera,player,route,ride,view}=setup(0,side,Math.PI-.01)
    camera.aspect=.7
    for(const pitch of [-1.24,1.38])for(const yaw of [-3.14,3.14,-.73,.73]){
      player.position.copy(route.atDoor)
      player.rotation.set(0,-ride.a+side*Math.PI/2,0)
      eyeCamera(camera,player).follow({dt,time:0,speed:6,pitch,yaw})
      const action=beginTransfer(ride,player,route,true)
      view.reset()
      for(let i=0;i<64;i++){
        const position=camera.position.clone(),rotation=camera.quaternion.clone(),lens=camera.fov
        stepTransfer(action,player,i?dt:0,i*dt)
        view.follow(action,dt)
        assert.ok(position.distanceTo(camera.position)<(i?.125:1e-6))
        const angle=rotation.angleTo(camera.quaternion)
        assert.ok(angle<(i?.18:1e-6),`rotation ${angle}`)
        assert.ok(Math.abs(camera.fov-lens)<(i?.16:1e-6))
      }
    }
  }
})

test('leaving from a side glance levels the view and restores narrow-screen framing',()=>{
  for(const side of [-1,1]){
    const {player,camera,ride,route,view,cabin}=setup(0,side,Math.PI)
    camera.aspect=.7
    camera.fov=73
    cabin.localToWorld(camera.position.set(-.4,1.16,.15))
    cabin.getWorldQuaternion(camera.quaternion).multiply(
      new Quaternion().setFromEuler(new Euler(.36,side*1.24,0,'YXZ')))
    const action=beginTransfer(ride,player,route,false)
    for(let i=0;i<150;i++){
      const prev=camera.quaternion.clone()
      const done=stepTransfer(action,player,i?dt:0,i*dt)
      view.follow(action,dt)
      assert.ok(prev.angleTo(camera.quaternion)<(i?.17:1e-6))
      if(done)break
    }
    assert.equal(camera.fov,68+9*.55)
    const p=camera.position.clone(),q=camera.quaternion.clone()
    eyeCamera(camera,player).follow({dt,time:0,speed:0,pitch:.155,yaw:ride.a})
    assert.ok(q.angleTo(camera.quaternion)<1e-6)
    assert.ok(p.distanceTo(camera.position)<1e-6)
  }
})
