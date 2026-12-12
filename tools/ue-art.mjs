// Compile the two audited GLBs to read-only arrays in the scratch Unreal project.
// Three.js and the GLB parser never ship in the Wasm pilot.
import assert from 'node:assert/strict'
import {readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {Color, Matrix3, Matrix4, Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {inspect, specifications} from './validate-art.mjs'
// The pilot drives its own animation and only places these two models.
export const pilotModels = ['coupe','victorian825']

const axes = (x,y,z) => [-z,x,y]
export const millimetres = v => axes(v.x,v.y,v.z).map(n => {
  const value = Math.round(n*1000)
  assert.ok(Math.abs(value)<=32767, 'Position outside int16 millimetre range')
  return value || 0
})
const byte = x => Math.round(Math.min(1,Math.max(0,x))*255)

// Per-node geometry stays local to its named pivot. Transform child panels such
// as the side glass into that frame but leave separately hinged nodes alone.
function sectionsFor(node, pivots, house) {
  const sections = new Map()
  const inverse = node.matrixWorld.clone().invert()
  function visit(mesh) {
    if(mesh!==node && pivots.includes(mesh.name)) return
    for(const child of mesh.children) visit(child)
    if(!mesh.isMesh) return
    const transform = new Matrix4().multiplyMatrices(inverse,mesh.matrixWorld)
    const normalMatrix = new Matrix3().getNormalMatrix(transform)
    const {index,attributes:{position,normal,color,uv}} = mesh.geometry
    const material = mesh.material
    const p = new Vector3(), n = new Vector3(), c = new Color()
    function tint(i) {
      return color ? c.fromBufferAttribute(color,i).multiply(material.color) : material.color
    }
    const remap = new Map()
    for(let offset=0;offset<index.count;offset+=3) {
      const rgb = house ? -1 : tint(index.getX(offset)).getHex()
      const roughness = byte(material.roughness)
      const key = rgb + '/' + roughness
      if(!sections.has(key)) sections.set(key,{rgb,roughness,vertices:[],indices:[]})
      const section = sections.get(key)
      // The axis reflection already maps glTF's CCW triangles to Unreal's CW faces.
      for(let j=0;j<3;j++) {
        const i = index.getX(offset+j)
        if(!house) assert.equal(tint(i).getHex(),rgb,'Expected single-tint coupe faces')
        if(!remap.has(i)) {
          remap.set(i,section.vertices.length)
          p.fromBufferAttribute(position,i).applyMatrix4(transform)
          n.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix)
          const direction = axes(n.x,n.y,n.z).map(v=>Math.round(v*127))
          const linear = tint(i).toArray().map(byte)
          const tex = uv ? [uv.getX(i),uv.getY(i)].map(v=>Math.round(v*4096)) : [0,0]
          assert.ok(tex.every(v=>Math.abs(v)<32768),'UV out of range')
          section.vertices.push([...millimetres(p),...direction,...linear,...tex])
        }
        section.indices.push(remap.get(i))
      }
    }
  }
  visit(node)
  return [...sections.values()]
}

export async function pack(directory) {
  const manifest = JSON.parse(await readFile(join(directory,'art.json'),'utf8'))
  const vertices=[], indices=[], sections=[], parts={}
  for(const name of pilotModels) {
    const spec = specifications[name]
    const glb = await readFile(join(directory,name+'.glb'))
    assert.deepEqual(await inspect(name,glb),manifest[name],name+' manifest mismatch')
    const {scene} = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length),'')
    scene.updateMatrixWorld()
    let triangles=0
    for(const id of spec.pivots) {
      const node = scene.getObjectByName(id)
      const p = new Vector3(), q = node.quaternion.clone(), scale = new Vector3()
      node.matrixWorld.decompose(p,q,scale)
      assert.ok(scale.distanceTo(new Vector3(1,1,1))<1e-6,'Expected rigid pivot '+id)
      // Rotation is an axial vector. A handedness change negates its vector part.
      const part = {position:millimetres(p),rotation:[q.z,-q.x,-q.y,q.w],first:sections.length,count:0}
      const groups = sectionsFor(node,spec.pivots,name==='victorian825')
      assert.ok(groups.length)
      for(const s of groups) triangles+=s.indices.length/3
      if(id.startsWith('Wheel_') && parts.Wheel_FL) {
        // The four GLB instances share one indexed wheel, including the two
        // left wheels whose outward face is rotated by 180 degrees.
        part.first=parts.Wheel_FL.first
        part.count=parts.Wheel_FL.count
        assert.equal(groups.length,part.count)
        for(const [j,s] of groups.entries()) {
          const [v,n,t,m,rgb,roughness] = sections[part.first+j]
          assert.equal(s.rgb,rgb)
          assert.equal(s.roughness,roughness)
          assert.deepEqual(s.vertices,vertices.slice(v,v+n))
          assert.deepEqual(s.indices,indices.slice(t,t+m))
        }
      } else for(const s of groups) {
        assert.ok(s.vertices.length<=65535)
        sections.push([vertices.length,s.vertices.length,indices.length,s.indices.length,s.rgb,s.roughness])
        vertices.push(...s.vertices)
        indices.push(...s.indices)
        part.count++
      }
      parts[id]=part
    }
    assert.equal(triangles,manifest[name].triangles)
  }
  assert.deepEqual(parts.Wheel_FL.position,[1380,-829,342])
  assert.deepEqual(parts.Wheel_RR.position,[-1380,829,342])
  return {vertices,indices,sections,parts}
}

export function header({vertices,indices,sections,parts}) {
  const rows = data => data.map(row=>'{'+row.join(',')+'},').join('\n')
  const output = [
    '// Generated from the validated browser art by tools/ue-art.mjs.',
    'static constexpr FPackedVertex Vertices[] = {', rows(vertices), '};',
    'static constexpr uint16 Indices[] = {'
  ]
  for(let i=0;i<indices.length;i+=24) output.push(indices.slice(i,i+24).join(',')+',')
  output.push('};','static constexpr FSection Sections[] = {',rows(sections),'};')
  for(const [name,p] of Object.entries(parts)) {
    output.push('static constexpr FPart '+name+' = {'+[...p.position,...p.rotation,p.first,p.count].join(',')+'};')
  }
  return output.join('\n')+'\n'
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const [, , directory, output] = process.argv
  if(!output) throw new Error('Usage: node tools/ue-art.mjs GLB_DIRECTORY OUTPUT.inl')
  const data=await pack(directory)
  await writeFile(output,header(data))
  console.log('Unreal art:',data.vertices.length,'vertices,',data.indices.length/3,
    'unique triangles,',data.vertices.length*16+data.indices.length*2,'bytes of geometry')
}
