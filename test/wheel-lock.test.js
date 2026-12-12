import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4} from 'three'
import {car} from '../src/car.js'
import {axle,radius,track} from '../src/car-model.js'

const dt=1/60
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`)

function vehicle(variant=0){
  const obj=car(0xffffff,variant)
  const wheels=obj.getObjectByProperty('isInstancedMesh',true)
  function pose(){
    return Array.from({length:4},(_,i)=>{
      const m=new Matrix4(),side=i%2?1:-1
      wheels.getMatrixAt(i,m)
      const e=m.elements
      // The Y row measures spin without including the steering angle.
      return {angle:side*Math.atan2(e[9],e[5]),turn:Math.atan2(side*e[2],side*e[0]),height:e[13]}
    })
  }
  function step(speed,steer,slide){
    const before=pose()
    obj.userData.drive(dt,speed,steer,0,slide)
    return pose().map(({angle},i)=>{
      const d=angle-before[i].angle
      return radius*Math.atan2(Math.sin(d),Math.cos(d))/dt
    })
  }
  return {pose,step,sink:wheels.material.userData.tireSink.value,...obj.userData}
}

test('handbrake holds each rear phase through contact updates and releases without catching up',()=>{
  for(const variant of [0,1,2,3]){
    const {step,contact,pose}=vehicle(variant)
    step(15,.4,{yawRate:.8})
    const before=pose()
    assert.notEqual(before[2].angle,before[3].angle)
    const h=[.031,-.018,-.023,.012]
    for(let k=0;k<40;k++){
      contact(...h)
      const speeds=step(15,.4,{lock:1,slip:.35,yawRate:.8})
      assert.ok(speeds[0]>12 && speeds[1]>12)
      for(let i=2;i<4;i++)close(pose()[i].angle,before[i].angle)
    }
    pose().forEach(({height},i)=>close(height,radius+h[i]))
    step(15,0,{lock:.6}).forEach((v,i)=>close(v,i<2?15:6))
    step(15,0).forEach(v=>close(v,15))
    step(-8,0,{lock:1}).forEach((v,i)=>close(v,i<2?-8:0))
  }
})

test('yaw splits the hub speeds and each front wheel follows its own steered path',()=>{
  for(const sign of [-1,1]){
    const {step,pose}=vehicle()
    const yawRate=1.2*sign,slip=.27*sign,speed=17
    for(let i=0;i<30;i++)step(speed,-sign,{slip,yawRate})
    const speeds=step(speed,-sign,{slip,yawRate})
    close(speeds[2]-speeds[3],2*track*yawRate)
    for(let i=0;i<2;i++){
      const {turn}=pose()[i]
      const expected=speed*Math.cos(slip+turn)+yawRate*(axle*Math.sin(turn)+(i?-track:track)*Math.cos(turn))
      close(speeds[i],expected)
    }
  }
})

test('countersteer keeps the outside tires loaded during a slide and normal driving settles',()=>{
  for(const sign of [-1,1]){
    const {step,cabin,pose,sink}=vehicle()
    for(let i=0;i<90;i++)step(13,-sign,{slip:.5*sign,yawRate:.8*sign,lock:1})
    assert.ok(pose()[0].turn*sign<0)
    assert.ok(cabin.rotation.z*sign>.01 && cabin.rotation.z*sign<.018)
    assert.ok((sink[0]-sink[1])*sign>0 && (sink[2]-sink[3])*sign>0)
    for(let i=0;i<120;i++)step(0,0)
    assert.ok(Math.abs(cabin.rotation.z)<.0001)
  }
})

test('zero slide preserves the ordinary replay and export poses exactly',()=>{
  const normal=vehicle(),idle=vehicle()
  for(let i=0;i<90;i++){
    const speed=i*.2,steer=Math.sin(i*.1)
    normal.drive(dt,speed,steer,3)
    idle.drive(dt,speed,steer,3,{lock:0,slip:0,yawRate:0})
    assert.deepEqual(normal.pose(),idle.pose())
    assert.deepEqual(normal.cabin.rotation.toArray(),idle.cabin.rotation.toArray())
  }
})
