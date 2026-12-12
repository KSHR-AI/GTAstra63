// Run as a standalone Node command. No DOM or graphics context is needed.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { car } from '../src/car.js'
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

function coupe() {
  const gold = 0xf0a222
  const source = car(gold, 0).levels[0].object
  const root = new T.Group()
  const materials = new Map()
  const paint = new T.Color(gold)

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
      const key = 'Finish_' + Math.round(roughness*100) + '_' + Math.round(metalness*100)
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
  return root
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
for (const [name, make] of Object.entries({coupe, victorian825: house})) {
  const object = make()
  object.name = name
  object.userData = await provenance(specifications[name])
  const binary = await new GLTFExporter().parseAsync(object, {binary: true, trs: true})
  const data = Buffer.from(binary)
  manifest[name] = await inspect(name, data)
  await writeFile(join(destination, name + '.glb'), data)
  console.log(name, data.length, 'bytes,', manifest[name].triangles, 'triangles')
}
await writeFile(join(destination, 'art.json'), JSON.stringify(manifest, null, 2) + '\n')
