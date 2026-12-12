import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from 'three'
import {parks} from '../src/world.js'
import {streetGeometry} from '../src/street-mesh.js'
import {tileIndices} from '../src/visibility.js'

test('street culling preserves all visible triangles across an orbit and a return visit',()=>{
 const street=streetGeometry(parks).get('asphalt')
 const all=Array.from(street.index.array)
 const bounds=new Box3(new Vector3(-55,-1,-150),new Vector3(40,75,70))
 const cull=tileIndices(street)
 const frustum={intersectsBox:box=>bounds.intersectsBox(box)}
 cull(frustum)
 const first=Array.from(street.index.array.slice(0,street.drawRange.count))
 assert.ok(first.length>0&&first.length<all.length)
 const version=street.index.version
 cull(frustum)
 assert.equal(street.index.version,version)
 const visible=new Set(first),p=new Vector3()
 for(const i of all){
  if(bounds.containsPoint(p.fromBufferAttribute(street.getAttribute('position'),i)))assert.ok(visible.has(i))
 }
 cull({intersectsBox:()=>false})
 assert.equal(street.drawRange.count,0)
 cull({intersectsBox:()=>true})
 assert.equal(street.drawRange.count,all.length)
 assert.deepEqual([...street.index.array].sort((a,b)=>a-b),all.sort((a,b)=>a-b))
 cull(frustum)
 assert.deepEqual(Array.from(street.index.array.slice(0,street.drawRange.count)),first)
})
