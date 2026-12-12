import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {axle,mirrorPose,radius} from '../src/car-model.js'

function cast(mesh,from,dir){
  const [hit]=new T.Raycaster(new T.Vector3(...from),new T.Vector3(...dir)).intersectObject(mesh)
  assert.ok(hit,`missing surface from ${from}`)
  return hit
}

test('the four rolling outlines stay round in each single-draw traffic mesh',()=>{
  for(const variant of [0,1,2]){
    const [,middle,far]=car(0xe1ab61,variant).levels
    for(const {object:mesh} of [middle,far]){
      assert.equal(mesh.children.length,0)
      assert.equal(mesh.material.transparent,false)
      assert.equal(mesh.geometry.groups.length,0)
      const {position,finish}=mesh.geometry.attributes
      for(const s of [-1,1])for(const z of [-axle,axle]){
        const hit=cast(mesh,[s*1.3,radius-.03,z+.075],[-s,0,0])
        assert.ok(hit.face.normal.x*s>.97)
        const angles=[]
        for(let i=0;i<position.count;i++){
          if(finish.getZ(i)!==-10 || position.getX(i)*s<.9)continue
          const dy=position.getY(i)-radius,dz=position.getZ(i)-z
          if(Math.abs(Math.hypot(dy,dz)-radius)<1e-5)angles.push(Math.atan2(dy,dz))
        }
        assert.ok(angles.length>=3)
        angles.sort((a,b)=>a-b)
        angles.push(angles[0]+Math.PI*2)
        // Maximum radial error between two vertices of the tire profile.
        const error=Math.max(...angles.slice(1).map((a,i)=>radius*(1-Math.cos((a-angles[i])/2))))
        assert.ok(error<(mesh===middle.object ? .005 : .012))
      }
    }
  }
})

test('the intermediate glass meets the close windscreen and rear-facing mirror pivots',()=>{
  for(const variant of [0,1,2]){
    const obj=car(0xe1ab61,variant)
    obj.updateMatrixWorld()
    const mesh=obj.levels[1].object
    for(const x of [-.55,-.35,0,.35,.55]){
      const pane=body=>cast(body,[x,1.13,-3],[0,0,1])
      const hit=pane(mesh)
      assert.ok(hit.face.normal.z<-.45)
      assert.ok(hit.point.distanceTo(pane(obj.userData.cabin).point)<.011)
    }
    for(const s of [-1,1]){
      const {x,y,z,yaw}=mirrorPose(variant,s)
      const dx=Math.sin(yaw),dz=Math.cos(yaw)
      const hit=cast(mesh,[x+.2*dx,y,z+.2*dz],[-dx,0,-dz])
      assert.ok(hit.point.distanceTo(new T.Vector3(x,y,z))<1e-5)
      assert.ok(hit.face.normal.dot(new T.Vector3(dx,0,dz))>.999)
      assert.ok(mesh.geometry.attributes.finish.getY(hit.face.a)>.6)
    }
  }
})

test('the commuter keeps a dark centre roof and painted rails at the horizon',()=>{
  const obj=car(0xffffff,1)
  for(const {object:mesh} of obj.levels.slice(1)){
    const finish=x=>mesh.geometry.attributes.finish.getZ(cast(mesh,[x,2,.33],[0,-1,0]).face.a)
    assert.equal(finish(0),0)
    assert.equal(finish(.59),-1)
    assert.equal(finish(-.59),-1)
  }
})
