import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {person} from '../src/person.js'
import {createOnFoot} from '../src/on-foot.js'
import {orientWalker} from '../src/street-view.js'
import {footfalls} from '../src/footfalls.js'
import {eyeCamera} from '../src/eye-camera.js'
import {followCamera} from '../src/follow-camera.js'
import {ground,wall} from '../src/world.js'

const dt=1/60,point=new Vector3()

// The sole centre alone can pass while the toe and leather upper are
// buried in the curb. Check the two actual sneaker meshes in world space.
function clearance(mesh){
  const vertices=mesh.geometry.attributes.position
  let gap=Infinity
  for(let i=0;i<vertices.count;i++){
    point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld)
    gap=Math.min(gap,point.y-ground(point.x,point.z))
  }
  return gap
}

function cross(axis,dir,walk,first,reduced){
  const player=person(),p=player.position
  const feet=[-1,1].map(s=>player.getObjectByName('foot'+s).children.find(o=>o.isMesh))
  const hips=player.getObjectByName('hips')
  const yaw=axis==='x'?dir*Math.PI/2:dir>0?Math.PI:0
  p.set(-21,0,79)
  p[axis]=8-2*dir
  p.y=ground(p.x,p.z)+.02
  player.rotation.y=-yaw
  player.userData.ground=ground
  player.userData.firstPerson=first
  const motor=createOnFoot(player,ground,p=>wall(p.x,p.z,.4))
  const soles=footfalls(player,ground)
  const camera=new PerspectiveCamera(60,16/9,.06,2000)
  const view=first?eyeCamera(camera,player):followCamera(camera)
  let previousHip,contacts=0,steps=0
  for(let i=1;dir*(p[axis]-8)<1.1 && i<150;i++){
    const {x,y,z}=p, time=i*dt, previousEye=camera.position.y
    const speed=motor.step(dt,{f:1,r:0,yaw,walk})
    if(first)orientWalker(player,yaw,p.x-x,p.z-z,dt)
    const slope=ground(p.x+Math.sin(yaw),p.z-Math.cos(yaw))-ground(p.x,p.z)
    player.userData.animate(time,speed,false,false,slope)
    player.userData.footfall=soles.sample(dt,speed,false,0,reduced)
    view.follow({dt,time,player,yaw,pitch:.19,speed,reduced})
    assert.equal(p.y,ground(p.x,p.z)+.02)
    if(dir*(p.y-y)>.12)steps++
    player.updateWorldMatrix(true,true)
    const hip=hips.getWorldPosition(point).y
    if(Math.abs(p[axis]-8)<1){
      const gap=Math.min(...feet.map(clearance))
      assert.ok(gap>-.003,`shoe cut into curb by ${-gap} m`)
      if(gap<.012)contacts++
      assert.ok(Math.abs(camera.position.y-previousEye)<(walk?.012:.032),'camera popped')
      assert.ok(Math.abs(hip-previousHip)<(walk?.055:.09),'hip popped')
    }
    previousHip=hip
  }
  assert.equal(steps,1)
  assert.ok(dir*(p[axis]-8)>=1.1)
  assert.ok(contacts>(walk?30:6),'shoes floated across curb')
}

for(const first of [false,true])for(const walk of [true,false]){
  test(`${first?'eye':'follow'} camera and shoes cross curbs together at a ${walk?'walk':'run'}`,()=>{
    for(const axis of ['x','z'])for(const dir of [-1,1])for(const reduced of [false,true])
      cross(axis,dir,walk,first,reduced)
  })
}

test('stopping, reversing, crossing a ramp and sitting leave no delayed curb motion',()=>{
  const player=person(),p=player.position
  const camera=new PerspectiveCamera(60,16/9,.06,2000)
  const view=eyeCamera(camera,player)
  player.userData.ground=ground
  let time=0
  function eye(x,z,speed=0){
    p.set(x,ground(x,z)+.02,z)
    player.userData.animate(time+=dt,speed)
    view.follow({dt,time,yaw:0,pitch:.19,speed,reduced:true})
    return camera.position.y-p.y
  }
  const stop=eye(7.98,79)
  assert.ok(stop>1.65)
  for(let i=0;i<60;i++)assert.equal(eye(7.98,79),stop)
  eye(8.06,79,4.8)
  assert.equal(eye(7.98,79,4.8),stop)
  player.userData.animate(time+=dt,0,false,false,0,1)
  assert.equal(player.userData.curbLift,0)
  view.reset()
  for(let i=0;i<40;i++)assert.ok(Math.abs(eye(7+i*.08,9.5,4.8)-1.6)<1e-9)
})
