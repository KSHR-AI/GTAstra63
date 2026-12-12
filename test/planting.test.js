import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {frondMesh,palmMesh,sprayMesh} from '../src/treeMesh.js'
import {height} from '../src/street-surface.js'
import {props} from '../src/props.js'
import {focusThroughLeaves} from '../src/planting.js'

test('tree meshes have valid faces, normals and cutout coordinates',()=>{
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3()
  for(const mesh of [frondMesh(),frondMesh(true),palmMesh(),sprayMesh()]) {
    const {position,uv,normal}=mesh.attributes
    assert.ok(uv.array.every(v=>v>=0 && v<=1))
    for(let i=0;i<position.count;i++)
      assert.ok(Math.abs(a.fromBufferAttribute(normal,i).length()-1)<1e-5)
    const indices=mesh.index.array
    for(let i=0;i<indices.length;i+=3){
      a.fromBufferAttribute(position,indices[i])
      b.fromBufferAttribute(position,indices[i+1]).sub(a)
      c.fromBufferAttribute(position,indices[i+2]).sub(a)
      assert.ok(b.cross(c).lengthSq()>1e-12,mesh.name)
    }
  }
})

test('young fronds rise above the arch and older fronds drop below the crown',()=>{
  for (const young of [false,true]){
    const {position,uv}=frondMesh(young).attributes
    const rib=[]
    for(let i=0;i<position.count;i++)if(uv.getX(i)===.5)
      rib.push(new T.Vector3().fromBufferAttribute(position,i))
    rib.reverse()
    assert.equal(rib[0].length(),0)
    const tip=rib.at(-1)
    if(young)assert.ok(tip.y>3 && tip.z<3.5)
    else assert.ok(tip.y<-.75 && tip.z>4)
  }
})

test('the palm trunk has continuous lighting across the bark texture seam',()=>{
  const g=palmMesh()
  const {position,normal}=g.attributes
  const sides=g.parameters.radialSegments
  const a=new T.Vector3(),b=new T.Vector3()
  for(let i=0;i<position.count;i+=sides+1){
    for(const attr of [position,normal]){
      a.fromBufferAttribute(attr,i)
      b.fromBufferAttribute(attr,i+sides)
      assert.ok(a.distanceTo(b)<1e-6)
    }
  }
})

test('Air trims distant foliage and preserves three full crowns above the Hyde crest',t=>{
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  // Run the texture generators too, since they share the seeded sequence.
  const gradient={addColorStop(){}}
  const context={
    createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    fillRect(){},strokeRect(){},beginPath(){},arc(){},ellipse(){},moveTo(){},
    lineTo(){},quadraticCurveTo(){},fill(){},stroke(){},setTransform(){},fillText(){}
  }
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,16/9,.06,2000)
  camera.position.set(-2.1,height(-2.1,78)+1.5,78)
  camera.rotation.set(-.065,-.22,0,'YXZ')
  camera.updateMatrixWorld()
  props(scene,height)
  const palm=scene.children.find(m=>m.geometry.name==='Date palm frond')
  const spear=scene.children.find(m=>m.geometry.name==='Palm spear')
  const spray=scene.children.find(m=>m.geometry.name==='Broadleaf spray')
  // A mirror pass must leave the real tree canopy intact. Then the main
  // camera should recover the subject without allocating another material.
  const shader={...T.ShaderLib.lambert,uniforms:{}}
  spray.material.onBeforeCompile(shader)
  const palmShader={...T.ShaderLib.lambert,uniforms:{}}
  palm.material.onBeforeCompile(palmShader)
  const optics=palmShader.uniforms.leafOptics.value
  assert.equal(palm.material,spear.material)
  assert.equal(palmShader.fragmentShader,shader.fragmentShader)
  assert.ok(optics.x<optics.y && optics.w<shader.uniforms.leafOptics.value.w)
  assert.ok(palm.material.alphaToCoverage)
  const sight=shader.uniforms.leafSubject.value
  const target=new T.Vector3(-1.6,height(-1.6,74),74)
  focusThroughLeaves(camera,target,false)
  spray.material.onBeforeRender(null,scene,camera)
  const eye=new T.Vector3().copy(sight).applyMatrix4(camera.matrixWorld)
  assert.ok(eye.distanceTo(target.clone().add(new T.Vector3(0,1.04,0)))<1e-5)
  const onFoot=sight.w
  assert.ok(onFoot>0)
  spray.material.onBeforeRender(null,scene,camera.clone())
  assert.equal(sight.w,0)
  focusThroughLeaves(camera,target,true)
  spray.material.onBeforeRender(null,scene,camera)
  assert.ok(sight.w>onFoot)
  focusThroughLeaves(camera,null)
  spray.material.onBeforeRender(null,scene,camera)
  assert.equal(sight.w,0)
  const matrix=new T.Matrix4(),v=new T.Vector3()
  function sample(name){
    scene.userData.graphics={name}
    scene.onBeforeRender(null,scene,camera)
    const crowns=[0,0,0]
    const shoots=[0,0,0]
    for(const mesh of [palm,spear])for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const {x,z}=v.setFromMatrixPosition(matrix)
      if(Math.abs(x)>14 || z<25 || z>49)continue
      const counts=mesh===palm?crowns:shoots
      counts[x<0?0:z<35?1:2]++
      const p=mesh.geometry.attributes.position
      for(let j=0;j<p.count;j++){
        v.fromBufferAttribute(p,j).applyMatrix4(matrix)
        assert.ok(v.y-height(v.x,v.z)>4,'clearance above the hill')
        v.project(camera)
        assert.ok(x<0?v.x<-.4:v.x>-.2,'clear view between palms')
      }
    }
    return {crowns,shoots,fronds:palm.count,sprays:spray.count,spears:spear.count}
  }
  const max=sample('max'),air=sample('air')
  assert.ok(max.crowns.every(n=>n>=36))
  assert.ok(max.shoots.every(n=>n>=10))
  assert.deepEqual(air.crowns,max.crowns)
  assert.deepEqual(air.shoots,max.shoots)
  assert.ok(air.fronds<max.fronds && air.sprays<max.sprays && air.spears<max.spears)
  assert.deepEqual(sample('max'),max)

  // Visit every block with an overhead camera to include the old, downward
  // facing fronds otherwise culled from the opening. Leave space for sway.
  const survey=new T.OrthographicCamera(-100,100,100,-100,.1,500)
  survey.rotation.x=-Math.PI/2
  for(let x=-240;x<=240;x+=96)for(let z=-240;z<=240;z+=96){
    survey.position.set(x,200,z)
    survey.updateMatrixWorld()
    scene.onBeforeRender(null,scene,survey)
    const p=palm.geometry.attributes.position
    for(let i=0;i<palm.count;i++){
      palm.getMatrixAt(i,matrix)
      for(let j=0;j<p.count;j++){
        v.fromBufferAttribute(p,j).applyMatrix4(matrix)
        assert.ok(v.y-height(v.x,v.z)>2.5,'palm skirt clears the sidewalk')
      }
    }
  }
})
