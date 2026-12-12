import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cafeKit} from '../src/cafe-kit.js'
import {cafeSeating} from '../src/cafe-seating.js'
import {finishes} from '../src/cafe-material.js'

test('Sunset Coffee seating fits both reserved rows in one opaque batch',()=>{
  const kit=cafeKit()
  cafeSeating(kit)
  const {children}=kit.finish()
  assert.equal(children.length,1)
  const [{geometry,material}]=children
  assert.equal(material.transparent,false)
  assert.ok(geometry.index.count/3<36000)
  const {position,normal,finish}=geometry.attributes
  const stations=new Set()
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    assert.ok(Math.abs(x)>=2.35 && Math.abs(x)<=4.82)
    assert.ok(y>=0 && y<=3.75 && z<=-.21 && z>=-4.28)
    assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-5)
    if(finish.array[4*i+2]===finishes.marble[2] && normal.getY(i)>.99){
      assert.ok(Math.abs(y-.754)<.002)
      stations.add(Math.sign(x)+','+(z< -2.6))
    }
  }
  assert.equal(stations.size,4)
  // A shared batch should never introduce faces across the central aisle.
  const indices=geometry.index.array
  for(let i=0;i<indices.length;i+=3){
    const x=position.getX(indices[i])
    assert.ok(x*position.getX(indices[i+1])>0 && x*position.getX(indices[i+2])>0)
  }
})
