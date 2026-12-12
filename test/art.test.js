import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { inspect, specifications } from '../tools/validate-art.mjs'
import { axle, track, radius, hinge, doorFront } from '../src/car-model.js'

const run = promisify(execFile)
const tool = (name, dir) => run(process.execPath,
  [fileURLToPath(new URL('../tools/' + name + '-art.mjs', import.meta.url)), dir])

test('art exchange preserves the coupe rig, house datum and source fingerprints', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'astra-art-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  await tool('export', dir)
  await tool('validate', dir)
  const {coupe, victorian825} = JSON.parse(await readFile(join(dir, 'art.json'), 'utf8'))
  assert.equal(coupe.units, 'metres')
  assert.ok(Math.abs(coupe.bounds.min[1]) < 1e-5)
  assert.deepEqual(coupe.pivots.Left_door, [-hinge, 0, doorFront])
  assert.deepEqual(coupe.pivots.Right_door, [hinge, 0, doorFront])
  for (const corner of ['FL', 'FR', 'RL', 'RR']) {
    const [x,y,z] = coupe.pivots['Wheel_' + corner]
    assert.ok(Math.abs(x - (corner[1] === 'L' ? -track : track)) < 1e-5)
    assert.ok(Math.abs(y - radius) < 1e-5)
    assert.ok(Math.abs(z - (corner[0] === 'F' ? -axle : axle)) < 1e-5)
  }
  assert.equal(victorian825.bounds.min[1], -5)
  assert.ok(victorian825.bounds.max[1] > 14)
  assert.deepEqual(victorian825.pivots, {Shell: [0,0,0], Trim: [0,0,0]})

  const path = join(dir, 'coupe.glb')
  const data = await readFile(path)
  await assert.rejects(inspect('coupe', data.subarray(0,-4)), /Invalid GLB length/)
  await writeFile(join(dir, 'art.json'), JSON.stringify({coupe: {...coupe, sha256: ''}, victorian825}))
  await assert.rejects(tool('validate', dir), /Manifest mismatch/)
})

test('art exchange rejects oversize geometry before loading it', async () => {
  for (const [name, spec] of Object.entries(specifications)) {
    await assert.rejects(inspect(name, Buffer.alloc(spec.budget.bytes + 1)), /byte budget/)
  }
})
