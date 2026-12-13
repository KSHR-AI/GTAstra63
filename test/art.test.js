import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { AnimationMixer, LoopOnce, Quaternion } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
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
  const {coupe, estate, cabrillo, victorian825} = JSON.parse(await readFile(join(dir, 'art.json'), 'utf8'))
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
  assert.deepEqual(estate.pivots,coupe.pivots)
  assert.ok(estate.sourceSHA256['src/wagon-detail.js'])
  assert.notEqual(estate.sha256,coupe.sha256)
  assert.deepEqual(cabrillo.pivots,coupe.pivots)
  assert.ok(cabrillo.sourceSHA256['src/roadster-cabin.js'])
  assert.ok(cabrillo.bounds.max[1]<coupe.bounds.max[1])

  const path = join(dir, 'coupe.glb')
  const data = await readFile(path)
  await assert.rejects(inspect('coupe', data.subarray(0,-4)), /Invalid GLB length/)
  await writeFile(join(dir, 'art.json'), JSON.stringify({coupe: {...coupe, sha256: ''}, victorian825}))
  await assert.rejects(tool('validate', dir), /Manifest mismatch/)
})

test('each GLB vehicle plays independent hinged doors and a continuous pull-away', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'astra-motion-'))
  t.after(() => rm(dir, {recursive:true, force:true}))
  await tool('export',dir)
  const distance=[]
  for(const name of ['coupe','estate','cabrillo']){
    const data=await readFile(join(dir,name+'.glb'))
    const {scene,animations}=await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
    const mixer=new AnimationMixer(scene)
    const node=id=>scene.getObjectByName(id)
    const play=label=>{
      const action=mixer.clipAction(animations.find(c=>c.name===label))
      action.clampWhenFinished=true
      action.setLoop(LoopOnce,1).play()
    }
    for(const [panel,sign,other] of [['Left_door',-1,'Right_door'],['Right_door',1,'Left_door']]){
      play(panel)
      mixer.update(.62)
      assert.ok(Math.abs(node(panel).rotation.y-1.12*sign)<1e-5)
      assert.equal(node(other).rotation.y,0)
      mixer.update(.75)
      assert.ok(Math.abs(node(panel).rotation.y)<1e-5)
      mixer.stopAllAction()
    }
    play('Pull_away')
    const wheel=node('Wheel_RR'),previous=new Quaternion()
    let metres=0,travel=0,maxSteer=0
    for(let i=0;i<240;i++){
      previous.copy(wheel.quaternion)
      const start=node(name).position.clone()
      mixer.update(1/60)
      metres+=start.distanceTo(node(name).position)
      // GLB rotations are float32. Even identical stationary keys slightly
      // below unit length give a nonzero angle unless both inputs are unit.
      assert.ok(Math.abs(wheel.quaternion.length()-1)<1e-6)
      travel+=radius*previous.normalize().angleTo(wheel.quaternion.clone().normalize())
      maxSteer=Math.max(maxSteer,Math.abs(node('Steering_wheel').rotation.z))
    }
    assert.ok(maxSteer>.32)
    assert.ok(metres>10 && Math.abs(metres-travel)<.003)
    distance.push(metres)
  }
  assert.ok(distance[0]>distance[1])
  assert.ok(distance[2]>distance[0])
})

test('art exchange rejects oversize geometry before loading it', async () => {
  for (const [name, spec] of Object.entries(specifications)) {
    await assert.rejects(inspect(name, Buffer.alloc(spec.budget.bytes + 1)), /byte budget/)
  }
})
