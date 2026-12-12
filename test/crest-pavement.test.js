import {test} from 'node:test'
import assert from 'node:assert/strict'
import {aggregate,ironFinish} from '../src/street-grit.js'

test('exposed aggregate has coherent mineral colours that survive mip filtering',()=>{
  const {data,width,height}=aggregate().image
  // At the first mip each sample covers roughly one centimetre of road.
  // A random per-pixel tint would disappear from most of the pale faces.
  for(const span of [1,2]){
    let pale=0,ochre=0,slate=0
    for(let y=0;y<height;y+=span)for(let x=0;x<width;x+=span){
      let mineral=0,hue=0
      for(let j=0;j<span;j++)for(let i=0;i<span;i++){
        const index=4*((y+j)*width+x+i)
        mineral+=data[index+2]
        hue+=data[index+3]
      }
      const area=span*span
      if(mineral<=(span===1?205:146)*area)continue
      pale++
      if(hue>202*area)ochre++
      if(hue<55*area)slate++
    }
    assert.ok(pale>width*height*.02/(span*span))
    for(const count of [ochre,slate]){
      assert.ok(count>pale*.035 && count<pale*.2,'tinted fraction '+count/pale)
    }
  }
})

test('service lid highlights follow the rotated raised lattice between recesses',()=>{
  const {data,width,height}=ironFinish('cover').image
  const c=Math.cos(.3),s=Math.sin(.3)
  function roughness(x,y){
    const u=Math.round((width-1)/2+c*x-s*y)
    const v=Math.round((height-1)/2-s*x-c*y)
    return data[4*(u+v*width)+1]
  }
  let total=0
  // Compare the centre of each square to the two neighbouring rib faces,
  // excluding the intersections and the smooth ring around the outside.
  for(let x=-45;x<50;x+=10)for(let y=-45;y<50;y+=10){
    total+=roughness(x,y)-.5*(roughness(x-5,y)+roughness(x,y-5))
  }
  assert.ok(total/100>50)
})
