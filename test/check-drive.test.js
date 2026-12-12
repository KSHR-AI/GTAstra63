import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createDrive } from '../src/replay.js'
import { frameStats } from '../src/performance.js'
import { checkDrive } from '../tools/check-drive.mjs'

// In-memory fixtures exercise classification only. These are not device captures.
function fixture(quality = 'max', ms = 16.7) {
  const [width, height] = quality === 'air' ? [1280, 720] : [1920, 1080]
  const intervalsMs = Array(Math.round(60000 / ms)).fill(ms)
  const inputs = [], poses = [], keys = new Set(), drive = createDrive()
  for (let i = 0; i < 3600; i++) {
    drive(i, keys, () => {})
    if (inputs.at(-1)?.keys.join() !== [...keys].sort().join()) inputs.push({step: i, keys: [...keys].sort()})
    const step = i + 1
    if (step !== 1 && step % 6) continue
    const mode = step <= 30 ? 'walk' : step < 140 ? 'enter' : step <= 2430 ? 'drive' : step < 2530 ? 'exit' : 'walk'
    const z = step < 200 ? 74 : step < 310 ? 88 : step < 2330 ? 60 : step < 3000 ? -278 : -356
    const position = [0, 1, z]
    poses.push({
      step, mode, position, visible: true, speed: z === 88 ? -8 : z === -278 ? 0 : 11,
      camera: { position, yaw: step > 3220 && step < 3330 ? 3.14 : 0 },
      vehicle: mode === 'walk' ? null : { id: 0, gaps: [-.03, 0, 0, .018], steering: step < 240 ? -.2 : .2 }
    })
  }
  return {
    schema: 1, route: 'drive', smoke: false, accelerated: false, steps: 3600, stepHz: 60, seconds: 60,
    actors: 1, trafficSeed: 630, quality, width, height, settings: [{quality, width, height}],
    build: 'a0b1c2d3e4f56789', warnings: [], collisions: {count: 0}, droppedEvents: 0, poses, inputs,
    device: {userAgent: 'Mozilla/5.0 (Macintosh)', renderer: 'Apple GPU'},
    notes: {machine: 'M5 ' + quality + ' 32 GB', display: '60 Hz', power: 'Battery', software: 'Safari'},
    timingSource: 'requestAnimationFrame', intervalsMs, ...frameStats(intervalsMs),
    elapsedMs: intervalsMs.length * ms, frameSteps: intervalsMs.map((_,i) => Math.ceil(3600 * (i+1) / intervalsMs.length))
  }
}

test('use raw intervals and each preset budget, including the 3 cm boundary', () => {
  for (const quality of ['air','max']) {
    const report = fixture(quality, quality === 'air' ? 33.3 : 16.7)
    const result = checkDrive(report)
    assert.equal(result.status, 'PASS')
    assert.equal(result.maxTireGapM, .03)
    const slow = fixture(quality, 75)
    slow.reference = {fps: 1, p95ms: 100, p99ms: 100}
    assert.equal(checkDrive(slow).status, 'FAIL')
    slow.p95ms = 1
    assert.equal(checkDrive(slow).status, 'INCOMPLETE')
  }
})

test('catch skipped controls, bad contact, missed stops and dropped events', () => {
  const report = fixture()
  report.inputs.splice(3, 1)
  report.droppedEvents = 1
  report.poses.find(p => p.mode === 'drive').vehicle.gaps[2] = -.031
  for (const p of report.poses) if (p.speed === 0) p.speed = 9
  const result = checkDrive(report)
  assert.equal(result.status, 'FAIL')
  assert.equal(result.failures.length, 4)
  assert.equal(result.maxTireGapM, .031)
})

test('reject incomplete pose, contact, timing and device data', () => {
  for (const damage of [r => r.poses.splice(60, 1), r => r.poses[60].vehicle.gaps.pop(),
    r => r.frameSteps.pop(), r => r.intervalsMs[0] = null, r => delete r.notes.power, r => r.schema = 2]) {
    const report = fixture()
    damage(report)
    assert.equal(checkDrive(report).status, 'INCOMPLETE')
  }
})

test('smoke, software, headless, stress and synthetic checks cannot pass as hardware', () => {
  for (const change of [{synthetic: true}, {accelerated: true}, {actors: 2}, {smoke: true},
    {device: {renderer: 'ANGLE (Google, Vulkan SwiftShader)', userAgent: 'Macintosh'}},
    {device: {renderer: 'Apple GPU', userAgent: 'Macintosh HeadlessChrome'}}]) {
    const result = checkDrive({...fixture(), ...change})
    assert.equal(result.status, 'DIAGNOSTIC')
  }
})

test('the CLI surfaces malformed files without treating them as failed benchmarks', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/check-drive.mjs', import.meta.url)),
    fileURLToPath(import.meta.url)], {encoding: 'utf8'})
  assert.equal(run.status, 2)
  assert.equal(JSON.parse(run.stdout).status, 'INCOMPLETE')
})

test('compare each key and reject unknown control fields in exported JSON',()=>{
  for(const change of [e=>e.keys=[e.keys.join(',')],e=>e.extra=true,e=>e.step=1]){
    const report=fixture()
    change(report.inputs[0])
    assert.equal(checkDrive(report).status,'FAIL')
  }
})
