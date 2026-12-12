import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {palomaHall} from '../src/paloma-hall.js'

const kit=cafeKit({solid:new T.MeshBasicMaterial(),glass:new T.MeshBasicMaterial({transparent:true})})
palomaHall(kit)
const {children}=kit.finish()
const [hall]=children

test('Paloma hall is a single opaque batch clear of the aisles and concession cart',()=>{
  assert.equal(children.length,1)
  assert.equal(hall.material.transparent,false)
  const {index,attributes:{position}}=hall.geometry
  const tri=new T.Triangle()
  const aisles=new T.Box3(new T.Vector3(.341,0,.341),new T.Vector3(8.15,2.28,9.519))
  const cart=new T.Box3(new T.Vector3(.22,0,6.17),new T.Vector3(1.1,2.29,9.35))
  for(let i=0;i<index.count;i+=3){
    tri.setFromAttributeAndIndices(position,index.array[i],index.array[i+1],index.array[i+2])
    assert.ok(tri.getArea()>0)
    assert.ok(!aisles.intersectsTriangle(tri))
    assert.ok(!cart.intersectsTriangle(tri))
  }
})

test('The entry is open below the header, and each fixture faces the auditorium',()=>{
  const ray=new T.Raycaster()
  function cast(x,y,z,dx,dy,dz){
    ray.set(new T.Vector3(x,y,z),new T.Vector3(dx,dy,dz).normalize())
    return ray.intersectObject(hall)[0]
  }
  for(const offset of [-.64,0,.64]){
    for(const y of [.02,1.6,2.28])assert.equal(cast(2+offset,y,2-offset,-1,0,-1),undefined)
    assert.ok(cast(2+offset,3.12,2-offset,-1,0,-1))
  }
  const glow=hit=>hall.geometry.attributes.finish.getW(hit.face.a)
  for(const x of [2.7,4.93,7.16])for(const sign of [-1,1]){
    assert.equal(glow(cast(x,2.56,4.93,0,0,sign)),1)
  }
  const lens=cast(4.93,3.95,4.93,-1,0,0)
  assert.ok(Math.abs(lens.point.x-.35)<1e-5)
  assert.equal(glow(lens),1)
  for(const r of [1.25,2.75])assert.equal(glow(cast(4.93,1.6,4.93+r,0,1,0)),1)
})
