import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {pier} from '../src/pier.js'
import {harbor} from '../src/harbor.js'
import {resetObstacles} from '../src/obstacles.js'

function makePier(t){
  const previous=globalThis.document
  t.after(()=>{
    resetObstacles()
    if(previous)globalThis.document=previous
    else delete globalThis.document
  })
  const ctx=new Proxy({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
  },{get:(c,k)=>c[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const camera=new T.PerspectiveCamera(45,16/9,.05,2000)
  const scene=new T.Scene(),sun=new T.DirectionalLight()
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-44,right:44,top:44,bottom:-44,near:1,far:210})
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun,sun.target)
  pier(scene,new T.MeshStandardMaterial())
  const group=scene.getObjectByName('Hyde Street Pier')
  return (quality,x,z,fov=45)=>{
    scene.userData.graphics={name:quality}
    camera.fov=fov
    camera.position.set(x,1.8,z)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    sun.target.position.set(x,1,z)
    sun.position.copy(sun.target.position).addScaledVector(new T.Vector3(-.55,.39,-.765).normalize(),104)
    scene.updateMatrixWorld(true)
    scene.onBeforeRender(null,scene,camera)
    const frustum=sun.shadow.getFrustum()
    let main=0,depth=0,calls=0,lanterns=0
    const matrix=new T.Matrix4(),box=new T.Box3()
    group.traverseVisible(mesh=>{
      if(!mesh.isMesh)return
      const g=mesh.geometry,tri=(g.index?.count??g.attributes.position.count)/3
      const instances=mesh.count??1
      main+=instances*tri
      calls++
      if(!mesh.castShadow)return
      mesh.onBeforeShadow()
      depth+=(mesh.count??1)*tri
      if(mesh.material.emissiveIntensity===1.35)lanterns=mesh.count
      // No omitted instance could have intersected the depth camera.
      for(let i=mesh.count;i<instances;i++){
        mesh.getMatrixAt(i,matrix)
        box.copy(g.boundingBox).applyMatrix4(matrix)
        assert.equal(frustum.intersectsBox(box),false)
      }
      mesh.onAfterShadow()
      assert.equal(mesh.count??1,instances)
    })
    return {main,depth,calls,lanterns}
  }
}

test('both hilltop views preserve the pier outline without submitting fittings or casters',t=>{
  const sample=makePier(t)
  for(const quality of ['air','max']){
    const far=sample(quality,-2,78)
    assert.ok(far.main>1000 && far.main<4500 && far.calls<=6)
    assert.equal(far.depth,0)
    const close=sample(quality,0,-350)
    assert.ok(close.main>100000)
    assert.ok(close.lanterns>65,'hanging lamp shadows reach the deck')
    for(const x of [-232,-85,0,79,265])assert.ok(sample(quality,x,-295).main>50000)
    assert.deepEqual(sample(quality,-2,78),far)
    assert.deepEqual(sample(quality,0,-350),close)
    assert.ok(sample(quality,-2,78,9).main>50000,'telephoto view restores the full silhouette')
  }
})

test('fleet LOD keeps each rig with its pose across off-screen motion and paused camera changes',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,16/9,.05,2000)
  scene.userData.skyClock={value:0}
  let seed=5
  harbor(scene,()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),null)
  const fleet=scene.children.filter(m=>m.geometry?.attributes.sailPlan)
  const full=fleet.map(m=>m.geometry)
  const snapshot=mesh=>Array.from({length:mesh.count},(_,i)=>{
    const {sailPlan}=mesh.geometry.attributes
    return [...mesh.instanceMatrix.array.subarray(i*16,i*16+16),...sailPlan.array.subarray(i*4,i*4+4)]
  })
  function look(yaw,fov=45){
    camera.position.set(-2,61,78)
    camera.rotation.set(-.13,yaw,0,'YXZ')
    camera.fov=fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    scene.onBeforeRender(null,scene,camera)
  }
  look(-.25)
  const triangles=fleet.reduce((sum,m)=>sum+m.count*m.geometry.attributes.position.count/3,0)
  assert.ok(triangles>0&&triangles<6000)
  look(Math.PI)
  scene.userData.skyClock.value=10
  look(Math.PI)
  look(-.25)
  const visible=fleet.map(snapshot)
  scene.onBeforeRender()
  fleet.forEach((m,i)=>{
    const all=snapshot(m)
    assert.ok(visible[i].length<=all.length)
    for(const rig of visible[i])assert.ok(all.some(other=>rig.every((v,j)=>v===other[j])))
  })
  look(0,9)
  assert.ok(fleet.some((m,i)=>m.visible && m.geometry===full[i]))
})
