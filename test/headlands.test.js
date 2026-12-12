import assert from 'node:assert/strict'
import test from 'node:test'
import {headlands} from '../src/headlands.js'

test('the coastal mesh keeps terraced houses seated on terrain within the original draw budget',()=>{
  const foundations=[]
  const key=(x,y,z)=>[x,y,z].map(Math.fround).join(',')
  const land=headlands((x,y,z,w,h,d)=>{
    // Cottage walls rise from seven metres of downhill foundation.
    if(w>=6&&d>=6&&h>10)foundations.push(key(x,y-h/2+7,z))
  })
  assert.equal(land.groups.length,0)
  assert.ok(land.index.array instanceof Uint16Array)
  assert.ok(land.index.count/3<=64456)
  const p=land.attributes.position,ground=new Set()
  for(let i=0;i<p.count;i++)ground.add(key(p.getX(i),p.getY(i),p.getZ(i)))
  assert.ok(foundations.length>70)
  for(const point of foundations)assert.ok(ground.has(point))
})

test('steep faces cluster on the foreshore below the wooded and dry slopes east of the bridge',()=>{
  const {position:p,normal:n,color:c}=headlands(()=>{}).attributes
  // Count six-metre patches so a single dense outcrop cannot satisfy the test.
  const cliffs=new Set(),trees=new Set(),grass=new Set(),spikes=new Set()
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(x<70||x>205||z< -735||z> -530)continue
    const patch=Math.floor(x/6)+','+Math.floor(z/6)
    if(y> -1&&y<9&&z> -612&&n.getY(i)<.6)cliffs.add(patch)
    if(y>10&&n.getY(i)<.48)spikes.add(patch)
    if(y<=10||n.getY(i)<.82)continue
    if(c.getY(i)-c.getX(i)>.02)trees.add(patch)
    if(c.getX(i)-c.getY(i)>.06)grass.add(patch)
  }
  assert.ok(cliffs.size>50&&spikes.size<20)
  assert.ok(trees.size>200&&grass.size>55)
})
