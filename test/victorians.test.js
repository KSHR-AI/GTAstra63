import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {houses,victorian,contactShadows} from '../src/victorians.js'
import {height} from '../src/street-surface.js'

test('Victorian exteriors have valid triangles and atlas coordinates at both detail levels',()=>{
  const signatures=new Set()
  const pos=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  for(const i of houses.keys()) {
    const {mesh,detail}=victorian(i)
    signatures.add(mesh.boundingBox.max.y)
    for(const g of [mesh,detail]) {
      const {position,normal,color,uv}=g.attributes
      for(const attribute of [normal,uv,color]) assert.equal(attribute.count,position.count)
      assert.ok(uv.array.every(n=>n>=0 && n<=1))
      for(let j=0;j<position.count;j++) {
        assert.ok(Math.abs(pos.fromBufferAttribute(normal,j).length()-1)<1e-5)
        pos.fromBufferAttribute(position,j)
        // Occupied footprint at pedestrian height. The block collision
        // extends 5.6 metres from an outer plot centre towards the street.
        if(pos.y<2.5) assert.ok(Math.abs(pos.x)<=5.6 && Math.abs(pos.z)<=5.6)
      }
      const indices=g.index.array
      for(let k=0;k<indices.length;k+=3) {
        pos.fromBufferAttribute(position,indices[k])
        b.fromBufferAttribute(position,indices[k+1]).sub(pos)
        c.fromBufferAttribute(position,indices[k+2]).sub(pos)
        assert.ok(b.cross(c).lengthSq()>1e-14)
      }
    }
  }
  assert.equal(signatures.size,houses.length)
})

test('Sidewalk contact shadows follow both hill axes and face upward',()=>{
  const items=[new T.Matrix4().setPosition(19.6,0,40.4),new T.Matrix4().makeRotationY(-Math.PI/2).setPosition(19.6,0,30)]
  const shadows=contactShadows([{index:1,items}],height)
  const g=shadows.geometry
  g.computeVertexNormals()
  const {position,normal}=g.attributes
  for(let i=0;i<position.count;i++) {
    const expected=height(position.getX(i),position.getZ(i))+.157
    assert.ok(Math.abs(position.getY(i)-expected)<1e-5)
    assert.ok(normal.getY(i)>.9)
  }
  assert.equal(shadows.material.depthWrite,false)
  assert.equal(shadows.castShadow,false)
})
