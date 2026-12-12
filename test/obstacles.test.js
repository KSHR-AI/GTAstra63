import {test,afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,PerspectiveCamera,MeshLambertMaterial} from 'three'
import {wall,height,freePosition,ground} from '../src/world.js'
import {directions,sights} from '../src/navigation.js'
import {cameraPath} from '../src/camera-path.js'
import {props} from '../src/props.js'
import {pier} from '../src/pier.js'
import {record,resetObstacles,obstaclesNear} from '../src/obstacles.js'

afterEach(resetObstacles)

test('street furniture blocks walking across cell boundaries and resets with the world',()=>{
  record(-8.1,24.1,.2)
  assert.ok(wall(-7.9,23.9,.4))
  assert.ok(!wall(-7.6,23.6,.4))
  assert.ok(!wall(-8.1,24.1),'structural probes ignore small objects')
  resetObstacles()
  assert.ok(!wall(-7.9,23.9,.4))
})

test('walking detours can probe the world without overwriting nearby obstacles',()=>{
  record(9.2,9.2,.27)
  record(8.81,12.4,.25)
  record(8.83,39,.21)
  const nearby=obstaclesNear(10,10,3)
  assert.ok(wall(8.83,39,.36))
  assert.deepEqual(nearby.map(o=>o.z),[9.2,12.4])
})

test('parallel parking clears a lamp while the front and rear bumpers stop at it',()=>{
  record(8.83,39,.21)
  for(let z=36;z<=42;z+=.1)assert.ok(!wall(6.6,z,2.2,0))
  for(const heading of [Math.PI/2,-Math.PI/2])assert.ok(wall(6.6,39,2.2,heading))
  assert.ok(wall(8.83,36.6,2.2,0))
  assert.ok(!wall(8.83,36.5,2.2,0))
  const d=2.3/Math.SQRT2
  assert.ok(wall(8.83-d,39+d,2.2,Math.PI/4))
  assert.ok(!wall(8.83-d,39+d,2.2,-Math.PI/4))
})

test('pier benches block the seat and its rounded ends, leaving gaps for rail access',()=>{
  for(const side of [-1,1]){
    record(side*7,-309.9,.31,.72)
    assert.ok(wall(side*6.5,-309.9,.4))
    assert.ok(wall(side*6.5,-308.8,.4))
    assert.ok(!wall(side*6.5,-308.6,.4))
    assert.ok(!wall(side*6.2,-309.9,.4))
    assert.ok(wall(side*7,-308,.4),'rail')
  }
  assert.ok(!wall(0,-309.9,.4))
  assert.ok(wall(0,-309.9,2.2))
})

test('a car checks the full length of a roadside fixture',()=>{
  record(8.8,40,.2,1)
  assert.ok(wall(8.8,36.7,2.2,0))
  assert.ok(!wall(8.8,36.5,2.2,0))
  assert.ok(wall(6.5,39,2.2,Math.PI/2))
  assert.ok(!wall(6.5,38,2.2,Math.PI/2))
})

test('loading a pre-collision save moves only overlapping actors to a free spot',()=>{
  record(8.83,39,.21)
  const parked={x:6.6,z:39}
  assert.equal(freePosition(parked,2.2,0,()=>true),parked)
  const saved=Object.freeze({x:8.83,z:39})
  const car=freePosition(saved,2.2,0,x=>x<8.83)
  assert.ok(car.x>8.83 && !wall(car.x,car.z,2.2,0))
  assert.ok(Math.hypot(car.x-saved.x,car.z-saved.z)<=1.26)
  record(7,-309.9,.31,.72)
  const foot=freePosition({x:6.7,z:-309.9},.4)
  assert.ok(foot.x<6.3 && !wall(foot.x,foot.z,.4))
})

test('an occupied starting point needs clearance even on an empty street',()=>{
  const p={x:5.5,z:14}
  const busy=(x,z)=>Math.hypot(x-p.x,z-p.z)<1.28
  for(const radius of [.4,2.2]){
    const restored=freePosition(p,radius,0,busy)
    assert.ok(!busy(restored.x,restored.z))
    assert.ok(!wall(restored.x,restored.z,radius))
    assert.equal(freePosition(restored,radius,0,busy),restored)
  }
})

