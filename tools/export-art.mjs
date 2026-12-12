// Run as a standalone Node command. No DOM or graphics context is needed.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { car } from '../src/car.js'
import { beginTransfer, stepTransfer } from '../src/driving.js'
import { vehicleMotion } from '../src/vehicle-motion.js'
import { victorian } from '../src/victorians.js'
import { specifications, inspect, provenance } from './validate-art.mjs'

const destination = process.argv[2]
if (!destination) throw new Error('Usage: node tools/export-art.mjs OUTPUT_DIRECTORY')

// GLTFExporter only uses this browser API to read the two binary blobs.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

function vehicle(name, color, variant, id) {
  const model = car(color, variant, id)
  const source = model.levels[0].object
  const root = new T.Group()
  const materials = new Map()
  const paint = new T.Color(color)

  // Convert the game's custom finish attribute to standard metallic/roughness
  // material slots. The dynamic paint uniform becomes a linear vertex tint.
  function surface(original) {
    const geometry = original.clone()
    const {color, finish, normal} = geometry.attributes
    const tint = new T.Color()
    for (let i = 0; i < color.count; i++) {
      if (finish.getZ(i) === -1) {
        tint.fromBufferAttribute(color, i).multiply(paint)
        color.setXYZ(i, tint.r, tint.g, tint.b)
      }
    }
    const slots = new Map()
    for (let i = 0; i < geometry.index.count; i += 3) {
      const v = geometry.index.getX(i)
      const roughness = finish.getX(v), metalness = finish.getY(v)
      // Keep near-identical matte finishes together. Rubber edging and
      // upholstery differ by 0.01 in roughness and use separate vertex tints.
      const fraction = Math.round(roughness*100)
      const slot = roughness>.7 && !metalness ? Math.round(fraction/2)*2 : fraction
      const key = 'Finish_' + slot + '_' + Math.round(metalness*100)
      if (!materials.has(key)) {
        materials.set(key, new T.MeshStandardMaterial({
          name: key, vertexColors: true, side: T.DoubleSide, roughness, metalness
        }))
      }
      const material = materials.get(key)
      if (!slots.has(material)) slots.set(material, [])
      slots.get(material).push(v, geometry.index.getX(i+1), geometry.index.getX(i+2))
    }
    // Collapsed tips of lathed patches may have unused zero normals.
    for (let i = 0; i < normal.count; i++) {
      if (!normal.getX(i) && !normal.getY(i) && !normal.getZ(i)) normal.setXYZ(i, 0, 1, 0)
    }
    geometry.deleteAttribute('finish')
    const indices = []
    for (const group of slots.values()) {
      geometry.addGroup(indices.length, group.length, geometry.groups.length)
      indices.push(...group)
    }
    geometry.setIndex(indices)
    return new T.Mesh(geometry, [...slots.keys()])
  }

  function panel(source) {
    let mesh
    if (source.material.transparent) {
      const glass = source.geometry.clone()
      glass.deleteAttribute('finish')
      glass.deleteAttribute('color')
      mesh = new T.Mesh(glass, source.material)
      mesh.name = source.parent.name.replaceAll(' ', '_') + '_Glass'
    } else {
      mesh = surface(source.geometry)
      mesh.name = source.name.replaceAll(' ', '_')
    }
    mesh.position.copy(source.position)
    mesh.quaternion.copy(source.quaternion)
    for (const child of source.children) mesh.add(panel(child))
    return mesh
  }
  root.add(panel(source.getObjectByName('Cabin')))
  // Expand the four wheel instances into named pivots sharing one mesh.
  const batch = source.children.find(node => node.isInstancedMesh)
  const wheel = surface(batch.geometry)
  for (const [i, corner] of ['FL', 'FR', 'RL', 'RR'].entries()) {
    const node = wheel.clone()
    node.name = 'Wheel_' + corner
    batch.getMatrixAt(i, node.matrix)
    node.matrix.decompose(node.position, node.quaternion, node.scale)
    root.add(node)
  }
  root.animations = vehicleClips(name, model, variant, batch)
  return root
}

