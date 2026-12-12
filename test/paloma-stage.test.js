import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {palomaStage} from '../src/paloma-stage.js'

test('Paloma stage stays outside the entire film aperture in one opaque batch',()=>{
  const kit=cafeKit({solid:new T.MeshBasicMaterial(),glass:new T.MeshBasicMaterial({transparent:true})})
  palomaStage(kit)
  const {children}=kit.finish()
  assert.equal(children.length,1)
  const [{geometry,material}]=children
  assert.equal(material.transparent,false)
  assert.ok(geometry.index.count/3<14000)
  geometry.computeBoundingBox()
  const {min,max}=geometry.boundingBox
  assert.ok(min.x>=8.15 && min.y>=0 && min.z>.22)
  assert.ok(max.x<9.77 && max.y<=5.4 && max.z<9.64)
  const {position,normal}=geometry.attributes
  const p=new T.Vector3()
  for(let i=0;i<normal.count;i++)
    assert.ok(Math.abs(p.fromBufferAttribute(normal,i).length()-1)<1e-5)
  // Any view from within this rectangle stays inside it right up to the
  // screen. Check triangles too, including ones spanning opposite edges.
  const aperture=new T.Box3(new T.Vector3(8.15,.8,1.52),new T.Vector3(9.30,3.90,8.34))
  const tri=new T.Triangle(),idx=geometry.index.array
  for(let i=0;i<idx.length;i+=3){
    tri.setFromAttributeAndIndices(position,idx[i],idx[i+1],idx[i+2])
    assert.equal(aperture.intersectsTriangle(tri),false)
  }
})
