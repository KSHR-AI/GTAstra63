import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createCableCar} from '../src/cable-model.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} differs from ${b}`)
const triangles=group=>group.children.reduce((sum,o)=>sum+o.geometry.index.count/3,0)

test('the double-ended coach fits the rail clearance and both detail budgets',()=>{
  const {object}=createCableCar()
  const bounds=new T.Box3().setFromObject(object,true)
  close(bounds.min.y,0)
  for(const s of [-1,1]){
    const end=s<0?bounds.min:bounds.max
    close(end.x,1.06*s)
    close(end.z,3.35*s)
  }
  const [near,far]=object.levels.map(level=>level.object)
  assert.ok(near.children.length<=12 && triangles(near)<=25000)
  assert.ok(far.children.length<=4 && triangles(far)<3000)
  for(const group of [near,far]){
    const signs=group.getObjectByName('Route boards').geometry
    assert.equal(signs.attributes.position.count,signs.attributes.uv.count)
    for(const o of group.children)for(const a of Object.values(o.geometry.attributes)){
      assert.ok(a.array.every(Number.isFinite))
    }
  }
  const camera=new T.PerspectiveCamera()
  for(const [z,detail] of [[60,far],[2,near]]){
    camera.position.z=z
    camera.updateMatrixWorld()
    object.update(camera)
    assert.equal(detail.visible,true)
    assert.equal(near.visible,!far.visible)
  }
})

test('each axle rests on the two rails and reverses without spinning at stops',()=>{
  const car=createCableCar()
  const axles=car.object.levels[0].object.children.filter(o=>o.name==='Wheelset')
  assert.deepEqual(axles.map(o=>o.position.z),[-1.9,1.9])
  car.object.updateMatrixWorld()
  for(const axle of axles)for(const x of [-.75,.75]){
    const ray=new T.Raycaster(new T.Vector3(x,-1,axle.position.z),new T.Vector3(0,1,0))
    close(ray.intersectObject(axle)[0].point.y,0)
  }
  car.update(0,0,true)
  car.update(2.7,.1,false)
  for(const axle of axles)close(axle.rotation.x,-1)
  car.update(2.7,1,true)
  for(const axle of axles)close(axle.rotation.x,-1)
  car.update(-2.7,1.1,false)
  for(const axle of axles)close(axle.rotation.x,0)
})

test('boarding from the open side leaves a standing spot and a clear forward view at both ends',()=>{
  const {object}=createCableCar()
  const group=object.levels[0].object
  object.updateMatrixWorld()
  for(const end of [-1,1]){
    const eye=new T.Vector3(-end*.59,2.25,end*2.52)
    const floor=new T.Raycaster(eye,new T.Vector3(0,-1,0))
    close(floor.intersectObject(group)[0].point.y,.64)
    for(const y of [.71,1.18,1.84,2.24])for(const dz of [-.21,0,.21]){
      const ray=new T.Raycaster(new T.Vector3(eye.x,y,eye.z+dz),new T.Vector3(-end,0,0))
      assert.equal(ray.intersectObject(group).length,0)
    }
    for(const x of [-.42,0,.42]){
      const ray=new T.Raycaster(eye,new T.Vector3(x,-.1,end).normalize())
      const hits=ray.intersectObject(group)
      assert.ok(hits.length && hits.every(hit=>hit.object.material.transparent))
    }
  }
})
