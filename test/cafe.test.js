import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {cafeX,cafeZ,cafeY,threshold,cafeInterior,cafeThreshold,doorAngle} from '../src/cafe-layout.js'
import {sunsetCoffee} from '../src/cafe.js'
import {ground,wall} from '../src/world.js'
import {followCamera} from '../src/follow-camera.js'
import {sights,directions} from '../src/navigation.js'

const spot=(x,z)=>new Vector3(x,ground(x,z)+.02,z)
const camera=()=>new PerspectiveCamera(50,16/9,.06,2000)

test('the Hyde waypoint is walkable and the entrance stays shut to traffic',()=>{
  const target=sights.find(s=>s.name==='Sunset Coffee')
  const route=directions(target,true)({x:-1.6,z:74})
  assert.ok(route.segments.at(-1).walk)
  assert.equal(target.z,cafeZ)
  assert.ok(!wall(target.x,target.z,.4))
  for(let i=-7;i<=45;i++){
    const x=cafeX+i*.1
    for(const z of [89.64,90,90.36])assert.equal(wall(x,z,.4),false)
    assert.equal(wall(x,cafeZ,2.2),true)
    for(const z of [85,86,94,95])assert.equal(wall(x,z,.4),true)
  }
  // Protect the glass, inner door handle, booths, serving counter and staff.
  for(const [x,z] of [[14.4,91.42],[15.7,89.22],[16.5,87.94],[17,92.3],[18.95,90],[20.7,90]]){
    assert.ok(wall(x,z,.4))
  }
  for(const x of [10,19,26])assert.equal(doorAngle(x,90),0)
  for(const x of [14,15,16])assert.ok(doorAngle(x,90)>1.56)
  assert.equal(cafeInterior(12,90),0)
  assert.equal(cafeInterior(17,91),1)
  assert.equal(cafeInterior(17,84),0)
})

test('rendered stone and tile follow both feet across the sloping sidewalk',()=>{
  const scene=new Scene(),render=sunsetCoffee(scene),eye=camera()
  eye.position.copy(spot(15,90))
  render(eye,0,eye.position)
  scene.updateMatrixWorld()
  const rays=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,1.2)
  const floor=scene.getObjectByName('Sunset Coffee')
  const down=floor.children.filter(o=>o.isMesh && o.material && !o.material.transparent)
  for(const dx of [-1.31,-.56,0,.63,1.25]){
    const z=cafeZ+dx
    for(let i=0;i<50;i++){
      const x=cafeX-threshold+(i+.5)*threshold/50
      if(wall(x,z,.4))continue // The window sill overhangs the flared corners.
      rays.ray.origin.set(x,cafeY+.5,z)
      const hit=rays.intersectObjects(down)[0]
      assert.ok(hit && Math.abs(hit.point.y-ground(x,z))<.018)
    }
  }
  for(const x of [14.5,15.9,16.8,17,18.88]){
    rays.ray.origin.set(x,cafeY+.5,90)
    const hit=rays.intersectObjects(down)[0]
    assert.ok(hit && Math.abs(hit.point.y-ground(x,90))<.001)
  }
  const door=scene.getObjectByName('Sunset Coffee · pivot')
  assert.ok(door.rotation.y>1.56)
  const customer=spot(18.88,90)
  render(eye,1,customer)
  render(eye,3,customer)
  assert.equal(door.rotation.y,0)
  assert.ok(scene.userData.baristaTime>1.38)
  render(eye,7,spot(11,90))
  assert.equal(scene.userData.baristaTime,0)
})

test('a seated chase camera can cross and stop level with the café on other streets',()=>{
  // sitInCar attaches the driver to the cabin, so this is a local seat position.
  const player={position:new Vector3(-.4,-.04,.18)}
  for(const x of [63,123])for(const direction of [-1,1]){
    const eye=camera(),tracker=followCamera(eye),ride={p:new Vector3()}
    for(let tick=-60;tick<=90;tick++){
      const stopped=tick>=0&&tick<30
      const z=cafeZ+direction*(tick<0?tick:Math.max(0,tick-30))*.25
      ride.p.copy(spot(x,z))
      tracker.follow({dt:1/60,ride,player,yaw:direction<0?0:Math.PI,pitch:.19,speed:stopped?0:15})
      assert.ok(direction*(z-eye.position.z)>6,'clear street should retain the chase distance')
    }
  }
})

test('the camera guard spans the door swing and ends beyond the folded leaf',()=>{
  for(const x of [cafeX-.2,cafeX,cafeX+1.83]){
    assert.ok(cafeThreshold(x,cafeZ))
    assert.ok(!cafeThreshold(x,cafeZ+1.3))
  }
  assert.ok(!cafeThreshold(cafeX-.3,cafeZ))
  assert.ok(!cafeThreshold(cafeX+2.1,cafeZ))
})

test('the chase boom still stops at the actual café entrance and can look away',()=>{
  const eye=camera(),tracker=followCamera(eye)
  const player={position:new Vector3(-.4,-.04,.18)},ride={p:spot(cafeX-5,cafeZ)}
  for(const yaw of [-Math.PI/2,Math.PI/2]){
    tracker.reset()
    tracker.follow({dt:1/60,player,ride,yaw,pitch:.19,speed:0})
    if(yaw<0)assert.ok(eye.position.x<cafeX && eye.position.x>cafeX-1)
    else assert.ok(eye.position.x<ride.p.x-6)
  }
})

test('walk inside, turn toward both booths, return to the street and recover the follow view',()=>{
  const eye=camera(),tracker=followCamera(eye),player={position:spot(10.32,90)}
  function walk(x,z,yaw=Math.PI/2){
    player.position.copy(spot(x,z))
    tracker.follow({dt:1/60,player,yaw,pitch:.07,speed:4.8})
    assert.ok(Number.isFinite(eye.fov))
    if(x<cafeX)assert.ok(eye.position.x<cafeX,'the closing door must stay behind the camera')
    if(x>=cafeX){
      assert.ok(tracker.atEye)
      const head=player.position.clone()
      head.y+=1.624
      assert.ok(eye.position.distanceTo(head)<.001)
      const target=new Vector3(Math.sin(yaw),0,-Math.cos(yaw))
      assert.ok(eye.getWorldDirection(new Vector3()).dot(target)>.99)
    }
  }
  for(let i=0;i<=107;i++)walk(10.32+i*.08,90)
  for(const z of [88.08,90,91.92])for(let i=0;i<24;i++)walk(17.1,z,i*Math.PI/12)
  for(let i=0;i<=107;i++)walk(18.88-i*.08,90,-Math.PI/2)
  assert.ok(!tracker.atEye)
  assert.ok(eye.position.distanceTo(player.position)>1.8)
})

test('waypoints lead out around the open door and never through a window',()=>{
  const guide=directions(sights[0],false)
  for(const x of [14.91,16.27,17.6,18.87])for(const z of [88.1,89.99,91.91]){
    const route=guide({x,z})
    assert.equal(route.segments[0].name,'Café exit')
    const entry=route.segments.at(-1)
    assert.equal(entry.to,sights[0])
    assert.ok(route.distance-entry.meters<27,'reach the cinema pavement without a road detour')
    assert.ok(route.segments.every(s=>s.walk))
    for(const {from,to,meters,name} of route.segments){
      assert.ok(name==='Café exit'||name===sights[0].name)
      for(let i=0;i<meters;i+=.04){
        const f=i/meters
        assert.equal(wall(from.x+(to.x-from.x)*f,from.z+(to.z-from.z)*f,.4),false)
      }
    }
  }
})
