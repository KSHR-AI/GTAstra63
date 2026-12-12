import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {person} from '../src/person.js'
import {pedestrianCount} from '../src/pedestrian.js'
import {installCrowdRenderer} from '../src/crowd-renderer.js'

function meshes(root){
  const result=[]
  root.traverseVisible(o=>{if(o.isMesh)result.push(o)})
  return result
}

test('each compact outfit submits one mesh with the original colours, topology and animated pose',()=>{
  for(let id=1;id<=pedestrianCount;id++){
    const obj=person(id),parts=meshes(obj)
    obj.position.set(-2.1,30,-180)
    obj.rotation.y=1.7
    obj.userData.setRange(32**2)
    const update=installCrowdRenderer([{obj}])
    update()
    const [skin]=meshes(obj)
    assert.equal(meshes(obj).length,1)
    assert.ok(skin.isSkinnedMesh && skin.castShadow && !skin.receiveShadow)
    assert.equal(skin.material.roughness,parts[0].material.roughness)
    assert.equal(skin.material.vertexColors,true)
    assert.equal(skin.geometry.index.count,parts.reduce((n,m)=>n+m.geometry.index.count,0))
    skin.skeleton.computeBoneTexture()
    for(const time of [.1,.28]){
      obj.userData.animate(time,2.5,false,false,.15)
      update()
      obj.updateMatrixWorld(true)
      skin.skeleton.update()
      let index=0,vertex=0
      const actual=new T.Vector3(),expected=new T.Vector3()
      const worldNormals=new T.Matrix3().getNormalMatrix(skin.matrixWorld)
      for(const part of parts){
        const g=part.geometry
        assert.equal(g.attributes.skinIndex,undefined)
        // Reconstruct the shader's two normal transforms from the uploaded
        // palette. This also checks nonuniform chest and head scale.
        const joint=skin.geometry.attributes.skinIndex.getX(vertex)
        const matrix=new T.Matrix4().fromArray(skin.skeleton.boneTexture.image.data,16*joint)
        const localNormals=new T.Matrix3().getNormalMatrix(matrix.premultiply(skin.bindMatrixInverse))
        const originalNormals=new T.Matrix3().getNormalMatrix(part.matrixWorld)
        for(let j=0;j<g.index.count;j++)assert.equal(skin.geometry.index.getX(index++),g.index.getX(j)+vertex)
        for(let j=0;j<g.attributes.position.count;j++,vertex++){
          part.getVertexPosition(j,expected).applyMatrix4(part.matrixWorld)
          skin.getVertexPosition(vertex,actual).applyMatrix4(skin.matrixWorld)
          assert.ok(actual.distanceTo(expected)<1e-6)
          actual.fromBufferAttribute(skin.geometry.attributes.normal,vertex).applyMatrix3(localNormals).applyNormalMatrix(worldNormals)
          expected.fromBufferAttribute(g.attributes.normal,j).applyNormalMatrix(originalNormals)
          assert.ok(actual.distanceTo(expected)<1e-6)
          actual.fromBufferAttribute(skin.geometry.attributes.color,vertex)
          expected.fromBufferAttribute(g.attributes.color,j)
          assert.ok(actual.equals(expected))
        }
      }
    }
    for(const [material,source] of [[skin.material,T.ShaderLib.standard],[skin.customDepthMaterial,T.ShaderLib.depth]]){
      const shader={vertexShader:source.vertexShader}
      material.onBeforeCompile(shader)
      assert.match(shader.vertexShader,/getBoneMatrix\(skinIndex.x\)/)
      assert.match(shader.vertexShader,/transpose\(inverse\(mat3\(jointTransform\)\)\)/)
      assert.match(shader.vertexShader,/jointTransform \* vec4\(transformed/)
    }
    update.dispose()
  }
})

test('close details and hand morphs survive both directions of the range transition',()=>{
  const obj=person(1),parts=meshes(obj)
  const update=installCrowdRenderer([{obj}])
  for(const [range,near] of [[23,false],[15,true],[17,true],[20,false],[17,false],[8,true]]){
    obj.userData.setRange(range**2)
    obj.userData.animate(1,1)
    update()
    const visible=meshes(obj)
    if(near){
      assert.deepEqual(visible,parts)
      assert.ok(visible.every(m=>m.receiveShadow))
      assert.equal(visible.filter(m=>m.morphTargetInfluences?.length).length,2)
    }else{
      assert.equal(visible.length,1)
      assert.ok(visible[0].isSkinnedMesh)
    }
  }
  update.dispose()
  assert.deepEqual(meshes(obj),parts)
})

test('compact culling matches the original camera and shadow bounds and honors individual overrides',()=>{
  const obj=person(5),parts=meshes(obj)
  const update=installCrowdRenderer([{obj}])
  update()
  const [skin]=meshes(obj)
  for(const camera of [new T.PerspectiveCamera(50,1,.1,100),new T.OrthographicCamera(-4,4,4,-4,.1,100)]){
    const frustum=new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix)
    let visible=0
    for(let x=0;x<12;x+=.1){
      obj.position.set(x,0,-10)
      obj.updateMatrixWorld(true)
      const hit=skin.intersectsFrustum(frustum)
      assert.equal(hit,parts.some(m=>m.intersectsFrustum(frustum)))
      if(hit)visible++
    }
    assert.ok(visible>0 && visible<120)
  }
  parts[0].layers.set(2)
  update()
  assert.deepEqual(meshes(obj),parts)
  for(const m of parts)m.layers.set(2)
  update()
  assert.equal(skin.layers.mask,parts[0].layers.mask)
  assert.equal(skin.visible,true)
  obj.getObjectByName('head').visible=false
  update()
  assert.equal(skin.visible,false)
  assert.equal(meshes(obj).length,parts.length-1)
  update.dispose()
})

test('roster changes share outfits, preserve independent rigs and release retired textures',()=>{
  const first=person(2),second=person(2),hero=person()
  const crowd=[{obj:first},{obj:hero}]
  const update=installCrowdRenderer(crowd)
  update()
  assert.ok(!meshes(hero).some(m=>m.isSkinnedMesh))
  second.visible=false
  crowd.push({obj:second})
  update()
  assert.equal(second.getObjectByName('Street walker'),undefined)
  second.visible=true
  update()
  const [a]=meshes(first),[b]=meshes(second)
  assert.equal(a.geometry,b.geometry)
  assert.equal(a.material,b.material)
  assert.notEqual(a.skeleton,b.skeleton)
  let textures=0,geometries=0
  a.geometry.addEventListener('dispose',()=>geometries++)
  for(const m of [a,b]){
    m.skeleton.computeBoneTexture()
    m.skeleton.boneTexture.addEventListener('dispose',()=>textures++)
  }
  crowd.pop()
  update()
  assert.equal(textures,1)
  assert.equal(geometries,0)
  assert.equal(b.parent,null)
  assert.equal(meshes(second).length,13)
  update.dispose()
  assert.equal(textures,2)
  assert.equal(geometries,1)
  assert.equal(a.parent,null)
  assert.equal(meshes(first).length,13)
})