// Sample the same hinges, steering, wheel instances and suspension as live
// play. Only the named vehicle nodes travel with the interchange file.
function vehicleClips(name, obj, variant, wheels) {
  const ride = {obj, variant, a:0}
  const dt = 1/60
  const clips = [-1, 1].map(side => {
    const actor = new T.Group()
    actor.userData.animate = () => {}
    const atDoor = actor.position.set(side*1.4, .02, .8).clone()
    const action = beginTransfer(ride, actor, {side, atDoor}, true)
    const hinge = action.contact.panel
    const times = [], values = []
    for (let i=0; i<=81; i++) {
      // Start the hinge clip at the latch, after the player's approach.
      stepTransfer(action, actor, i ? dt : action.walk, i*dt)
      times.push(i*dt)
      values.push(...hinge.quaternion.toArray())
    }
    actor.removeFromParent()
    const label = hinge.name.replaceAll(' ', '_')
    return new T.AnimationClip(label, -1, [new T.QuaternionKeyframeTrack(label+'.quaternion', times, values)])
  })

  const times = [], samples = new Map()
  const wheel = new T.Object3D()
  function record(node, part, translation = false) {
    for (const property of translation ? ['position', 'quaternion'] : ['quaternion']) {
      const key = part+'.'+property
      if (!samples.has(key)) samples.set(key, [])
      const track = samples.get(key)
      const values = node[property].toArray()
      // Choose a continuous quaternion hemisphere across wheel revolutions.
      if (property === 'quaternion' && track.length &&
        values.reduce((sum,v,j)=>sum+v*track[track.length-4+j],0) < 0) {
        for(let j=0; j<4; j++) values[j] *= -1
      }
      track.push(...values)
    }
  }
  let speed=0, steering=0
  const {cabin,drive} = obj.userData
  const steeringWheel = cabin.getObjectByName('Steering wheel')
  for (let i=0; i<=240; i++) {
    if (i) {
      const before = speed
      const turn = i<40 ? 0 : i<64 ? -.34 : i<88 ? .34 : 0
      const motion = vehicleMotion(ride,speed,steering,i<=90?1:0,turn,i>125,dt)
      speed = motion.speed
      steering = motion.steering
      ride.a = motion.heading
      obj.rotation.y = -ride.a
      obj.position.x += Math.sin(ride.a)*speed*dt
      obj.position.z -= Math.cos(ride.a)*speed*dt
      drive(dt,speed,steering,T.MathUtils.clamp((speed-before)/dt,-24,14))
    }
    times.push(i*dt)
    record(obj,name,true)
    record(cabin,'Cabin',true)
    record(steeringWheel,'Steering_wheel')
    for (const [j, corner] of ['FL','FR','RL','RR'].entries()) {
      wheels.getMatrixAt(j,wheel.matrix)
      wheel.matrix.decompose(wheel.position,wheel.quaternion,wheel.scale)
      record(wheel,'Wheel_'+corner)
    }
  }
  const tracks = Array.from(samples, ([key,values]) => {
    const Track = key.endsWith('.position') ? T.VectorKeyframeTrack : T.QuaternionKeyframeTrack
    return new Track(key,times,values)
  })
  clips.push(new T.AnimationClip('Pull_away', -1, tracks))
  return clips
}

function house() {
  const root = new T.Group()
  const {mesh, detail} = victorian(0)
  const paint = new T.MeshStandardMaterial({ name: 'Victorian', vertexColors: true, roughness: .8 })
  for (const [name, geometry] of [['Shell', mesh], ['Trim', detail]]) {
    const part = new T.Mesh(geometry, paint)
    part.name = name
    // Convert canvas texture UVs to glTF's top-left convention.
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
    root.add(part)
  }
  return root
}

await mkdir(destination, {recursive: true})
const manifest = {}
const assets = {
  coupe: () => vehicle('coupe', 0xf0a222, 0, 0),
  estate: () => vehicle('estate', 0x245552, 2, 59),
  cabrillo: () => vehicle('cabrillo', 0x119896, 3, 78),
  victorian825: house
}
for (const [name, make] of Object.entries(assets)) {
  const object = make()
  object.name = name
  object.userData = await provenance(specifications[name])
  const binary = await new GLTFExporter().parseAsync(object, {binary: true, trs: true, animations:object.animations})
  const data = Buffer.from(binary)
  manifest[name] = await inspect(name, data)
  await writeFile(join(destination, name + '.glb'), data)
  console.log(name, data.length, 'bytes,', manifest[name].triangles, 'triangles')
}
await writeFile(join(destination, 'art.json'), JSON.stringify(manifest, null, 2) + '\n')
