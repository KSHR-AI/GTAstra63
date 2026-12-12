import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {finishes} from '../src/cafe-material.js'
import {palomaSeats} from '../src/paloma-seats.js'

test('Paloma seats keep both banks outside the aisle and support all 24 sitting positions',()=>{
  const kit=cafeKit({solid:new T.MeshBasicMaterial(),glass:new T.MeshBasicMaterial({transparent:true})})
  palomaSeats(kit)
  const {children}=kit.finish()
  assert.equal(children.length,1)
  const [seats]=children,{geometry}=seats
  assert.equal(seats.material.transparent,false)
  assert.ok(geometry.index.count/3<=32000)
  const {position,normal,finish}=geometry.attributes
  const p=new T.Vector3()
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i)
    assert.ok(p.y>=0 && p.y<=1.15)
    assert.ok(p.x>=2.625 && p.x<=6.135)
    assert.ok(Math.abs(p.z-4.93)>=.75 && Math.abs(p.z-4.93)<=3.47)
    assert.ok(Math.abs(p.fromBufferAttribute(normal,i).length()-1)<1e-5)
  }
  const cast=new T.Raycaster(),{ray}=cast
  for(const x of [3.08,4.38,5.68])for(const z of [1.8,2.48,3.16,3.84,6.02,6.7,7.38,8.06]){
    ray.origin.set(x-.045,.545,z)
    ray.direction.set(0,-1,0)
    const [seat]=cast.intersectObject(seats)
    assert.ok(Math.abs(seat.point.y-.46)<.001)
    assert.equal(finish.array[4*seat.face.a+2],finishes.leather[2])
    ray.direction.set(-1,0,0)
    for(const [y,offset] of [[.545,.155],[1.04,.25]]){
      ray.origin.y=y
      const [back]=cast.intersectObject(seats)
      assert.ok(Math.abs(back.point.x-(x-offset))<.01)
      assert.equal(finish.array[4*back.face.a+2],finishes.leather[2])
    }
  }
})
