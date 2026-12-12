import test from 'node:test'
import assert from 'node:assert/strict'
import {Color} from 'three'
import {peninsula} from '../src/peninsula.js'

function skyline(){
  let seed=870534708,samples=0
  function random(){
    samples++
    seed=Math.imul(seed,1664525)+1013904223>>>0
    return seed/4294967296
  }
  const boxes=[]
  peninsula((...box)=>boxes.push(box),random)
  return {seed,samples,boxes}
}

test('the peninsula preserves the harbor stream and reduces both instancing budgets',()=>{
  const {seed,samples,boxes}=skyline()
  assert.equal(samples,4*102)
  assert.equal(seed,2113449772)
  assert.deepEqual(boxes,skyline().boxes)
  assert.ok(boxes.length<=2321*.9)
  assert.ok(boxes.filter(([, , ,w,h])=>w>=3&&h>=4).length<=204)
})

test('street widths and both landmark sites remain clear around the new towers',()=>{
  const lots=new Set(),heights=new Set(),glass=new Set()
  for(const [x,y,z,w,h,d,color] of skyline().boxes){
    assert.ok([x,y,z,w,h,d].every(Number.isFinite))
    assert.ok(w>0 && h>0 && d>0)
    const row=Math.round((x-378)/51),j=Math.round(z/50)
    assert.ok(row>=0 && row<8 && Math.abs(j)<=6)
    assert.ok(Math.abs(x-378-row*51)+w/2<=20.45)
    assert.ok(Math.abs(z-j*50)+d/2<=16.725)
    assert.ok(!(row===1 && j===-3 || row===2 && j===2))
    assert.ok(y+h*.5<180)
    if(y-h*.5<=2.5)lots.add(row+','+j)
    const {r,b}=new Color(color)
    if(b>1.54*r){
      // The BAYSIDE material lights the office interiors in 4.5 m cells.
      assert.ok(h<4 && y-h*.5>3)
      heights.add(h)
      glass.add(color)
    }
  }
  assert.equal(lots.size,102)
  assert.ok(heights.size>=4)
  assert.ok(glass.size>=8)
})
