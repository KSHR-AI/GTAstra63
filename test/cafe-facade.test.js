import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {cafeFacade} from '../src/cafe-facade.js'

test('the coffee shop leaves two clear displays and a full-height entry',()=>{
  const kit=cafeKit()
  const pivot=cafeFacade(kit)
  const room=kit.finish()
  room.updateMatrixWorld()
  const street=room.children.filter(n=>n!==pivot)
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,3.4)
  function hits(objects,x,y){
    ray.ray.origin.set(x,y,3)
    return ray.intersectObjects(objects)
  }
  for(const side of [-1,1]){
    for(const x of [1.36,2.25,3.36,3.82,4.48])for(const y of [.7,1.6,2.13]){
      const glass=hits(street,x*side,y)
      assert.ok(glass.length>0 && glass.every(hit=>hit.object.material.transparent))
    }
    for(const x of [0,.65,.899])for(const y of [.01,1.6,2.749]){
      assert.equal(hits(street,x*side,y).length,0)
    }
  }
  assert.deepEqual(pivot.position.toArray(),[-.9,0,0])
  assert.ok(hits([pivot],0,1.6).some(hit=>hit.object.material.transparent))
  pivot.rotation.y=1.5
  room.updateMatrixWorld()
  assert.equal(hits([pivot],0,1.6).length,0)
  const tip=pivot.localToWorld(new Vector3(1.8,0,0))
  assert.ok(tip.z<-1.79 && tip.x<-.77)
})

test('Sunset Coffee street shell stays in its lot, with two batches per moving part',()=>{
  const kit=cafeKit()
  cafeFacade(kit)
  const root=kit.finish(),extent=new Box3().setFromObject(root)
  assert.ok(extent.min.x>=-4.9801 && extent.max.x<=4.9801)
  assert.ok(extent.min.z>=-9.4001 && extent.max.z<=2.4)
  assert.ok(Math.abs(extent.min.y+.85)<1e-4)
  let meshes=0,triangles=0
  root.traverse(o=>{
    if(!o.isMesh)return
    const {index,attributes}=o.geometry
    triangles+=index.count/3
    meshes++
    for(const a of Object.values(attributes))assert.ok(a.array.every(Number.isFinite))
  })
  assert.equal(meshes,4)
  assert.ok(triangles<17000)
})
