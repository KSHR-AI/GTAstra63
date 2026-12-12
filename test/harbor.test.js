import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { bay } from '../src/bay.js'
import { sideBanks } from '../src/juniper-terraces.js'
import { southWidth } from '../src/south-ridge.js'

test('the west launch floats in the inlet and every mooring clears both Juniper banks',()=>{
  const scene=new T.Scene()
  bay(scene)
  const anchored=scene.userData.boats.filter(b=>!b.speed)
  // Enclose every heading, including the hull below the waterline and
  // the highest mast at full swell. Test the quay faces as well as tops.
  const bounds=anchored.map(({x,z,size})=>{
    const r=8*size
    return new T.Box3(new T.Vector3(x-r,-3,z-r),new T.Vector3(x+r,17*size,z+r))
  })
  const face=new T.Triangle(),banks=[]
  sideBanks(geometry=>{
    banks.push(new T.Mesh(geometry))
    const {attributes,index}=geometry
    for(let i=0;i<index.count;i+=3){
      face.setFromAttributeAndIndices(attributes.position,index.getX(i),index.getX(i+1),index.getX(i+2))
      for(const [j,box] of bounds.entries())
        assert.ok(!box.intersectsTriangle(face),'bank intersects mooring '+anchored[j].index)
    }
  })

  const launch=scene.userData.boats[19]
  assert.equal(launch.type,'launch')
  assert.equal(launch.speed,0)
  assert.ok(launch.x< -southWidth-10 && launch.z>310 && launch.z<370)
  for(const b of anchored)if(b!==launch)
    assert.ok(Math.hypot(b.x-launch.x,b.z-launch.z)>34)
  const eye=new T.Vector3(-130.9,21,357)
  const target=new T.Vector3(launch.x,-1,launch.z)
  const view=new T.Raycaster(eye,target.clone().sub(eye).normalize(),0,eye.distanceTo(target))
  assert.equal(view.intersectObjects(banks).length,0)
})

test('vessels turn continuously offshore and keep their wakes attached to the hull', () => {
  const scene = new T.Scene()
  scene.userData.skyClock = {value: 0}
  bay(scene)
  scene.updateMatrixWorld()
  const boats = scene.userData.boats
  const wakes = scene.getObjectByName('Hull reflections and wakes')
  const water = scene.children.find(mesh => mesh.material?.uniforms?.waves)
  const land = scene.getObjectByName('Bay headlands')
  const moving = boats.filter(boat => boat.speed > 0)
  const anchored = boats.filter(boat => boat.speed === 0)
  assert.deepEqual(moving.map(b => b.type).sort(), ['launch','sloop'])
  assert.equal(wakes.count, boats.length)
  assert.equal(wakes.material.uniforms.wind.value, water.material.uniforms.waves.value)
  const m = new T.Matrix4(), p = new T.Vector3()
  const previous = boats.map(b => new T.Vector2(b.x,b.z))
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0,-1,0))
  // Cover a full loop and both U-turns.
  for(let tick=0; tick<=1000; tick++){
    scene.userData.skyClock.value=tick*.25
    scene.onBeforeRender()
    for(const boat of boats){
      const {x,z,index,speed} = boat
      const traveled = Math.hypot(x-previous[index].x,z-previous[index].y)
      if(tick)assert.ok(Math.abs(traveled-.25*speed)<.003)
      previous[index].set(x,z)
      wakes.getMatrixAt(index,m)
      p.setFromMatrixPosition(m)
      assert.ok(Math.hypot(p.x-x,p.y+1,p.z-z)<.0001)
      if(!tick || (speed && tick%100===0)){
        ray.ray.origin.set(x,210,z)
        assert.ok((ray.intersectObject(land)[0]?.point.y??-2)<-1)
      }
    }
    for(const boat of moving) {
      assert.ok(boat.z<-400)
      for(const other of boats) if(boat!==other)
        assert.ok(Math.hypot(boat.x-other.x,boat.z-other.z)>7*(boat.size+other.size))
    }
  }
  assert.ok(anchored.length>0)
  scene.userData.skyClock.value=0
  scene.onBeforeRender()
  const first=wakes.instanceMatrix.array.slice()
  scene.userData.skyClock.value=12
  scene.onBeforeRender()
  assert.notDeepEqual(wakes.instanceMatrix.array,first)
  scene.userData.skyClock.value=0
  scene.onBeforeRender()
  assert.deepEqual(wakes.instanceMatrix.array,first)
})

test('Gull 63 keeps the original mooring and uses only the light rig for water reflections',()=>{
  const scene=new T.Scene()
  scene.userData.skyClock={value:0}
  bay(scene)
  scene.updateMatrixWorld()
  const boat=scene.userData.boats[0]
  const ship=scene.getObjectByName('Gull 63')
  const wakes=scene.getObjectByName('Hull reflections and wakes').material.uniforms
  const water=scene.getObjectByName('Bay water').material.uniforms
  assert.equal(wakes.waterReflection,water.waterReflection)
  assert.equal(wakes.clock,water.clock)
  assert.deepEqual([boat.index,boat.x,boat.z,boat.type],[0,-27,-352,'cutter'])
  const [near,far]=ship.levels.map(level=>level.object)
  assert.ok(near.geometry.index.count/3<22000)
  assert.ok(far.geometry.index.count/3<2000)
  for(const mesh of [near,far]){
    const {geometry}=mesh
    const {position,finish}=geometry.attributes
    assert.equal(finish.count,position.count)
    for(const a of Object.values(geometry.attributes))assert.ok(a.array.every(Number.isFinite))
    geometry.computeBoundingBox()
    assert.ok(geometry.boundingBox.min.y<0 && geometry.boundingBox.max.y>9)
  }
  // The camera is now inside the hysteresis band. Reflected draws must
  // leave the normal camera's previous level unchanged on the next pass.
  const camera=new T.PerspectiveCamera()
  function render(name,distance,detail){
    camera.name=name
    camera.position.copy(ship.position)
    camera.position.x+=distance
    camera.updateMatrixWorld()
    ship.update(camera)
    assert.equal(near.visible,detail===near)
    assert.equal(far.visible,detail===far)
  }
  render('',22,near)
  render('Water reflection',22,far)
  render('',91,near)
  render('',130,far)
  render('',91,far)
  render('',22,near)
  const first=ship.matrixWorld.clone()
  scene.userData.skyClock.value=3.21
  scene.onBeforeRender()
  assert.notDeepEqual(ship.matrixWorld,first)
  assert.equal(ship.position.x,boat.x)
  assert.equal(ship.position.z,boat.z)
  scene.userData.skyClock.value=0
  scene.onBeforeRender()
  assert.deepEqual(ship.matrixWorld,first)
})
