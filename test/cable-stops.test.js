import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Scene, Vector3 } from 'three'
import { cableStops } from '../src/cable-line.js'
import { cableMarkers } from '../src/cable-stops.js'
import { seedDistrict } from '../src/district.js'
import { obstaclesNear, resetObstacles } from '../src/obstacles.js'
import { props } from '../src/props.js'
import { clearance } from '../src/traffic.js'
import { ground, height, wall } from '../src/world.js'

// Match the district soak's inert canvas, recording only the painted labels.
function fixture(t) {
  const previous=globalThis.document
  resetObstacles()
  t.after(()=>{
    resetObstacles()
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const gradient={addColorStop(){}}
  const labels=[]
  const context={
    createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
    fillRect(){},strokeRect(){},beginPath(){},arc(){},ellipse(){},moveTo(){},
    lineTo(){},quadraticCurveTo(){},fill(){},stroke(){},setTransform(){},
    fillText(text){labels.push(text)}
  }
  globalThis.document={createElement:()=>({getContext:()=>context})}
  return labels
}

test('both approaches show the same station name without reversing its lettering',t=>{
  const labels=fixture(t)
  const scene=new Scene()
  cableMarkers(scene)
  scene.updateMatrixWorld()
  assert.equal(scene.children.length,2)
  const posts=scene.getObjectByName('Hyde stop posts')
  const panels=scene.getObjectByName('Hyde cable car signs')
  assert.equal(posts.count,cableStops.length)
  const matrix=new Matrix4()
  for(const [i,{name,z}] of cableStops.entries()){
    assert.equal(labels.filter(label=>label===name).length,1)
    posts.getMatrixAt(i,matrix)
    const center=new Vector3().setFromMatrixPosition(matrix)
    assert.equal(center.z,z)
    assert.ok(Math.abs(center.y-ground(center.x,z))<.001)
    center.y+=2.27
    for(const side of [1,-1]){
      const normal=new Vector3(0,0,side).transformDirection(matrix)
      const right=new Vector3(side,0,0).transformDirection(matrix)
      const sample=offset=>{
        const from=center.clone().addScaledVector(normal,8).addScaledVector(right,offset)
        const [hit]=new Raycaster(from,normal.clone().negate()).intersectObject(panels)
        assert.ok(hit,name+' panel')
        const row=(1-hit.uv.y)*panels.material.map.image.height
        assert.equal(Math.floor((row-512)/208),i)
        return hit.uv.x
      }
      assert.ok(sample(-.2)<sample(.2),name+' reads left to right')
    }
  }
})

test('the seven marked stops clear lots, other fixtures, walking paths and parked cars',t=>{
  fixture(t)
  const scene=new Scene()
  props(scene,height)
  const cars=[],crowd=[]
  seedDistrict({stress:true,
    addCar:(x,z,a)=>cars.push({p:{x,z},a}),
    pedestrian:(x,z)=>crowd.push({x,z})
  })
  const x=-8.65
  for(const {z} of cableStops){
    assert.equal(obstaclesNear(x,z,1.5).length,0)
    assert.equal(wall(x,z,.4),false)
    assert.ok(cars.every(car=>clearance({x,z},car)>1.2))
    assert.ok(crowd.every(p=>Math.hypot(p.x-x,p.z-z)>.65))
  }
  cableMarkers(scene)
  for(const {z} of cableStops){
    assert.equal(obstaclesNear(x,z,.3).length,1)
    assert.ok(wall(x,z,.4))
    for(let dz=-1;dz<=1;dz+=.25){
      assert.ok(!wall(-10.7,z+dz,.4))
      assert.ok(!wall(-6.6,z+dz,2.2,Math.PI))
    }
  }
})
