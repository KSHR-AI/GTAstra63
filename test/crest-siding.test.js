import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {streetElevations} from '../src/victorianReflections.js'

test('reflected plaster retains the falloff below a cornice across both triangles',t=>{
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const texels=new Uint8ClampedArray(128*128*4).fill(255)
  globalThis.document={createElement:()=>({getContext:()=>({
    drawImage(){},getImageData(){return {data:texels}}
  })})}
  const geometry=new T.PlaneGeometry(16,12)
  const shadow=[.07,.08,.12],paint=[.9,.8,.7]
  geometry.setAttribute('color',new T.Float32BufferAttribute([...shadow,...shadow,...paint,...paint],3))
  const group={geometry,material:{map:{}}}
  const items=[new T.Matrix4().setPosition(0,52,40.4)]
  const {image:{data,width,height}}=streetElevations([{group,items}],new T.Vector3(1,0,0))
  const centre=height*7/8*width+width/2
  const sample=(x,y)=>data[4*(centre+x+y*width)]
  for(const y of [-14,0,14]) {
    assert.ok(Math.abs(sample(-34,y)-sample(34,y))<=1)
    assert.ok(sample(0,y-5)>sample(0,y))
    assert.ok(sample(0,y+5)<sample(0,y))
  }
})
