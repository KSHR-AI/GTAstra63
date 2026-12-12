import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import {Box3, Quaternion, Vector3} from 'three'
import {header, millimetres, pack, pilotModels} from '../tools/ue-art.mjs'

const run = promisify(execFile)
const digest = text => createHash('sha256').update(text).digest('hex')
const tool = name => fileURLToPath(new URL('../tools/'+name+'.mjs',import.meta.url))

test('one metre forward, right and up maps to 100 cm on each Unreal axis',()=>{
  for(const [i,basis] of [[0,0,-1],[1,0,0],[0,1,0]].entries()) {
    const cm=millimetres(new Vector3(...basis)).map(n=>n/10)
    assert.deepEqual(cm,[0,1,2].map(axis=>axis===i ? 100 : 0))
  }
  assert.throws(()=>millimetres(new Vector3(0,33,0)),/int16/)
})

test('packed Unreal meshes restore GLB bounds, axes, pivots, color and triangle counts',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'astra-ue-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  await run(process.execPath,[tool('export-art'),dir])
  const manifest=JSON.parse(await readFile(join(dir,'art.json')))
  const data=await pack(dir)
  const {parts,vertices,indices,sections}=data
  assert.ok(vertices.length*16+indices.length*2<700000)
  const coord=(v)=>new Vector3(v[0],v[1],v[2])
  assert.deepEqual(pilotModels,['coupe','victorian825'])
  for(const {bounds,pivots,triangles} of pilotModels.map(name=>manifest[name])) {
    const measured=new Box3()
    let count=0
    for(const [name,[x,y,z]] of Object.entries(pivots)){
      const part=parts[name]
      const origin=coord(part.position)
      assert.ok(origin.distanceTo(new Vector3(-z,x,y).multiplyScalar(1000))<.9,name)
      const rotation=new Quaternion(...part.rotation)
      for(const [first,n,start,m] of sections.slice(part.first,part.first+part.count)){
        const points=vertices.slice(first,first+n)
        const refs=indices.slice(start,start+m)
        assert.equal(refs.length,m)
        assert.equal(m%3,0)
        count+=m/3
        for(const i of refs){
          assert.ok(i<n)
          measured.expandByPoint(coord(points[i]).applyQuaternion(rotation).add(origin))
        }
      }
    }
    assert.equal(count,triangles)
    const {min,max}=bounds
    const expectedMin=new Vector3(-max[2],min[0],min[1]).multiplyScalar(1000)
    const expectedMax=new Vector3(-min[2],max[0],max[1]).multiplyScalar(1000)
    assert.ok(measured.min.distanceTo(expectedMin)<1)
    assert.ok(measured.max.distanceTo(expectedMax)<1)
  }
  assert.equal(parts.Wheel_FL.first,parts.Wheel_RR.first)
  assert.equal(parts.Wheel_FL.position[0]-parts.Wheel_RL.position[0],2760)
  for(const name of ['Wheel_FL','Wheel_RL','Wheel_FR','Wheel_RR']){
    const {position,rotation}=parts[name]
    const outward=new Vector3(0,1,0).applyQuaternion(new Quaternion(...rotation))
    assert.ok(outward.y*position[1]>828)
  }
  assert.ok(sections.some(s=>s[4]===0xf0a222 && s[5]===56))
  assert.ok(sections.some(s=>s[4]===0xb00f0b))
  const [first,n,start,m]=sections[parts.Trim.first]
  const trim=vertices.slice(first,first+n)
  assert.ok(new Set(trim.map(v=>v.slice(6,9).join())).size>40)
  assert.ok(new Set(trim.map(v=>v.slice(9).join())).size>20)
  // The clockwise front faces of the reflected geometry point against
  // the ordinary right-handed cross product of their two edges.
  let outward=0
  for(let i=start;i<start+m;i+=3){
    const [a,b,c]=indices.slice(i,i+3).map(id=>trim[id])
    const normal=coord(a.slice(3))
    const cross=coord(b).sub(coord(a)).cross(coord(c).sub(coord(a)))
    if(cross.dot(normal)<0) outward++
  }
  assert.ok(outward>m/3*.99)

  const output=join(dir,'ArtData.inl')
  await run(process.execPath,[tool('ue-art'),dir,output])
  assert.equal(digest(await readFile(output)),digest(header(data)))
  manifest.coupe.sha256='outdated'
  await writeFile(join(dir,'art.json'),JSON.stringify(manifest))
  await assert.rejects(pack(dir),/manifest mismatch/)
})
