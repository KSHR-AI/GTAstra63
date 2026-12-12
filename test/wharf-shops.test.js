import {test} from 'node:test'
import assert from 'node:assert/strict'
import {wharfShop,marketShed} from '../src/wharf-shops.js'

test('markets use only the five existing plots on each waterfront block',()=>{
  const types=new Set()
  for(let x=-270;x<=270;x+=60) {
    const block=new Set()
    for(const dx of [-10.4,0,10.4]) {
      const street=wharfShop(x+dx,-259.6)
      assert.ok(Number.isInteger(street))
      block.add(street)
      const bay=wharfShop(x+dx,-270)
      if(dx===0) assert.equal(bay,undefined)
      else {
        assert.ok(Number.isInteger(bay))
        block.add(bay)
      }
      for(const z of [-280.4,-210,-30,30,90]) assert.equal(wharfShop(x+dx,z),undefined)
    }
    assert.equal(block.size,5)
    for(const i of block) types.add(i)
  }
  assert.equal(types.size,6)
})

test('market stalls, awnings and roof overhangs stay inside the lot',()=>{
  for(let i=0;i<6;i++) {
    const {mesh,detail}=marketShed(i)
    for(const g of [mesh,detail]) {
      const {position,normal,uv}=g.attributes
      assert.equal(position.count,normal.count)
      assert.equal(position.count,uv.count)
      assert.ok(uv.array.every(n=>n>=0 && n<=1))
      for(let k=0;k<position.count;k++) {
        assert.ok(Math.abs(position.getX(k))<=5.2)
        assert.ok(Math.abs(position.getZ(k))<=5.2)
        assert.ok(Math.abs(Math.hypot(normal.getX(k),normal.getY(k),normal.getZ(k))-1)<1e-5)
        // Textured metal roof panels are visible when looking downhill.
        if(uv.getX(k)>.505 && uv.getY(k)>.251 && uv.getY(k)<.5) assert.ok(normal.getY(k)>0)
      }
    }
  }
})
