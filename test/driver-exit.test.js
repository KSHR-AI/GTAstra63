import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {car} from '../src/car.js'
import {person} from '../src/person.js'
import {ground} from '../src/world.js'
import {passage,pose} from '../src/driving.js'
import {occupiedEntry,stepOccupiedEntry} from '../src/driver-exit.js'
import {createTraffic,clearance} from '../src/traffic.js'

const dt=1/60,hips=obj=>obj.getObjectByName('hips').getWorldPosition(new Vector3())

function exchange(variant,side,shared,a=0){
  const scene=new Scene(),player=person()
  const rightX=Math.round(Math.cos(a)),rightZ=Math.round(Math.sin(a))
  const x=rightX?3.4*rightX:32,z=rightZ?3.4*rightZ:32
  const vehicle=offset=>{
    const obj=car(0x007744,variant,29)
    const c={obj,p:obj.position.set(x+offset*rightX,0,z+offset*rightZ),a,variant,auto:offset?0:6}
    pose(c)
    scene.add(obj)
    return c
  }
  const target=vehicle(0),cars=[target],crowd=[]
  if(shared)cars.push(vehicle(-side*2.6))
  const px=x+rightX*side*2.46,pz=z+rightZ*side*2.46
  player.position.set(px,ground(px,pz)+.02,pz)
  player.userData.ground=ground
  scene.add(player)
  const traffic=createTraffic({cars,crowd,pose})
  const route=passage(target,player.position,cars,clearance)
  const action=occupiedEntry(target,player,route,cars,null,()=>{
    const obj=person(1+variant*2+(side>0?1:0))
    const driver={obj,p:obj.position,dir:rightZ||-rightX,alongX:!!rightZ,panic:0}
    scene.add(obj)
    crowd.push(driver)
    return driver
  },0)
  target.auto=target.velocity=0
  assert.equal(action.side,side)
  assert.equal(action.exit.side,shared?side:-side)
  const {driver}=action
  const {cabin,seat}=target.obj.userData
  assert.ok(cabin.worldToLocal(hips(driver.obj)).distanceTo(seat(-1))<.001)
  const sounds=[]
  const angles=[0,0]
  const doors=['Left door','Right door'].map(name=>cabin.getObjectByName(name))
  let done=false,cleared=false,n=0
  let previous=hips(driver.obj),minGap=Infinity
  while(!done&&n<300){
    const time=++n*dt
    done=stepOccupiedEntry(action,player,dt,time,e=>sounds.push(e))
    const before=hips(driver.obj)
    traffic.update({dt,time,ride:target,transfer:action,p:target.p})
    const after=hips(driver.obj)
    assert.ok(previous.distanceTo(after)<.135,'continuous step '+n+' '+previous.distanceTo(after))
    previous=after
    minGap=Math.min(minGap,after.distanceTo(hips(player)))
    if(driver.seated||driver.departedAt===time)assert.equal(after.distanceTo(before),0)
    if(driver.seated){
      assert.ok(!cleared)
      if(shared)assert.equal(action.entry.elapsed,0)
    }else cleared=true
    doors.forEach((mesh,i)=>angles[i]=Math.max(angles[i],Math.abs(mesh.rotation.y)))
  }
  assert.ok(done&&cleared)
  assert.ok(minGap>.62,'clear bodies '+minGap)
  assert.equal(player.parent,cabin)
  assert.equal(driver.obj.parent,scene)
  assert.equal(crowd.length,1)
  assert.deepEqual(sounds,shared?['close','enter']:['enter','close'])
  for(const [i,door] of doors.entries()){
    assert.equal(angles[i]>1,!shared||i===(side+1)/2)
    assert.equal(Math.abs(door.rotation.y),0)
  }
  const start=driver.p.clone()
  for(let i=0;i<60;i++)traffic.update({dt,time:++n*dt,ride:target,p:target.p})
  assert.ok(driver.p.distanceTo(start)>1)
  const lateral=(driver.p.x-x)*rightX+(driver.p.z-z)*rightZ
  assert.ok(action.exit.side*lateral>4,'driver heads away from the open door')
}
test('occupied cars exchange seats through separate doors while the driver steps away',()=>{
  for(const side of [-1,1])for(const variant of [0,1,2])exchange(variant,side,false)
})
test('the player waits outside the swing when another car blocks one door',()=>{
  for(const side of [-1,1])for(const variant of [0,1,2])exchange(variant,side,true)
})
test('on cross streets and in the opposite lane the driver keeps moving away from the car',()=>{
  for(const a of [-Math.PI/2,Math.PI/2,Math.PI])
    for(const side of [-1,1])for(const shared of [false,true])exchange(1,side,shared,a)
})
