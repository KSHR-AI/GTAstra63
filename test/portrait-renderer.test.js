import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {person} from '../src/person.js'
import {installCrowdRenderer} from '../src/crowd-renderer.js'
import {installUmbrellas} from '../src/umbrellas.js'

function visible(actor){
  const result=[]
  actor.traverseVisible(o=>{if(o.isMesh)result.push(o)})
  return result
}

function verify(actor,original,draws){
  const meshes=visible(actor)
  assert.equal(meshes.length,draws)
  const skin=meshes.find(m=>m.isSkinnedMesh)
  assert.equal(skin.receiveShadow,original[0].receiveShadow)
  assert.equal(skin.castShadow,original[0].castShadow)
  assert.equal(skin.material.map,original[0].material.map)
  const count=parts=>parts.reduce((total,m)=>total+m.geometry.index.count,0)
  assert.equal(count(meshes),count(original))
  actor.updateMatrixWorld(true)
  skin.skeleton.update()
  const a=new T.Vector3(),b=new T.Vector3()
  let cursor=0
  for(const mesh of original){
    if(mesh.morphTargetInfluences){
      assert.ok(mesh.visible)
      assert.ok(mesh.morphTargetInfluences.every(Number.isFinite))
    }
    if(mesh.visible)continue
    const {position,surface,uv}=mesh.geometry.attributes
    for(let j=0;j<position.count;j+=13){
      mesh.getVertexPosition(j,a).applyMatrix4(mesh.matrixWorld)
      skin.getVertexPosition(cursor+j,b).applyMatrix4(skin.matrixWorld)
      assert.ok(a.distanceTo(b)<1e-6)
      if(surface){
        const target=skin.geometry.attributes
        for(let k=0;k<4;k++)assert.equal(surface.getComponent(j,k),target.surface.getComponent(cursor+j,k))
        assert.equal(uv.getX(j),target.uv.getX(cursor+j))
        assert.equal(uv.getY(j),target.uv.getY(cursor+j))
      }
    }
    cursor+=position.count
  }
  assert.equal(cursor,skin.geometry.attributes.position.count)
  return skin
}

test('near and portrait outfits keep morphs live through umbrella, photo and vehicle poses',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),player=person()
  scene.userData.weather={rain:{value:1}}
  const crowd=Array.from({length:6},(_,i)=>({obj:person(i+1)}))
  const parts=crowd.map(({obj},i)=>{
    obj.position.set(i-2,4,-4)
    scene.add(obj)
    return visible(obj)
  })
  const hero=visible(player)
  const update=installCrowdRenderer(crowd,player)
  const weather=installUmbrellas(scene,crowd)
  const palettes=[]
  for(const [step,distance] of [24,12,4,10,3].entries()){
    player.userData.animate(step*.1,3.4,false,false,.19)
    for(const {obj} of crowd){
      obj.userData.setRange(distance**2)
      obj.userData.animate(step*.1,1.3,false,false,.14)
    }
    update()
    weather(camera,step*.1)
    verify(player,hero,3)
    for(const [i,{obj}] of crowd.entries()){
      const skin=verify(obj,parts[i],distance<7?4:distance<19?3:1)
      palettes[i]??=skin.skeleton
      assert.equal(skin.skeleton,palettes[i])
    }
  }
  const hand=crowd[0].obj.getObjectByName('fore1').children.find(m=>m.isMesh)
  assert.equal(hand.morphTargetInfluences[0],.89)
  update(true,false)
  assert.deepEqual(visible(player),hero)
  assert.equal(visible(crowd[0].obj).length,4)
  update(true,true)
  for(const [i,{obj}] of crowd.entries())assert.deepEqual(visible(obj),parts[i])
  update(false,false)
  verify(player,hero,3)
  weather.dispose()
  update.dispose()
  assert.deepEqual(visible(player),hero)
})

test('rigid joint shading retains portrait and district shader hooks',t=>{
  const hero=person(),original=visible(hero)
  const material=original[0].material
  const before=material.onBeforeCompile,tag={value:.53}
  t.after(()=>{material.onBeforeCompile=before})
  const update=installCrowdRenderer([],hero)
  material.onBeforeCompile=(shader,renderer)=>{
    before.call(material,shader,renderer)
    shader.uniforms.district=tag
  }
  update()
  const skin=verify(hero,original,3)
  const shader={...T.ShaderLib.standard,uniforms:{}}
  skin.material.onBeforeCompile(shader)
  assert.ok(shader.uniforms.characterMoisture)
  assert.equal(shader.uniforms.district,tag)
  assert.match(shader.vertexShader,/attribute vec4 surface/)
  assert.match(shader.vertexShader,/getBoneMatrix\(skinIndex.x\)/)
  assert.match(shader.fragmentShader,/texture2D\(map,/)
  assert.notEqual(skin.material.customProgramCacheKey(),material.customProgramCacheKey())
  update.dispose()
})

test('an invisible pedestrian defers pose traversal until the first visible frame',()=>{
  const obj=person(3),scene=new T.Scene()
  scene.add(obj)
  const foot=obj.getObjectByName('foot1')
  scene.updateMatrixWorld()
  const first=foot.matrixWorld.clone()
  obj.visible=false
  obj.position.x=13
  scene.updateMatrixWorld()
  assert.ok(foot.matrixWorld.equals(first))
  obj.visible=true
  scene.updateMatrixWorld()
  assert.equal(foot.matrixWorld.elements[12],first.elements[12]+13)
})
