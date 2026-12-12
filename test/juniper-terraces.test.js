import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,Raycaster,Vector3} from 'three'
import {terraces} from '../src/juniper-terraces.js'
import {southWidth,southEnd} from '../src/south-ridge.js'

const chunks=[]
terraces(geometry=>chunks.push(new Mesh(geometry)))

test('the replacement backdrop stays outside Juniper and within its old buffer budget',()=>{
  let triangles=0,bytes=0
  for(const {geometry} of chunks){
    const {position,uv}=geometry.attributes
    for(let i=0;i<position.count;i++){
      assert.ok(position.getZ(i)>=southEnd||Math.abs(position.getX(i))>southWidth)
      if(uv.getX(i))assert.equal(uv.array[2*i]%2,1,'terrace bay decoded as a tree')
      assert.ok(uv.getX(i)<.0078,'background UV in the foreground atlas range')
    }
    triangles+=geometry.index.count/3
    // The merged Juniper batch uses 32-bit indices, even for small chunks.
    bytes+=4*geometry.index.count
    for(const attribute of Object.values(geometry.attributes))bytes+=attribute.array.byteLength
  }
  // Previous landscape beyond z=492 and 252 boxes, including caps and vents.
  const faces=2*42*(22+2*21)+252*12
  const vertices=23*43+2*22*42+252*24
  assert.ok(triangles<=faces)
  assert.ok(bytes<=vertices*40+faces*12)
})

test('the Waterworks and lower approach see glazed bays, uphill homes and a separate skyline',()=>{
  for(const eye of [new Vector3(-2,24,337),new Vector3(-2,24,407),new Vector3(-2,27,450)]){
    for(const [x,y,z] of [[-15,31,522],[15,31,522],[0,45,590],[-41,136,790]]){
      const ray=new Raycaster(eye,new Vector3(x,y,z).sub(eye).normalize())
      const hit=ray.intersectObjects(chunks)[0]
      assert.ok(hit&&Math.abs(hit.point.z-z)<5,`blocked sightline from ${eye.z} to ${x},${z}`)
      assert.ok(hit.uv.x>0,'plain wall in place of a windowed facade')
    }
  }
})
