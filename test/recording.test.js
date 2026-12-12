import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera } from 'three'
import { createRecorder, createTrace, trafficSeed } from '../src/recording.js'
import { frameStats, sustainedStats } from '../src/performance.js'
import { pose } from '../src/driving.js'

test('ordinary play never initializes a recorder', () => {
  assert.equal(createRecorder({}), null)
  assert.equal(trafficSeed >>> 0, trafficSeed)
})

test('callback percentiles use nearest rank and preserve chronological samples', () => {
  const ms = Array.from({length: 100}, (_, i) => 100 - i)
  assert.deepEqual(frameStats(ms), {
    frames: 100, medianMs: 50, medianFps: 20, p95ms: 95, p99ms: 99, worstMs: 100, stallsOver100ms: 0
  })
  assert.equal(ms[0], 100)
  assert.equal(frameStats([16, 17, 101]).stallsOver100ms, 1)
  assert.equal(frameStats([]).medianFps, null)
})

test('sustained comparison skips warmup and uses wall time instead of frame count', () => {
  const warmup = Array(1000).fill(60), first = Array(15000).fill(20), last = Array(12000).fill(25)
  assert.equal(sustainedStats([...warmup, ...first]), null)
  const result = sustainedStats([...warmup, ...first, ...last])
  assert.equal(result.warmed.frames, first.length)
  assert.equal(result.final.frames, last.length)
  assert.equal(result.medianIntervalChangePct, 25)
})

const state = { speed: 0, steering: 0, pitch: .1, yaw: 0 }
function run(seconds, ticksPerFrame) {
  const player = new Group(), keys = new Set(), presses = []
  const session = createTrace({player, camera: new PerspectiveCamera(), cars: [], seconds, scripted: true})
  while (!session.done) {
    keys.clear()
    for (let i = 0; i < ticksPerFrame && !session.done; i++) {
      session.beforeStep(keys, () => presses.push(session.trace.steps))
      session.afterStep(state)
    }
  }
  return { trace: session.trace, presses }
}
test('drive presses interact once per transfer, independent of display cadence', () => {
  const normal = run(60, 1)
  assert.deepEqual(run(60, 37), normal)
  const { trace, presses } = normal
  assert.equal(trace.steps, 3600)
  assert.equal(trace.poses.at(-1).step, 3600)
  assert.equal(presses.length, 2)
  assert.ok(trace.inputs.some(e => e.keys.includes('Space') && e.step > presses[0] && e.step < presses[1]))
  const smoke = run(8, 60)
  assert.equal(smoke.trace.steps, 480)
  assert.deepEqual(smoke.trace.inputs, trace.inputs.filter(e => e.step < 480))
  assert.deepEqual(smoke.presses, [presses[0]])
  assert.ok(smoke.trace.inputs.some(e => e.keys.includes('Space')))
})

test('record taps, camera deltas and gamepad changes while filtering unrelated keys', () => {
  const session = createTrace({player: new Group(), camera: new PerspectiveCamera(), cars: [], seconds: 8})
  session.input('KeyE', true)
  session.input('KeyE', false)
  session.input('KeyJ', true)
  session.look(-10, 5)
  const pad = { x: .5, jump: false }
  for (const sample of [pad, pad, null]) {
    session.beforeStep(new Set(['KeyW', 'KeyJ']), null, sample)
    session.afterStep(state)
  }
  assert.deepEqual(session.trace.inputs, [{step: 0, keys: ['KeyW']}])
  assert.deepEqual(session.trace.events, [
    {step: 0, code: 'KeyE', down: true}, {step: 0, code: 'KeyE', down: false},
    {step: 0, dx: -10, dy: 5}, {step: 0, pad}, {step: 2, pad: null}
  ])
})

test('pose samples keep the seated driver in world space and measure tire gaps on the hill', () => {
  const obj = new Group(), player = new Group(), camera = new PerspectiveCamera()
  const ride = { obj, a: 0, p: obj.position.set(1.1, 0, 50) }
  obj.userData.contact = (...values) => { obj.userData.wheelHeights = new Float32Array(values) }
  pose(ride)
  const session = createTrace({player, camera, cars: [ride], seconds: 60})
  obj.add(player)
  session.collision('car')
  session.afterStep({...state, ride})
  const sample = session.trace.poses[0]
  assert.deepEqual(sample.player, sample.vehicle.position)
  assert.equal(sample.vehicle.id, 0)
  assert.equal(sample.vehicle.gaps.length, 4)
  assert.ok(sample.vehicle.gaps.every(gap => Math.abs(gap) <= .03))
  assert.deepEqual(session.trace.collisions.samples, [{step: 0, type: 'car'}])
  assert.deepEqual(JSON.parse(JSON.stringify(session.trace)), session.trace)
})

test('camera replay and tour modes take precedence over a live recording request', async t => {
  t.after(() => {
    delete globalThis.location
    delete globalThis.window
  })
  globalThis.location = { search: '?replay=hill&smoke&stress=2&record' }
  globalThis.window = {}
  const hill = await import('../src/replay.js?camera-test')
  assert.equal(hill.recording, false)
  assert.equal(hill.drive, false)
  const camera = new PerspectiveCamera()
  for (const time of [0, 20, 8000]) {
    hill.replayView(time, camera, () => 0, { quality: 'max', width: 1920, height: 1080 })
  }
  const { route, seconds, actors, quality, width, height, frames } = window.astraReport
  assert.deepEqual([route, seconds, actors, quality, width, height, frames], ['hill', 8, 2, 'max', 1920, 1080, 2])
  globalThis.location.search = '?tour&record&replay=drive'
  const tour = await import('../src/replay.js?tour-test')
  assert.equal(tour.recording, false)
  assert.equal(tour.drive, false)
})
