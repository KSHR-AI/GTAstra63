import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3,DirectionalLight,Scene,PerspectiveCamera,BufferGeometry,Float32BufferAttribute} from 'three'
import {parks} from '../src/world.js'
import {streetGeometry} from '../src/street-mesh.js'
import {tileIndices,wallOcclusion} from '../src/visibility.js'
import {buildings} from '../src/buildings.js'
import {selectGraphics} from '../src/graphics.js'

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

test('tile culling keeps pending index edits across cameras and skips a stable prefix',()=>{
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new Float32BufferAttribute(
  [0,40,80,120].flatMap(x=>[x,0,0,x+1,0,0,x,0,1]),3))
 geometry.setIndex([0,1,2,3,4,5,6,7,8,9,10,11])
 const cull=tileIndices(geometry)
 const select=(...tiles)=>cull({intersectsBox:box=>tiles.includes(Math.round(box.min.x/40))})
 select(0,1,2,3)
 geometry.index.clearUpdateRanges()
 select(0,2,3)
 assert.deepEqual(geometry.index.updateRanges,[{start:3,count:6}])
 select(0)
 assert.equal(geometry.drawRange.count,3)
 assert.deepEqual(geometry.index.updateRanges,[{start:3,count:6}])
 select(0,1)
 assert.deepEqual(geometry.index.updateRanges,[{start:3,count:6}])
 assert.deepEqual(Array.from(geometry.index.array.slice(0,6)),[0,1,2,3,4,5])
})

test('only fully covered boxes disappear behind opaque walls in every direction',()=>{
 for(const axis of ['x','z'])for(const sign of [-1,1]){
  const view=wallOcclusion()
  const point=(u,h,d)=>axis==='x'?new Vector3(d*sign,h,u):new Vector3(u,h,d*sign)
  const box=(l,r,b,t,f,z)=>new Box3().setFromPoints([point(l,b,f),point(r,t,z)])
  view.walls.push(box(-5,5,-3,8,10,19))
  view.update(new Vector3())
  assert.ok(view.hidden(box(-7,7,-4,13,20,28)))
  assert.ok(!view.hidden(box(-7,7,-4,17,20,28)),'roof visible')
  assert.ok(!view.hidden(box(-7,7,-7,13,20,28)),'foundation visible')
  assert.ok(!view.hidden(box(-7,11,-4,13,20,28)),'edge visible')
  assert.ok(!view.hidden(box(-1,1,-1,1,9,28)),'straddling the wall')
  view.update(point(0,14,0))
  assert.ok(!view.hidden(box(-7,7,-4,13,20,28)),'view from above')
 }
})

test('an opening narrower than a column stays visible, even with a second wall behind it',()=>{
 const view=wallOcclusion()
 const slab=(l,r,z)=>new Box3(new Vector3(l,-4,z),new Vector3(r,8,z+1))
 view.walls.push(slab(-5,.003,10),slab(.004,5,10),slab(-5,5,40))
 view.update(new Vector3())
 assert.ok(!view.hidden(slab(-2,2,22)))
 assert.ok(view.hidden(slab(-2,2,60)))
 view.walls.length=0
 view.update(new Vector3())
 assert.ok(!view.hidden(slab(-2,2,60)))
})

test('off-screen buildings cast into the moving light and remain available for Max reflections',t=>{
 const previous=globalThis.document
 t.after(()=>{
  if(previous===undefined)delete globalThis.document
  else globalThis.document=previous
 })
 const ctx={createLinearGradient:()=>({addColorStop(){}}),save(){},translate(){},rotate(){},
  beginPath(){},rect(){},clip(){},restore(){},fillRect(){},fillText(){},
  getImageData:()=>({data:new Uint8ClampedArray(0)}),putImageData(){}}
 globalThis.document={createElement:()=>({getContext:()=>ctx})}
 const scene=new Scene(),sun=new DirectionalLight(),camera=new PerspectiveCamera(55,1,.1,500)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:200})
 sun.shadow.camera.updateProjectionMatrix()
 scene.add(sun,sun.target)
 camera.position.y=3
 camera.updateMatrixWorld()
 buildings(scene,[-40,18,54].map(z=>({x:0,y:0,z,angle:0,shop:true})))
 function draw(name,lightZ){
  scene.userData.graphics=selectGraphics(name)
  sun.target.position.z=lightZ
  sun.position.set(1,80,lightZ)
  scene.updateMatrixWorld()
  scene.onBeforeRender(null,scene,camera)
  const visible=[],casters=[]
  for(const mesh of scene.children){
   if(!mesh.userData.streetReflection||!mesh.visible)continue
   const collect=list=>{
    for(let i=0;i<mesh.count;i++)list.push(mesh.instanceMatrix.array[i*16+14])
   }
   const total=mesh.count
   collect(visible)
   if(mesh.castShadow){
    mesh.onBeforeShadow()
    collect(casters)
    mesh.onAfterShadow()
    assert.equal(mesh.count,total)
   }
  }
  return [visible.sort((a,b)=>a-b),casters]
 }
 assert.deepEqual(draw('air',18),[[-40,18],[18]])
 assert.deepEqual(draw('air',54),[[-40,54],[54]])
 assert.deepEqual(draw('max',54),[[-40,18,54],[54]])
 assert.deepEqual(draw('air',18),[[-40,18],[18]])
})
