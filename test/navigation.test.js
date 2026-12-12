import test from 'node:test'
import assert from 'node:assert/strict'
import {directions,instruction,landmarks,waypoint} from '../src/navigation.js'
import {wall,windingCenter} from '../src/world.js'

const [crest,bends,gardens,market,pier,downtown,south]=landmarks

test('routes stay on unobstructed streets and only ask the driver to park once',()=>{
  for(const car of [true,false])for(const target of landmarks){
    const guide=directions(target,car)
    for(const start of landmarks){
      if(car&&[gardens,market,pier].includes(start))continue
      const {segments,distance}=guide(start)
      assert.ok(Number.isFinite(distance))
      if(start===target){
        assert.equal(distance,0)
        continue
      }
      assert.ok(distance>=Math.hypot(start.x-target.x,start.z-target.z)-.01)
      let previous=start,walk=false
      for(const {from,to,meters,walk:foot} of segments){
        assert.ok(Math.hypot(previous.x-from.x,previous.z-from.z)<.001)
        assert.ok(!(walk&&car&&!foot))
        walk ||= foot
        for(let i=0;i<=meters;i++){
          const x=from.x+(to.x-from.x)*i/meters
          const z=from.z+(to.z-from.z)*i/meters
          assert.equal(wall(x,z,car&&!foot?2.2:.4),false)
        }
        previous=to
      }
      assert.ok(Math.hypot(previous.x-target.x,previous.z-target.z)<.001)
    }
  }
})

test('a pier trip switches to walking at the seawall and keeps the return journey connected',()=>{
  const guide=directions(pier,true)
  const start=guide(crest)
  assert.equal(start.segments.find(seg=>seg.walk).from.z,-281)
  const stop=instruction(guide({x:0,z:-281}),0)
  assert.equal(stop.text,'Continue on foot')
  assert.equal(stop.symbol,'P')
  assert.equal(Math.round(stop.meters),70)
  assert.equal(instruction(guide({x:0,z:-272}),0).text,'Park and walk')
  const back= directions(crest,false)(pier)
  assert.equal(back.segments[0].walk,true)
  assert.equal(back.segments.at(-1).name,'Hyde St')
})

test('the active route adapts after a turn, a missed turn and a reversal',()=>{
  const guide=directions(bends,true)
  assert.equal(instruction(guide(crest),0).symbol,'↰')
  assert.equal(instruction(guide(crest),0).text,'Chestnut St')
  assert.equal(instruction(guide({x:-22,z:0}),-Math.PI/2).symbol,'↱')
  assert.equal(instruction(guide({x:-54,z:0}),-Math.PI/2).symbol,'↶')
  const onBend=guide({x:-30,z:-5})
  for(const {to} of onBend.segments)assert.equal(to.x,windingCenter(to.z))
  assert.equal(instruction(directions(south,true)(crest),0).symbol,'↶')
  assert.equal(instruction(directions(downtown,true)(crest),0).symbol,'↱')
})

test('custom waypoints snap to playable paths and route a partial block directly',()=>{
  const custom=waypoint({x:4,z:28})
  assert.deepEqual(custom,{x:0,z:28,name:'Hyde St'})
  const route=directions(custom,true)({x:1,z:35})
  assert.equal(route.segments.length,1)
  assert.ok(route.distance>7&&route.distance<8)
  assert.deepEqual(waypoint({x:-4,z:-395}),{name:'Hyde Street Pier',x:0,z:-364})
})
