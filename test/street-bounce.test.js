import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from 'three'
import {buildingDepth} from '../src/district-light.js'
import {streetShade} from '../src/street-shade.js'
import {height} from '../src/street-surface.js'

const ground=height(0,0)
const walls=[new Box3(new Vector3(0,ground-4,-6),new Vector3(10,ground+14,6))]
const day=new Vector3(-.8,.55,-.22).normalize()
const low=new Vector3(.95,.14,-.18).normalize()
const {image}=streetShade(walls,buildingDepth(walls,day,low))

// Decode exactly at a four-metre cell centre in one of the four panels.
function probe(x,z,evening=false,upper=false){
  const col=(x+318)/4+(upper?160:0)+(evening?320:0)
  const row=832+(z+318)/4
  const i=(row*image.width+col)*4
  const [flux,east,south,pavement]=image.data.subarray(i,i+4)
  return {flux,east:east-128,south:south-128,pavement}
}

test('both sun angles and receiver heights share the sky map without altering elevation or coverage',()=>{
  const base=streetShade(walls).image.data
  assert.deepEqual([image.width,image.height],[640,1040])
  assert.equal(image.data.byteLength,4*640*1040)
  assert.deepEqual(image.data.subarray(0,base.length),base)
})

test('the incoming direction points to the illuminated face on each side of the block',()=>{
  for(const upper of [false,true]){
    const west=probe(-10,2,false,upper),east=probe(18,2,true,upper)
    assert.ok(west.flux>0 && west.east>0)
    assert.ok(east.flux>0 && east.east<0)
    assert.ok(probe(10,-14,false,upper).south>0)
    assert.ok(probe(-6,2,false,upper).flux>west.flux)
    assert.equal(probe(66,2,false,upper).flux,0)
    assert.ok(west.pavement>east.pavement && east.pavement>0)
  }
  assert.ok(probe(-6,2,false,true).flux>probe(-6,2).flux)
})

test('a solid wall blocks the opposite pavement and does not radiate into itself',()=>{
  const dark={flux:0,east:0,south:0,pavement:0}
  for(const upper of [false,true]){
    assert.deepEqual(probe(18,2,false,upper),dark)
    assert.deepEqual(probe(-10,2,true,upper),dark)
    for(const evening of [true,false])assert.deepEqual(probe(2,2,evening,upper),dark)
  }
})
