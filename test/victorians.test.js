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
    assert.ok((mesh.index.count+detail.index.count)/3<=7000)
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

test('the reflection bake places each frontage in its own street elevation',async t=>{
  const {streetElevations}=await import('../src/victorianReflections.js')
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined) delete globalThis.document
    else globalThis.document=previous
  })
  const texels=new Uint8ClampedArray(128*128*4).fill(255)
  globalThis.document={createElement:()=>({getContext:()=>({
    drawImage(){},getImageData(){return {data:texels}}
  })})}
  const geometry=victorian(1).mesh
  const group={geometry,material:{map:{}}}
  const items=[[-19.6,40.4,0],[19.6,79.6,Math.PI]].map(([x,z,angle])=>
    new T.Matrix4().makeRotationY(angle).setPosition(x,height(x,z),z))
  const map=streetElevations([{group,items}],new T.Vector3(-.57,.36,-.74).normalize())
  const {data,width,height:rows}=map.image
  const stride=width*rows
  for(let strip=0;strip<4;strip++) {
    const face=data.subarray(strip*stride,(strip+1)*stride)
    assert.ok(face.some((v,i)=>i%4===3 && v===255))
    assert.ok(face.some((v,i)=>i%4!==3 && v>0))
    assert.equal(face[3],0)
  }
})

test('plant cutouts belong to close trim and fit the single house atlas',()=>{
  const plant=(uv,i)=>uv.getX(i)>.25 && uv.getX(i)<.5 && uv.getY(i)>.5 && uv.getY(i)<.75
  for(const index of [0,1,3,4,5]) {
    const {mesh,detail}=victorian(index)
    const hasPlants=g=>{
      const uv=g.attributes.uv
      for(let k=0;k<uv.count;k++)if(plant(uv,k))return true
      return false
    }
    assert.equal(hasPlants(mesh),false)
    assert.equal(hasPlants(detail),true)
  }
})

test('street reflections track the atlas across both triangles of a wall',async t=>{
  const {streetElevations}=await import('../src/victorianReflections.js')
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const texels=new Uint8ClampedArray(128*128*4)
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    texels.set([2*x,2*y,90,255],(128*y+x)*4)
  }
  globalThis.document={createElement:()=>({getContext:()=>({
    drawImage(){},getImageData(){return {data:texels}}
  })})}
  const geometry=new T.PlaneGeometry(16,12)
  geometry.setAttribute('color',new T.Float32BufferAttribute(new Array(12).fill(1),3))
  const group={geometry,material:{map:{}}}
  const items=[new T.Matrix4().setPosition(0,52,40.4)]
  const {image:{data,width,height}}=streetElevations([{group,items}],new T.Vector3(0,0,1))
  // The -Z strip contains the facade facing +Z, centred 16m above the
  // bottom of the elevation. Increasing texture V points up the wall.
  const centre=(height*7/8*width+width/2)*4
  for(let step=-18;step<18;step+=9){
    const horizontal=centre+step*4,vertical=centre+step*4*width
    assert.ok(data[horizontal+36]>data[horizontal])
    assert.ok(data[vertical+36*width+1]<data[vertical+1])
    assert.equal(data[horizontal+3],255)
  }
})
