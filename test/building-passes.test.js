import test from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,Frustum,PerspectiveCamera,Scene} from 'three'
import {buildings} from '../src/buildings.js'
import {selectGraphics} from '../src/graphics.js'
import {waterCamera} from '../src/water-reflection.js'

function district(t,plots){
  const original=globalThis.document
  t.after(()=>{
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  })
  const gradient=()=>({addColorStop(){}})
  const context={createLinearGradient:gradient,createRadialGradient:gradient,
    save(){},translate(){},rotate(){},beginPath(){},rect(){},clip(){},restore(){},
    fillRect(){},fillText(){},ellipse(){},lineTo(){},moveTo(){},strokeRect(){},
    stroke(){},fill(){},getImageData:()=>({data:new Uint8ClampedArray(0)}),putImageData(){}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const scene=new Scene(),sun=new DirectionalLight(),camera=new PerspectiveCamera(51,16/9,.1,1000)
  scene.userData.graphics=selectGraphics('max')
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-44,right:44,top:44,bottom:-44,near:1,far:210})
  sun.shadow.camera.updateProjectionMatrix()
  sun.position.set(1,80,0)
  scene.add(sun,sun.target)
  buildings(scene,plots.map(plot=>({x:0,y:0,angle:0,shop:true,...plot})))
  camera.position.y=3
  function prepare(eye=camera){
    eye.updateMatrixWorld()
    scene.updateMatrixWorld()
    scene.onBeforeRender(null,scene,eye)
  }
  return {scene,camera,sun,prepare}
}

// Match WebGLRenderer's separate camera and directional shadow traversals.
// Reflection consumers instead read the full top-level instance buffers.
function draw(scene,camera,sun){
  const frustum=new Frustum()
  const eye=[],shadow=[],probe=[]
  function collect(list,m){
    for(let i=0;i<m.count;i++)list.push(m.instanceMatrix.array[i*16+14])
  }
  scene.traverseVisible(m=>{
    if(!m.isInstancedMesh || !camera.layers.test(m.layers))return
    if(!m.frustumCulled || m.intersectsFrustum(frustum))collect(eye,m)
    if(m.castShadow && (!m.frustumCulled || m.intersectsFrustum(sun.shadow.getFrustum()))){
      const before=m.count
      m.onBeforeShadow()
      collect(shadow,m)
      m.onAfterShadow()
      assert.equal(m.count,before)
    }
  })
  for(const mesh of scene.children)if(mesh.userData.streetReflection)collect(probe,mesh)
  for(const list of [eye,shadow,probe])list.sort((a,b)=>a-b)
  return {eye,shadow,probe}
}

test('opaque walls and the camera frustum cull both shell and trim independently of light and probe',t=>{
  const sites=[-16,-42,22,72,-138].map(z=>({z,angle:z>0?Math.PI:0}))
  const {scene,camera,sun,prepare}=district(t,sites)
  const shadow=[-42,-42,-16,-16,22,22],probe=[-42,-16,22,72]
  prepare()
  assert.deepEqual(draw(scene,camera,sun),{eye:[-16,-16],shadow,probe})
  const mirror=new PerspectiveCamera(33,12/7,.075,140)
  mirror.position.copy(camera.position)
  mirror.rotation.y=Math.PI
  prepare(mirror)
  assert.deepEqual(draw(scene,mirror,sun),{eye:[22,22],shadow,probe})
  prepare()
  assert.deepEqual(draw(scene,camera,sun),{eye:[-16,-16],shadow,probe})
  scene.userData.graphics=selectGraphics('air')
  prepare()
  assert.deepEqual(draw(scene,camera,sun),{eye:[-16,-16],shadow:[-42,-16,22],probe:[-42,-16,22]})
})

test('probe-only slots upload when promoted to casters, and stable draws do not rewrite matrices',t=>{
  const {scene,camera,sun,prepare}=district(t,[{z:72}])
  const shell=scene.children.find(m=>m.userData.streetReflection)
  prepare()
  assert.deepEqual(draw(scene,camera,sun),{eye:[],shadow:[],probe:[72]})
  assert.equal(shell.instanceMatrix.version,0)
  sun.position.z=sun.target.position.z=72
  prepare()
  assert.deepEqual(draw(scene,camera,sun),{eye:[],shadow:[72],probe:[72]})
  assert.deepEqual(shell.instanceMatrix.updateRanges,[{start:0,count:16}])
  const version=shell.instanceMatrix.version
  camera.rotation.y=Math.PI
  prepare()
  assert.deepEqual(draw(scene,camera,sun),{eye:[72],shadow:[72],probe:[72]})
  assert.equal(shell.instanceMatrix.version,version)
  const versions=[]
  scene.traverse(m=>{if(m.isInstancedMesh)versions.push([m,m.instanceMatrix.version])})
  prepare()
  for(const [m,before] of versions)assert.equal(m.instanceMatrix.version,before)
})

test('bay mirror sees just wharf shells and the next land view recovers its fittings',t=>{
  const {scene,camera,sun,prepare}=district(t,[{x:19.6,z:-270,angle:Math.PI}])
  const {view,sync}=waterCamera()
  for(const node of scene.children)if(node.userData.bayReflection)node.layers.mask|=view.layers.mask
  camera.position.set(19.6,3,-290)
  camera.lookAt(19.6,1,-270)
  prepare()
  assert.deepEqual(draw(scene,camera,sun).eye,[-270,-270])
  assert.ok(sync(camera))
  prepare(view)
  assert.deepEqual(draw(scene,view,sun).eye,[-270])
  prepare()
  assert.deepEqual(draw(scene,camera,sun).eye,[-270,-270])
})
