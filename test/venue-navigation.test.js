import {test} from 'node:test'
import assert from 'node:assert/strict'
import {directions,instruction,atDestination,sights,landmarks} from '../src/navigation.js'
import {ground,wall} from '../src/world.js'
import {createOnFoot} from '../src/on-foot.js'
import {canWatch,houseX,houseZ} from '../src/paloma-layout.js'
import {atCounter} from '../src/cafe-layout.js'

const [cinema,cafe,bakery,books]=sights

test('arrival requires a usable interior, even when the player is beside the pin',()=>{
  for(const [place,ready,spots] of [
    [cinema,canWatch,[[11.44,71.44],[13.1,73.1],[15.72,75.72],[16.3,76.3],[16.92,77.095],[16.62,79.65]]],
    [cafe,atCounter,[[10.32,90],[13.1,90],[14.36,90],[17.09,90],[17.1,90],[18.7,91.8]]]
  ]){
    const guide=directions(place,false)
    for(const [x,z] of spots){
      const p={x,z},route=guide(p)
      assert.equal(atDestination(route,p),ready(x,z))
      assert.equal(atDestination(route,p,false),false,'wait for the walking controls')
      assert.equal(route.distance===0,ready(x,z),'reselecting inside never sends you outside')
    }
    const drive=directions(place,true)({x:0,z:place.approach.z})
    assert.equal(instruction(drive,0).control,'KeyE')
    assert.equal(atDestination(drive,place),false)
    assert.equal(drive.segments.at(-1).to,place)
  }
  for(const place of [bakery,books]){
    assert.equal(place.detail,'Exterior only')
    assert.ok(atDestination(directions(place,false)(place),place))
  }
})

function checkPath(start,target){
  const route=directions(target,false)(start)
  let cursor=start,distance=0
  for(const {from,to,meters,walk} of route.segments){
    assert.ok(walk)
    assert.ok(Math.hypot(cursor.x-from.x,cursor.z-from.z)<.001)
    for(let i=0;i<meters;i+=.025){
      const x=from.x+(to.x-from.x)*i/meters,z=from.z+(to.z-from.z)*i/meters
      assert.equal(wall(x,z,.4),false,'blocked near '+x+', '+z)
    }
    cursor=to
    distance+=meters
  }
  assert.equal(cursor,target)
  assert.ok(Math.abs(distance-route.distance)<.001)
  return route
}

test('Paloma to Sunset Coffee goes northwest through the corner and stays on the sidewalk',()=>{
  const p={x:16.92,z:77.095}
  const route=checkPath(p,cafe)
  const first=instruction(route,0)
  assert.equal(first.text,'Cinema exit')
  assert.ok(Math.abs(first.angle+Math.PI/4)<.04)
  assert.ok(first.meters<6)
  assert.equal(Math.round(route.distance),27)
  assert.equal(route.segments.at(-1).cue,'Café door')
  assert.equal(instruction(directions(landmarks[0],false)(p),0).text,'Cinema exit')
  checkPath({x:15.69,z:77.095},cafe)
  checkPath({x:32,z:72},cafe)
  checkPath({x:13.5,z:101},cinema)
})

// Steer using the displayed bearing and the HUD's refresh distance. Use
// normal acceleration and axis-by-axis collision, including on a reversal.
function follow(start,target){
  const p={...start},player={position:p,userData:{},rotation:{}}
  const walker=createOnFoot(player,ground,q=>wall(q.x,q.z,.4))
  const guide=directions(target,false)
  let last,route
  for(let i=0;i<900;i++){
    if(!last||Math.hypot(p.x-last.x,p.z-last.z)>.1){
      last={x:p.x,z:p.z}
      route=guide(last)
    }
    if(atDestination(route,p))return
    const {angle}=instruction(route,0)
    assert.ok(Number.isFinite(angle))
    walker.step(1/60,{f:1,r:0,yaw:Math.round(angle*180/Math.PI)*Math.PI/180})
  }
  assert.fail('stalled from '+JSON.stringify(start)+' at '+JSON.stringify(p))
}

test('the walker can follow changing bearings past seats, counters, jambs and the folded café door',()=>{
  const aisles=[[2.85,.82],[7.22,2],[7.32,7.5],[6.6,8.4],[4,4.93],[4,9.02],[1.8,8.58]]
  for(const [u,v] of aisles){
    const p={x:houseX+u,z:houseZ+v}
    checkPath(p,cafe)
    follow(p,cafe)
  }
  for(const p of [{x:16.92,z:77.095},{x:15.69,z:77.095},{x:15.5,z:75.5},{x:11.44,z:71.44},
    {x:14.91,z:88.1},{x:18.85,z:91.9},{x:14.15,z:90},{x:10.32,z:90}]){
    follow(p,cinema)
    follow(p,cafe)
  }
})
