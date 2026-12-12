import {test} from 'node:test'
import assert from 'node:assert/strict'
import {aggregate,ironFinish} from '../src/street-grit.js'

test('pale rock sits above the asphalt binder and has a narrower reflection',()=>{
  const map=aggregate()
  const pixels=map.image.data
  assert.equal(pixels.byteLength,4*1024*1024)
  assert.equal(map.generateMipmaps,true)
  const stone={height:0,roughness:0,count:0}, binder={...stone}
  for(let i=0;i<pixels.length;i+=4){
    const sample=pixels[i+2]>205?stone:binder
    sample.height+=pixels[i]
    sample.roughness+=pixels[i+1]
    sample.count++
  }
  const fraction=stone.count/(stone.count+binder.count)
  assert.ok(fraction>.01 && fraction<.07,'stone coverage '+fraction)
  assert.ok(stone.height/stone.count>binder.height/binder.count+40)
  assert.ok(stone.roughness/stone.count<binder.roughness/binder.count-40)
})

test('running steel and the iron cover rim glint above the darker channels',()=>{
  for(const kind of ['rail','cover']){
    const {data,width,height}=ironFinish(kind).image
    assert.ok(data.byteLength<=256*256*4)
    const x=kind==='rail' ? .22 : .9
    const gap=kind==='rail' ? .5 : .865
    const offset=u=>4*(width*(height/2)+Math.round(u*width))
    const rim=offset(x), slot=offset(gap)
    assert.ok(data[rim+1]<data[slot+1],'roughness of '+kind)
    assert.ok(data[rim+2]>data[slot+2],'metalness of '+kind)
  }
})
