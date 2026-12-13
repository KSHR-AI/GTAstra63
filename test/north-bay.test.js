import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bay} from '../src/bay.js'

function coast(){
  const scene=new T.Scene()
  bay(scene)
  scene.updateMatrixWorld()
  return scene
}

test('the rock has water on both shores and clears the offshore moorings and shipping lane',()=>{
  const scene=coast(),land=scene.getObjectByName('Bay headlands')
  const down=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  function height(x,z){
    down.ray.origin.set(x,150,z)
    return down.intersectObject(land)[0]?.point.y??-10
  }
  for(const x of [57,75,92,109,125]){
    const z=-542+.105*(x-85)
    assert.ok(height(x,z)>4)
    assert.ok(height(x,z-13)<-1)
    assert.ok(height(x,z+13)<-1)
  }
  const water=scene.userData.boats.filter(b=>!b.speed&&b.z< -400).map(b=>{
    const r=8*b.size
    return new T.Box3(new T.Vector3(b.x-r,-2,b.z-r),new T.Vector3(b.x+r,17*b.size,b.z+r))
  })
  water.push(new T.Box3(new T.Vector3(-280,-2,-497),new T.Vector3(280,20,-406)))
  const {attributes,index}=land.geometry,face=new T.Triangle()
  for(let i=0;i<index.count;i+=3){
    face.setFromAttributeAndIndices(attributes.position,index.getX(i),index.getX(i+1),index.getX(i+2))
    for(const box of water)assert.ok(!box.intersectsTriangle(face))
  }
})

test('Hyde descent and pier retain the open view to the eastern span and its supports',()=>{
  const scene=coast(),bridge=scene.getObjectByName('Suspension bridge')
  const shore=[scene.getObjectByName('Bay headlands'),scene.getObjectByName('Bayside buildings')]
  const ray=new T.Raycaster()
  for(const [x,y,z] of [[0,54,60],[2,41,0],[2,24,-112],[0,2,-358]]){
    const eye=new T.Vector3(x,y,z)
    for(const station of [160,240,280,320,340,360]){
      const target=bridge.localToWorld(new T.Vector3(station,40,0))
      ray.set(eye,target.sub(eye).normalize())
      // Stop in the water between the island and the mainland, before
      // the slope which carries the anchorage.
      ray.far=(-560-z)/ray.ray.direction.z
      assert.equal(ray.intersectObjects(shore).length,0)
    }
  }
})