test('generated streets and wharf stay solid in both presets with the drive route clear',t=>{
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  // Run seeded placement and batching without a browser or WebGL context.
  const gradient={addColorStop(){}}
  const ctx={
    createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
    fillRect(){},strokeRect(){},beginPath(){},arc(){},ellipse(){},moveTo(){},
    lineTo(){},quadraticCurveTo(){},fill(){},stroke(){},setTransform(){},fillText(){}
  }
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const scene=new Scene(),camera=new PerspectiveCamera(45,16/9,.06,2000)
  props(scene,height)
  pier(scene,new MeshLambertMaterial())
  // Sample the full walk at five-centimetre intervals. A small near-plane
  // margin catches tree trunks even when the lens just misses the centre.
  let lastY
  for(let i=0;i<=8200;i++){
    const {position:[x,y,z]}=cameraPath('downtown',i/8200,ground)
    assert.ok(!wall(x,z,.38),'downtown camera at '+z)
    if(i)assert.ok(Math.abs(y-lastY)<.045,'camera step at '+z)
    lastY=y
  }
  // The last leg ends at the Jade Gate sidewalk. Keep its approach clear
  // of the hydrant, signal and lions when the street furniture moves.
  const gate=sights.find(s=>s.name==='Jade Gate')
  const last=directions(gate,true)({x:120,z:70}).segments.at(-1)
  assert.ok(last.walk)
  assert.equal(last.to,gate)
  for(let i=0;i<=250;i++){
    const x=last.from.x+(gate.x-last.from.x)*i/250
    const z=last.from.z+(gate.z-last.from.z)*i/250
    assert.ok(!wall(x,z,.45),'gate approach at '+x+', '+z)
  }
  // Check every curb lane and every new prop, including seeded tree locations.
  for(let road=-240;road<=240;road+=60)for(const side of [-1,1]){
    for(let z=-285;z<=285;z+=.5)assert.ok(!wall(road+side*6.6,z,2.2,0))
  }
  for(const prop of obstaclesNear(0,0,460)){
    const foot=freePosition(prop,.4)
    assert.ok(!wall(foot.x,foot.z,.4))
    if(prop.z>=-286){
      const car=freePosition(prop,2.2)
      assert.ok(!wall(car.x,car.z,2.2))
    }
  }
  for(const name of ['max','air']){
    scene.userData.graphics={name}
    scene.onBeforeRender(null,scene,camera)
    for(const [x,z] of [[8.83,39],[8.81,47.6],[8.69,21],[9.2,9.2],[-11.7,46.2],
        [-9.28,28],[10,-298.6],[6.6,-300],[6.6,-309.9],[6.6,-327.1],
        [-10.4,-286.72],[10.4,-286.72],[-12.75,-265],[12.75,-265],
        [6.5,-307.21],[6,-317.34],[-6.6,-322.12]]){
      assert.ok(wall(x,z,.4),name+' fixture at '+x+', '+z)
    }
    assert.ok(!wall(12,-298.6,.4),'open gap next to the shore lamp')
    assert.ok(wall(12,-299.2,.4),'concrete curb')
    for(let z=92;z>=-285;z-=.25)assert.ok(!wall(1.1,z,2.2,0))
    for(let z=-278;z>=-368;z-=.25)assert.ok(!wall(0,z,.4))
    for(let x=-290;x<=290;x++)assert.ok(!wall(x,-290,.4))
    // At top speed even a narrow sign has to stop a car between steps.
    for(const dt of [1/60,.025]){
      let stopped=false
      for(let x=0;x<12;x+=39*dt){
        if(wall(x,21,2.2,Math.PI/2)){
          stopped=true
          assert.ok(x<8.69)
          break
        }
      }
      assert.ok(stopped)
    }
  }
})
