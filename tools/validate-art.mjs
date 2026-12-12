import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

function vehicleSpec(recipe, extra=[], triangles=25000) {
  return {
    sources: ['src/car.js', 'src/car-model.js', 'src/driving.js', 'src/vehicle-motion.js',
      'tools/export-art.mjs', ...extra],
    recipe,
    pivot: 'Road level between axles, nose -Z',
    pivots: ['Cabin', 'Left_door', 'Right_door', 'Steering_wheel',
      'Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'],
    clips: {Left_door:1.35, Right_door:1.35, Pull_away:4},
    budget: {bytes: 1500000, triangles, materials: 24}
  }
}

export const specifications = {
  coupe: vehicleSpec('car(0xf0a222, 0, 0) near level'),
  estate: vehicleSpec('car(0x245552, 2, 59) near level', ['src/wagon-detail.js']),
  cabrillo: vehicleSpec('car(0x119896, 3, 78) near level', [
    'src/roadster-line.js', 'src/roadster-cabin.js', 'src/roadster-deck.js',
    'src/roadster-fascia.js', 'src/roadster-wheel.js'
  ],27000),
  victorian825: {
    sources: ['src/victorians.js', 'src/victorianPaint.js'],
    recipe: 'victorian(0) shell and close detail',
    pivot: 'Plot centre at sidewalk datum, frontage +Z',
    pivots: ['Shell', 'Trim'],
    budget: {bytes: 800000, triangles: 7000, materials: 1}
  }
}

function sha256(data) {
  return createHash('sha256').update(data).digest('hex')
}

export async function provenance({sources, recipe, pivot}) {
  const sourceSHA256 = {}
  for (const file of sources) {
    sourceSHA256[file] = sha256(await readFile(new URL('../' + file, import.meta.url)))
  }
  return {
    origin: 'Grand Theft Astra 6.3 procedural geometry',
    units: 'metres', up: '+Y', pivotDescription: pivot, recipe, sourceSHA256
  }
}

export async function inspect(name, data) {
  const spec = specifications[name]
  assert.ok(data.length <= spec.budget.bytes, name + ' exceeds byte budget')
  assert.equal(data.toString('ascii', 0, 4), 'glTF')
  assert.equal(data.readUInt32LE(4), 2)
  assert.equal(data.readUInt32LE(8), data.length, 'Invalid GLB length')
  const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
  assert.ok(json.buffers.length === 1 && !json.buffers[0].uri && !json.images, 'Expected embedded geometry only')
  assert.ok(json.materials.length <= spec.budget.materials, name + ' exceeds material budget')
  const {scene,animations} = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
  const root = scene.getObjectByName(name)
  const source = await provenance(spec)
  for (const [key, value] of Object.entries(source)) assert.deepEqual(root.userData[key], value, key)
  const pivots = {}
  scene.updateMatrixWorld()
  for (const id of spec.pivots) {
    const node = root.getObjectByName(id)
    assert.ok(node, 'Missing pivot ' + id)
    pivots[id] = node.getWorldPosition(new Vector3()).toArray()
  }
  const clips = {}
  for (const clip of animations) {
    assert.ok(Object.hasOwn(spec.clips ?? {},clip.name) && !Object.hasOwn(clips,clip.name))
    const seconds = spec.clips[clip.name]
    assert.ok(clip.validate() && Math.abs(clip.duration-seconds)<1e-5)
    const expected = new Set(clip.name==='Pull_away' ?
      [name+'.position',name+'.quaternion','Cabin.position','Cabin.quaternion','Steering_wheel.quaternion',
        ...['FL','FR','RL','RR'].map(id=>'Wheel_'+id+'.quaternion')] :
      [clip.name+'.quaternion'])
    for (const track of clip.tracks) {
      assert.ok(expected.delete(track.name),'Unexpected animation track '+track.name)
      assert.ok(track.values.every(Number.isFinite))
      assert.equal(track.times.length,seconds*60+1)
      assert.ok(track.times.every((v,i)=>Math.abs(v-i/60)<1e-5))
    }
    assert.equal(expected.size,0,'Missing animation tracks')
    clips[clip.name] = seconds
  }
  assert.deepEqual(clips,spec.clips ?? {})
  let triangles = 0
  root.traverse(object => {
    if (!object.isMesh) return
    const {attributes, index} = object.geometry
    const {position, normal, color, uv} = attributes
    assert.ok(index && index.count > 0 && index.count % 3 === 0)
    assert.ok(index.array.every(i => i < position.count), 'Invalid vertex index')
    assert.ok(normal && (color || object.material.transparent))
    if (name === 'victorian825') assert.ok(uv)
    for (const attribute of Object.values(attributes)) {
      assert.equal(attribute.count, position.count)
      assert.ok(attribute.array.every(Number.isFinite), 'Non-finite vertex attribute')
    }
    triangles += index.count / 3
  })
  assert.ok(triangles > 0 && triangles <= spec.budget.triangles, name + ' exceeds triangle budget')
  const box = new Box3().setFromObject(root, true)
  assert.ok(!box.isEmpty())
  return {...source, pivots, clips, bounds: {min: box.min.toArray(), max: box.max.toArray()},
    triangles, materials: json.materials.length, bytes: data.length, sha256: sha256(data)}
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const directory = process.argv[2]
  if (!directory) throw new Error('Usage: node tools/validate-art.mjs OUTPUT_DIRECTORY')
  const expected = JSON.parse(await readFile(join(directory, 'art.json'), 'utf8'))
  for (const name of Object.keys(specifications)) {
    const actual = await inspect(name, await readFile(join(directory, name + '.glb')))
    assert.deepEqual(actual, expected[name], 'Manifest mismatch for ' + name)
    console.log(name, 'verified', actual.sha256)
  }
}
