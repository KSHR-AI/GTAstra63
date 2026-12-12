import { test } from 'node:test'
import assert from 'node:assert/strict'
import { soak } from '../tools/soak.mjs'
import { cableStops } from '../src/cable-line.js'
import { obstaclesNear, resetObstacles } from '../src/obstacles.js'

test('headless district reaches the first platform with complete traffic and stationary parking', t => {
  t.after(resetObstacles)
  const original = globalThis.document
  for (const density of [1,2]) {
    const report = soak({seconds:20,density})
    assert.equal(globalThis.document, original)
    assert.equal(report.ticks,1200)
    assert.deepEqual(report.counts, density === 1
      ? {cars:83, parked:47, walkers:98}
      : {cars:137, parked:65, walkers:170})
    assert.ok(report.fixtures>1000)
    for (const stop of cableStops) assert.ok(obstaclesNear(-8.65,stop.z,.01).length, stop.name)
    assert.equal(report.arrivals['Russian Hill'],1)
    assert.equal(report.traffic.stationCalls,1)
    assert.ok(report.traffic.tramMetres>=46)
    assert.ok(report.longestWaits.tram.seconds>=5.5)
    assert.ok(report.longestWaits.walker.actor.startsWith('walker'))
    assert.ok(report.longestWaits.car.actor.startsWith('car'))
    assert.ok(report.traffic.crossings>0)
    assert.ok(report.traffic.wraps>0)
    assert.ok(report.clearanceM.movingParked.gap>=0)
    assert.ok(report.clearanceM.bothParked.gap>=0)
    assert.ok(report.memory[0].nodes>0)
    assert.equal(report.memory[0].nodes,report.memory.at(-1).nodes)
    assert.deepEqual(report.issues,{})
  }
})

test('invalid arguments cannot accidentally produce an empty success',()=>{
  for (const seconds of [0,-1,.5,Infinity,Number.MAX_SAFE_INTEGER]) assert.throws(()=>soak({seconds}))
  assert.throws(()=>soak({density:3}))
})
