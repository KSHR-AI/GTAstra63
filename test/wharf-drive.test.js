import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3, MeshLambertMaterial, PerspectiveCamera } from 'three'
import { createWharfDrive } from '../src/wharf-drive.js'
import { createDrive } from '../src/replay.js'
import { vehicleMotion } from '../src/vehicle-motion.js'
import { createOnFoot } from '../src/on-foot.js'
import { followCamera } from '../src/follow-camera.js'
import { pier } from '../src/pier.js'
import { seedDistrict } from '../src/district.js'
import { createTraffic, clearance, signalPhase } from '../src/traffic.js'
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
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
    beginPath(){},arc(){},ellipse(){},moveTo(){},lineTo(){},quadraticCurveTo(){},fill(){},stroke(){},
    setTransform(){},fillText(){}
  }
  try {
    globalThis.document = {createElement:()=>({getContext:()=>context})}
    pier(scene, new MeshLambertMaterial())
    props(scene, height)
    cableMarkers(scene)
  } finally {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  }
}

// Mirror game.js input handling with the real drivetrain, door choreography,
// traffic, cable car and solid street fixtures. No rendering or pose overrides.
function trip(stress) {
  const dt = 1/60, scene = new Scene(), cars = [], crowd = []
  const player = person(), tram = createCableLine()
  const x = -1.6, z = 74
  player.position.set(x,ground(x,z)+.02,z)
  player.userData.ground = ground
  const shoes = [-1,1].map(side=>({foot:player.getObjectByName('foot'+side),grounded:0}))
  scene.add(player)
  seedDistrict({
    stress, trafficSeed:630,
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
  // Exercise the appended parking spaces with the same live street
  // fixtures and traffic as the drive, including a coach alongside Hyde.
  const additions = cars.slice(stress ? 114 : 60)
  assert.equal(additions.length,19)
  for (const c of additions) {
    const {x,z} = c.p, s = Math.sin(c.a), k = Math.cos(c.a)
    const coach = {p:{x:tram.p.x,z}}
    const along = Math.abs(s)>.5 ? x : z
    assert.ok(Math.abs(along-60*Math.round(along/60))>18.23,'clear of red curb')
    assert.ok(!c.auto && !wall(x,z,2.2,c.a))
    for (const side of [-1,1]) {
      assert.ok(!traffic.blocked({x:x+side*s,z:z-side*k},c),'room to pull out')
      const from = {x:x+3*side*k,z:z+3*side*s}
      const route = passage(c,from,cars,clearance,coach)
      assert.equal(route?.side,side,'door access at '+x+', '+z)
      for (let t=-.4; t<=1.2; t+=.1) {
        assert.ok(!wall(x+2.18*side*k-t*s,z+2.18*side*s+t*k,.4))
      }
    }
  }
  const camera = new PerspectiveCamera(60,16/9,.06,2000), tracking = followCamera(camera)
  const previous = new Vector3()
  tracking.reset(true)
  const keys = new Set(), play = createWharfDrive(), coupe = cars[0], wagon = cars[stress ? 113 : 59]
  const presses = [], completed = [], crossings = [], samples = []
  let yaw = 0, speed = 0, steering = 0, time = 0, ride = null, transfer = null
  assert.equal(wagon.variant,2)
  assert.deepEqual([wagon.p.x,wagon.p.z,wagon.a],[-6.6,-279,Math.PI])

  let tick = 0
  function checkWalker(p) {
    assert.ok(!wall(p.x,p.z,.4) && !blocksTram(tram,p) && cars.every(c=>clearance(p,c)>=1.28),
      'walker blocked at tick '+tick)
    return false
  }
  const walker = createOnFoot(player,ground,checkWalker)
  for (; tick<7200; tick++) {
    play(tick,keys,()=>{
      assert.ok(!transfer)
      let vehicle = ride
      if (!ride) {
        let best = 5.2
        for (const c of cars) {
          const distance = player.position.distanceTo(c.p)
          if (distance<best) { vehicle=c; best=distance }
        }
        assert.ok(vehicle && !vehicle.auto)
        yaw = vehicle.a
      } else {
        assert.ok(Math.abs(speed)<.01)
        scene.attach(player)
      }
      assert.ok(vehicle===(presses.length<2 ? coupe : wagon))
      presses.push(tick)
      const route = passage(vehicle,ride ? ride.p : player.position,cars,clearance,tram)
      assert.ok(route)
      transfer = beginTransfer(vehicle,player,route,!ride)
      ride = ride ? null : vehicle
      walker.reset()
      speed = steering = 0
    })
    time += dt
    const p = ride?.p ?? player.position
    const f = keys.has('KeyW')-keys.has('KeyS'), r = keys.has('KeyD')-keys.has('KeyA')
    yaw += dt*2.2*(keys.has('KeyX')-keys.has('KeyZ'))
    if (transfer) {
      if (stepTransfer(transfer,player,dt,time)) {
        transfer = null
        completed.push(tick)
      }
    } else if (ride) {
      const before = speed
      const motion = vehicleMotion(ride,speed,steering,f,r,keys.has('Space'),dt)
      speed = motion.speed
      steering = motion.steering
      ride.a = motion.heading
      if (!keys.has('KeyZ') && !keys.has('KeyX')) {
        yaw += Math.atan2(Math.sin(ride.a-yaw),Math.cos(ride.a-yaw))*(1-Math.exp(-dt*6))
      }
      const next = p.clone().addScaledVector(new Vector3(Math.sin(ride.a),0,-Math.cos(ride.a)),speed*dt)
      assert.ok(!wall(next.x,next.z,2.2,ride.a) && !traffic.blocked(next,ride), 'car blocked at tick '+tick)
      if (ride===wagon) {
        // Check the stop line and centre of every uphill junction.
        const street = (Math.floor(p.z/60)+1)*60
        if (p.z<street-14.9 && next.z>=street-14.9) assert.equal(signalPhase(time,0,street),'north')
        if (next.z>=street) {
          assert.equal(signalPhase(time,0,street),'north')
          crossings.push(street)
        }
      }
      p.copy(next)
      pose(ride)
      ride.obj.userData.drive(dt,speed,steering,clamp((speed-before)/dt,-24,14))
    } else {
      const {x,z} = p, aiming = keys.has('Aim')
      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight')
      speed = walker.step(dt,{f,r,yaw,sprint,walk:keys.has('KeyQ'),aiming})
      if (!speed) checkWalker(p)
      else {
        const move = new Vector3(p.x-x,0,p.z-z).normalize()
        const facing = new Vector3(0,0,-1).applyQuaternion(player.quaternion)
        assert.ok(facing.dot(move)>.9999, 'player turned away from travel at tick '+tick)
      }
      // The exported replay samples every sixth tick. Check the frames
      // between those samples too, especially the first step after a door.
      const slope=ground(p.x-Math.sin(player.rotation.y),p.z-Math.cos(player.rotation.y))-ground(p.x,p.z)
      player.userData.animate(time,speed,walker.airborne,aiming,slope)
      for(const shoe of shoes){
        const sole=shoe.foot.localToWorld(new Vector3(0,-.086,-.054))
        const gap=sole.y-ground(sole.x,sole.z)
        assert.ok(gap>=-.005,'sole below ground at tick '+tick)
        if(gap<.005){
          if(shoe.tick===tick-1){
            assert.ok(Math.hypot(sole.x-shoe.last.x,sole.z-shoe.last.z)<.03,'sliding foot at tick '+tick)
            shoe.grounded++
          }
          shoe.tick=tick
          shoe.last=sole
        }
      }
    }
    traffic.update({dt,time,ride,transfer,p})
    const actor = transfer ? player.position : p
    if (transfer) {
      assert.ok(!wall(actor.x,actor.z,.4) && !blocksTram(tram,actor) &&
        cars.every(c=>c===transfer.car || clearance(actor,c)>=1.28),'door blocked at tick '+tick)
    }
    for (const n of crowd) {
      assert.ok(ride && !transfer ? clearance(n.p,ride)>=1.32 : Math.hypot(n.p.x-actor.x,n.p.z-actor.z)>.8,
        'pedestrian conflict at tick '+tick)
    }
    previous.copy(camera.position)
    tracking.follow({dt,player,ride,transfer,tram,yaw,pitch:presses.length ? .19 : .155,speed,
      turning:keys.has('KeyX') || keys.has('KeyZ')})
    if (tick>=3224) assert.ok(previous.distanceTo(camera.position)<.55,'camera jump at tick '+tick)
    if ((tick+1)%60===0) samples.push({x:p.x,z:p.z,speed,yaw,driving:!!ride})
  }
  for(const shoe of shoes)assert.ok(shoe.grounded>1000)
  assert.deepEqual(presses,[30,2430,4280,5797])
  assert.deepEqual(completed,[127,2529,4378,5895])
  assert.deepEqual(crossings,[-240,-180,-120,-60,0,60])
  assert.ok(!ride && !transfer)
  assert.ok(Math.hypot(coupe.p.x-.1881,coupe.p.z+278.5696)<.01)
  assert.ok(Math.hypot(wagon.p.x+6.558,wagon.p.z-79.358)<.01)
  assert.ok(Math.abs(wagon.a-Math.PI)<.001)
  assert.ok(Math.hypot(player.position.x-x,player.position.z-z)<.03)
  assert.ok(Math.cos(yaw)>.99999)
  return seconds => samples[seconds-1]
}

test('the wharf trip keeps the original downhill replay through the turn on the pier',()=>{
  const original = createDrive(), trip = createWharfDrive()
  const before = new Set(), after = new Set()
  const first = [], second = []
  for (let tick=0; tick<3224; tick++) {
    original(tick,before,()=>first.push(tick))
    trip(tick,after,()=>second.push(tick))
    assert.deepEqual(after,before)
  }
  assert.deepEqual(first,second)
})

test('drive down to the pier and return to Russian Hill in the estate at both traffic densities', t => {
  t.after(resetObstacles)
  obstacles(new Scene())
  for (const stress of [false,true]) {
    const at = trip(stress)
    assert.ok(at(40).driving && at(40).z< -278)
    assert.ok(!at(53).driving && at(53).z< -355)
    assert.ok(at(64).z> -315 && at(71).x< -4)
    assert.ok(at(80).driving && at(90).speed>20)
    assert.ok(!at(99).driving && at(99).z>78)
    assert.ok(at(104).z>84 && at(107).x< -10 && at(111).z<74)
    assert.equal(at(120).speed,0)
  }
})
