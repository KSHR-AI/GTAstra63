import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { createCornerDrive, cornerSpawn } from '../src/corner-drive.js'
import { createOnFoot } from '../src/on-foot.js'
import { seedDistrict } from '../src/district.js'
import { createTraffic, clearance } from '../src/traffic.js'
import { createCableLine, blocksTram } from '../src/cable-line.js'
import { cableMarkers } from '../src/cable-stops.js'
import { props } from '../src/props.js'
import { resetObstacles } from '../src/obstacles.js'
import { pose, passage, beginTransfer, stepTransfer } from '../src/driving.js'
import { ground, height, wall, clamp } from '../src/world.js'
import { person } from '../src/person.js'
import { car } from '../src/car.js'

function obstacles(scene) {
  const original = globalThis.document
  const gradient = {addColorStop(){}}
  const context = {
    createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,fillRect(){},strokeRect(){},
    beginPath(){},arc(){},ellipse(){},moveTo(){},lineTo(){},quadraticCurveTo(){},fill(){},stroke(){},
    setTransform(){},fillText(){}
  }
  try {
    globalThis.document = {createElement:()=>({getContext:()=>context})}
    props(scene, height)
    cableMarkers(scene)
  } finally {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  }
}

// The browser owns the movement loop. Exercise its coupe equations against
// the same district, live traffic, collision queries and door transitions.
function trip(stress) {
  const dt = 1/60, scene = new Scene(), cars = [], crowd = []
  const player = person(), tram = createCableLine()
  const {x,z} = cornerSpawn
  player.position.set(x,ground(x,z)+.02,z)
  player.rotation.y = -cornerSpawn.yaw
  player.userData.ground = ground
  scene.add(player)
  seedDistrict({
    stress,
    addCar(x,z,a,variant,color,auto=0) {
      const obj = car(color,variant,cars.length)
      const c = {obj, p:obj.position.set(x,0,z), a, auto, variant}
      cars.push(c)
      scene.add(obj)
      pose(c)
    },
    pedestrian(x,z,dir,alongX=false,route=null) {
      const obj = person(crowd.length%6+1)
      crowd.push({obj,p:obj.position.set(x,0,z),dir,alongX,route,panic:0})
    }
  })
  const traffic = createTraffic({cars,crowd,pose,tram,seed:630})
  const keys = new Set(), play = createCornerDrive(), coupe = cars[0]
  let yaw = cornerSpawn.yaw, speed = 0, steering = 0, time = 0, ride = null, transfer = null
  let checks = 0, peakSpeed = 0
  const presses = []
  const distance = c => Math.hypot(c.p.x-player.position.x,c.p.z-player.position.z)
  const samples = []
  let tick = 0
  function checkWalker(p) {
    assert.ok(!wall(p.x,p.z,.4) && !blocksTram(tram,p) && cars.every(c=>clearance(p,c)>=1.28),
      'walker blocked at tick '+tick)
    return false
  }
  const walker = createOnFoot(player,ground,checkWalker)
  for (; tick<5400; tick++) {
    play(tick,keys,()=>{
      presses.push(tick)
      assert.ok(!transfer)
      if (!ride) {
        assert.ok(distance(coupe)<5.2 && cars.every(c=>distance(c)>=distance(coupe)))
        yaw = coupe.a
      } else {
        assert.ok(Math.abs(speed)<.05)
        scene.attach(player)
      }
      const route = passage(coupe,ride ? coupe.p : player.position,cars,clearance,tram)
      assert.ok(route)
      transfer = beginTransfer(coupe,player,route,!ride)
      ride = ride ? null : coupe
      walker.reset()
      speed = steering = 0
    })
    time += dt
    const p = ride?.p ?? player.position
    const f = keys.has('KeyW')-keys.has('KeyS'), r = keys.has('KeyD')-keys.has('KeyA')
    yaw += dt*2.2*(keys.has('KeyX')-keys.has('KeyZ'))
    if (transfer) {
      if (stepTransfer(transfer,player,dt,time)) transfer = null
    } else if (ride) {
      const before = speed
      speed += dt*f*(speed*f<0 ? 26 : 12)
      speed = clamp(speed*Math.exp(-dt*(keys.has('Space') ? 5 : f ? .21 : 1.3)),-12,39)
      peakSpeed = Math.max(peakSpeed,speed)
      steering += (r-steering)*(1-Math.exp(-dt*9))
      ride.a += dt*steering*clamp(speed/5,-1,1)*(2.1-Math.abs(speed)*.024)
      if (!keys.has('KeyZ') && !keys.has('KeyX') && !keys.has('Aim')) {
        yaw += Math.atan2(Math.sin(ride.a-yaw),Math.cos(ride.a-yaw))*(1-Math.exp(-dt*6))
      }
      const next = p.clone().addScaledVector(new Vector3(Math.sin(ride.a),0,-Math.cos(ride.a)),speed*dt)
      assert.ok(!wall(next.x,next.z,2.2,ride.a) && !traffic.blocked(next,ride), 'car blocked at tick '+tick)
      p.copy(next)
      pose(ride)
      ride.obj.userData.drive(dt,speed,steering,clamp((speed-before)/dt,-24,14))
    } else {
      const aiming = keys.has('Aim')
      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight')
      speed = walker.step(dt,{f,r,yaw,sprint,walk:keys.has('KeyQ'),aiming})
      if (!speed) checkWalker(p)
      const slope = ground(p.x-Math.sin(player.rotation.y),p.z-Math.cos(player.rotation.y))-ground(p.x,p.z)
      player.userData.animate(time,speed,walker.airborne,aiming,slope)
    }
    traffic.update({dt,time,ride,transfer,p})
    if (!transfer) {
      for (const n of crowd) {
        assert.ok(ride ? clearance(n.p,ride)>=1.32 : Math.hypot(n.p.x-p.x,n.p.z-p.z)>.8,
          'pedestrian conflict at tick '+tick)
      }
      checks++
    }
    if ((tick+1)%60===0) samples.push({x:p.x,z:p.z,speed,yaw,driving:!!ride,angle:coupe.a})
  }
  assert.deepEqual(presses,[1890,5094])
  assert.ok(checks>5100 && peakSpeed<21)
  assert.ok(!ride && !transfer)
  assert.ok(Math.abs(coupe.p.x+6.38)<.1 && Math.abs(coupe.p.z-80.47)<.1)
  return seconds => samples[seconds-1]
}

test('walk around the coupe, turn downhill and park back at Russian Hill in both densities', t => {
  t.after(resetObstacles)
  obstacles(new Scene())
  for (const stress of [false,true]) {
    const at = trip(stress)
    assert.ok(at(4).x>8 && at(8).x<8 && Math.cos(at(8).yaw)<-.99)
    assert.ok(at(15).z>75 && at(17).x>3 && at(21).z<69 && at(23).x<0 && at(27).z>75)
    assert.ok(at(35).driving && at(40).z<50 && at(50).speed<1)
    assert.ok(at(51).z< -60 && Math.cos(at(53).angle)<-.99)
    assert.ok(at(74).z< -15 && at(74).speed<.01 && at(82).z>55)
    assert.ok(!at(90).driving && at(90).x< -11 && at(90).z>85)
  }
})
