import {test} from 'node:test'
import assert from 'node:assert/strict'
import {aggregate,ironFinish} from '../src/street-grit.js'

const aggregateMap=aggregate()

test('pale rock sits above the asphalt binder and has a narrower reflection',()=>{
  const map=aggregateMap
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

test('road aggregate is reproducible and remains varied in the second mip level',()=>{
  const {data,width,height}=aggregateMap.image
  const texel=1/(width*aggregateMap.repeat.x)
  assert.ok(texel>.004 && texel<.0055,'millimetres per texel '+texel*1000)
  assert.equal(aggregateMap.repeat.x,aggregateMap.repeat.y)
  assert.deepEqual(data,aggregate().image.data)

  // A roughly two centimetre footprint is common when viewing the road
  // at a grazing angle. Check that both mineral and roughness differences
  // remain and that the surface stays predominantly dry.
  let polished=0,bright=0
  for(let y=0;y<height;y+=4) for(let x=0;x<width;x+=4){
    let roughness=0,stone=0
    for(let j=0;j<4;j++) for(let i=0;i<4;i++){
      const k=4*((y+j)*width+x+i)
      roughness+=data[k+1]
      stone+=data[k+2]
    }
    if(roughness<178*16)polished++
    if(stone>125*16)bright++
  }
  const samples=width*height/16
  for(const count of [polished,bright]){
    assert.ok(count/samples>.02 && count/samples<.13,'coverage '+count/samples)
  }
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

test('scoring follows the rail with oxidation concentrated outside wheel contact',()=>{
  const map=ironFinish('rail')
  const {width,height,data}=map.image
  assert.deepEqual(data,ironFinish('rail').image.data)
  let along=0,across=0,crown=0,lip=0,count=0
  for(let y=0;y<height;y++){
    for(let x=40;x<72;x++){
      const i=4*(y*width+x)
      const next=4*(((y+1)%height)*width+x)
      along+=Math.abs(data[i]-data[next])
      across+=Math.abs(data[i]-data[i+4])
      crown+=data[i+3]
      lip+=data[i+3-40*4]
      count++
    }
  }
  assert.ok(lip>crown*3 && lip>count*20)
  assert.ok(across>along*3 && along>count*2)
  // At walking height a few millimetres of steel fall into each pixel.
  // The wheel marks still need both dark and light patches after filtering.
  let dark=0,light=0
  for(let y=0;y<height;y+=4)for(let x=40;x<72;x+=4){
    let sum=0
    for(let j=0;j<4;j++)for(let k=0;k<4;k++)sum+=data[4*((y+j)*width+x+k)]
    if(sum<95*16)dark++
    if(sum>130*16)light++
  }
  assert.ok(Math.min(dark,light)>count/16*.05)
})
