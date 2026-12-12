import test from 'node:test'
import assert from 'node:assert/strict'
import {atDestination,directions,instruction,landmarks,sights,waypoint} from '../src/navigation.js'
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
  assert.equal(stop.text,'Exit and walk')
  assert.equal(stop.control,'KeyE')
  assert.equal(Math.round(stop.meters),70)
  assert.equal(instruction(guide({x:0,z:-272}),0,8).text,'Brake to exit')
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

test('straight travel keeps the next turn through Francisco in either lane, driving or walking',()=>{
  for(const driving of [true,false])for(const x of [-3.4,1.1]){
    const guide=directions(sights.find(s=>s.name==='Juniper Waterworks'),driving)
    let previous={x,z:-67},remaining=Infinity
    for(let z=-66;z<=-54;z++){
      const p={x,z},route=guide(p,previous)
      const cue=instruction(route,Math.PI)
      assert.equal(route.segments[0].name,'Hyde St')
      assert.equal(cue.text,'Juniper Street')
      assert.equal(cue.symbol,'↰')
      assert.ok(cue.meters<remaining&&cue.meters>478)
      remaining=cue.meters
      previous=p
    }
  }
})

test('Hyde drivers near either curb keep Juniper through Greenwich and still detect a real turn',()=>{
  const guide=directions(sights.find(s=>s.name==='Juniper Waterworks'),true)
  for(const x of [-7,-6.6,-6,-5.5,-5.1,5.1,5.5,6.6,7]){
    for(const crossing of [60,120]){
      let remaining=Infinity
      for(let z=crossing-9;z<=crossing+9;z++){
        const route=guide({x,z},{x,z:z-1})
        const cue=instruction(route,Math.PI)
        assert.equal(route.segments[0].name,'Hyde St')
        assert.equal(cue.text,'Juniper Street')
        assert.ok(cue.meters<remaining)
        remaining=cue.meters
      }
    }
    const side=guide({x,z:120},{x:x-Math.sign(x),z:120})
    assert.equal(side.segments[0].name,'Greenwich St')
    assert.equal(instruction(side,Math.sign(x)*Math.PI/2).text,'Turn around')
    assert.equal(instruction(guide({x,z:419},{x,z:418}),Math.PI).text,'Juniper Street')
    assert.equal(instruction(guide({x,z:421},{x,z:420}),Math.PI).text,'Turn around')
  }
})

test('curb guidance keeps the distance to a pin and still rejoins from off the road',()=>{
  const p={x:-6.6,z:74}
  const pin=directions(waypoint(crest),true)(p,{x:p.x,z:73})
  assert.equal(atDestination(pin,p),false)
  assert.ok(pin.distance>=6.6)
  const destination=sights.find(s=>s.name==='Juniper Waterworks')
  for(const [x,driving] of [[-8.5,true],[-6.6,false]]){
    const route=directions(destination,driving)({x,z:102},{x,z:101})
    assert.equal(route.segments[0].name,'Join route')
  }
})

test('an eastbound trip stays on Chestnut, but turning off course or missing a turn reroutes immediately',()=>{
  const east=directions(downtown,true)
  for(let x=-65;x<=-55;x++){
    const route=east({x,z:2},{x:x-1,z:2})
    assert.equal(route.segments[0].name,'Chestnut St')
    assert.equal(instruction(route,Math.PI/2).text,'Financial District')
  }
  const guide=directions(sights.find(s=>s.name==='Juniper Waterworks'),true)
  const wrong=guide({x:1.5,z:-58},{x:.5,z:-58})
  assert.equal(wrong.segments[0].name,'Francisco St')
  assert.equal(instruction(wrong,Math.PI/2).text,'Turn around')
  assert.equal(instruction(wrong,-Math.PI/2).text,'Hyde St')
  const missed=guide({x:1.1,z:421},{x:1.1,z:420})
  assert.equal(instruction(missed,Math.PI).text,'Turn around')
  assert.equal(instruction(guide({x:1.1,z:419},{x:1.1,z:418}),Math.PI).text,'Juniper Street')
})

test('the pier handoff follows the exit speed gate without suggesting Photo Mode',()=>{
  const guide=directions(pier,true)
  for(const z of [-269,-281]){
    const route=guide({x:1.1,z})
    for(const speed of [-4,-.05,.05,9]){
      assert.deepEqual(instruction(route,0,speed),{control:'Space',text:'Brake to exit',meters:route.distance})
    }
    for(const speed of [-.04,0,.04]){
      assert.deepEqual(instruction(route,0,speed),{control:'KeyE',text:'Exit and walk',meters:route.distance})
    }
    assert.equal(instruction(directions(pier,false)({x:1.1,z}),0).control,undefined)
  }
  assert.equal(instruction(guide({x:1.1,z:-220}),0,12).control,undefined)
})

test('the offered car must match the waypoint, even at the edge of interaction range',()=>{
  const estate={id:59,name:'Marina Estate',plate:'GFR636',x:-6.6,z:-279,walk:true}
  const p={x:-1.6,z:-279}
  const guide=directions(estate,false)
  assert.equal(atDestination(guide(p),p,true,59),true)
  assert.equal(atDestination(guide(p),p,false,59),false)
  assert.equal(atDestination(guide(p),p,true),false)
  const close={x:-3,z:-279}
  assert.equal(atDestination(guide(close),close,true,58),false)
  assert.equal(atDestination(guide(close),close,true,59),true)
})
