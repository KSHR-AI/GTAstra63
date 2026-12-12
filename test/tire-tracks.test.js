import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {axle,track} from '../src/car-model.js'
import {night} from '../src/daylight.js'
import {tireTracks} from '../src/tire-tracks.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<.00002,`${a} differs from ${b}`)
function setup(ground=()=>0){
  const scene=new T.Scene()
  const ride={obj:new T.Object3D(),p:new T.Vector3(),a:0}
  const trails=tireTracks(scene,ground)
  assert.equal(scene.children.length,1)
  const [mesh]=scene.children
  const {attributes,drawRange,index}=mesh.geometry
  const point=i=>new T.Vector3().fromBufferAttribute(attributes.position,i)
  const center=i=>point(i).lerp(point(i+1),.5)
  return {...trails,ride,mesh,attributes,drawRange,index,point,center}
}

test('the locked rear pair sweeps the real tilted contacts, including twist and sideways motion',()=>{
  const ground=(x,z)=>.22*x-.09*z
  const {step,ride,point,center,attributes,drawRange}=setup(ground)
  const {obj,p}=ride
  obj.rotation.set(.04,-.45,.2,'YXZ')
  // Fit each spring to the test incline independently.
  const up=new T.Vector3(0,1,0).applyQuaternion(obj.quaternion)
  const heights=obj.userData.wheelHeights=[0,0]
  for(const x of [-track,track]){
    const q=new T.Vector3(x,0,axle).applyQuaternion(obj.quaternion)
    heights.push((ground(q.x,q.z)-q.y)/(up.y-ground(up.x,up.z)))
  }
  for(let i=0;i<3;i++){
    p.set(.31*i,ground(.31*i,.08*i),.08*i)
    step(ride,i/60,1)
  }
  assert.equal(drawRange.count,24)
  for(const i of [0,4]){
    const end=new T.Vector3(i?track:-track,heights[i?3:2],axle).applyQuaternion(obj.quaternion).add(p)
    end.y+=.017
    close(center(i+10).distanceTo(end),0)
    close(point(i+10).distanceTo(point(i+11)),.218)
    close(point(i+10).sub(point(i+11)).dot(new T.Vector3(.31,0,.08)),0)
    // Both endpoints and their tread coordinates join exactly.
    for(const j of [i,i+1]){
      assert.deepEqual(point(j+2),point(j+8))
      close(attributes.uv.getY(j+2),attributes.uv.getY(j+8))
      close(attributes.deposit.getY(j+2),attributes.deposit.getY(j+8))
    }
  }
  for(let i=0;i<16;i++){
    const {x,y,z}=point(i)
    close(y,ground(x,z)+.017)
  }
})

test('stationary rubber, lost grip contact, jumps, car switches and clock gaps never create a bridge',()=>{
  const {ride,step,mesh,drawRange,clear}=setup()
  assert.equal(mesh.visible,false)
  let frame=0
  const tick=(car=ride,slip=1)=>step(car,frame++/60,slip)
  tick()
  tick()
  assert.equal(mesh.visible,false)
  ride.p.z-=.3
  tick()
  assert.equal(drawRange.count,12)
  tick(ride,0)
  ride.p.z-=.4
  tick()
  ride.p.z-=8
  tick()
  ride.p.y=.6
  tick()
  ride.p.y=0
  tick()
  frame+=12
  ride.p.z-=.5
  tick()
  tick(null)
  tick()
  ride.p.z-=.4
  tick({...ride})
  assert.equal(drawRange.count,12)
  clear()
  assert.equal(mesh.visible,false)
  assert.equal(drawRange.count,0)
  tick()
  assert.equal(drawRange.count,0)
})

test('the paired ring wraps in one draw with fixed storage, and replay rewind starts clean',()=>{
  const {ride,step,attributes,mesh,index,drawRange,center}=setup()
  assert.equal(mesh.material.forceSinglePass,true)
  assert.equal(mesh.material.depthWrite,false)
  assert.equal(mesh.material.uniforms.night,night)
  const storage=attributes.position.data.array
  const capacity=attributes.position.count/8
  assert.ok(capacity<=1024)
  for(let i=0;i<=capacity+12;i++){
    ride.p.z=-.2*i
    step(ride,i/60,1)
  }
  assert.equal(attributes.position.data.array,storage)
  assert.ok(attributes.position.data.updateRanges.length<=2)
  assert.ok(drawRange.start+drawRange.count>index.count/2)
  assert.ok(drawRange.start+drawRange.count<=index.count)
  assert.ok(drawRange.count<=capacity*12)
  for(let i=drawRange.start+12;i<drawRange.start+drawRange.count;i+=12){
    const previous=center(index.getX(i-12)+2)
    close(center(index.getX(i)).distanceTo(previous),0)
  }
  const end=index.getX(drawRange.start+drawRange.count-12)
  close(center(end+2).z,ride.p.z+axle)
  step(ride,0,1)
  assert.equal(mesh.visible,false)
  assert.equal(drawRange.count,0)
})

test('a high-speed crossing leaves a break at a curb instead of a sloping strip in the air',()=>{
  const {step,ride,drawRange}=setup((x,z)=>z<axle-.75?.15:0)
  for(let i=0;i<4;i++){
    ride.p.z=-i*.5
    ride.p.y=i>1?.15:0
    step(ride,i/60,1)
  }
  assert.equal(drawRange.count,24)
})

test('rain attenuates fresh tracks and washes existing marks away even after exiting',()=>{
  const sample=(wet,grip)=>{
    const {step,ride,mesh,attributes}=setup()
    step(ride,0,grip,wet)
    ride.p.z-=.25
    step(ride,1/60,grip,wet)
    const pressure=attributes.deposit.getY(2)
    step(null,2,0,wet)
    return {pressure,step,mesh}
  }
  const dry=sample(0,1),damp=sample(1,1),light=sample(0,.4)
  assert.ok(dry.pressure>damp.pressure && damp.pressure>0)
  assert.ok(light.pressure>0 && light.pressure<dry.pressure)
  assert.ok(dry.mesh.visible && !damp.mesh.visible)
  damp.step(null,3,0,0)
  assert.equal(damp.mesh.visible,false)
  dry.step(null,4,0,1)
  assert.equal(dry.mesh.visible,false)
})
