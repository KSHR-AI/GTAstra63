import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {wetReflections} from '../src/wet-reflection.js'
import {streetReflections} from '../src/reflections.js'
import {height} from '../src/street-surface.js'

function setup(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,16/9,.06,2000)
  const pavement={
    image:{value:null},projection:{value:new T.Matrix4()},
    plane:{value:new T.Vector4(0,1,0,0)},strength:{value:0}
  }
  const weather={wet:{value:1},time:{value:0},pavement}
  const focus=new T.Vector3()
  Object.assign(scene.userData,{weather,graphics:{name:'max'},pavementFocus:focus})
  const previous={},frames=[]
  let target=previous
  const renderer={
    domElement:new EventTarget(),extensions:{has:()=>true},
    shadowMap:{autoUpdate:true,needsUpdate:true},
    getRenderTarget:()=>target,setRenderTarget:t=>{target=t},
    render(local,view){
      assert.equal(pavement.image.value,null)
      assert.equal(pavement.strength.value,0)
      assert.deepEqual(this.shadowMap,{autoUpdate:false,needsUpdate:false})
      frames.push({local,view,target})
    }
  }
  const capture=wetReflections(scene)
  function aim(x,z){
    focus.set(x,height(x,z),z)
    camera.position.set(x+1,height(x+1,z+5)+2,z+5)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
  }
  aim(0,-290)
  function draw(time){
    weather.time.value=time
    capture(renderer,camera)
    assert.equal(renderer.getRenderTarget(),previous)
    assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true})
    return frames.at(-1)
  }
  return {scene,camera,focus,aim,weather,pavement,renderer,previous,frames,draw}
}

test('pavement registration follows the player across crests and cross slopes',()=>{
  const {camera,aim,focus,draw,pavement}=setup()
  let time=0
  for(const [x,z] of [[0,-290],[0,64],[-109,-30],[60,42],[180,120]]){
    aim(x,z)
    const original=camera.matrixWorld.clone()
    const {view}=draw(++time)
    const plane=new T.Plane().setComponents(...pavement.plane.value)
    assert.ok(Math.abs(plane.distanceToPoint(focus))<1e-8)
    assert.ok(Math.abs(plane.distanceToPoint(camera.position)+plane.distanceToPoint(view.position))<1e-8)
    const point=plane.projectPoint(focus.clone().add(new T.Vector3(1,0,-1)),new T.Vector3())
    const screen=point.clone().project(camera)
    const reflected=point.clone().applyMatrix4(pavement.projection.value)
    assert.ok(Math.abs(screen.x-1.12*reflected.x)<1e-7)
    assert.ok(Math.abs(screen.y+1.12*reflected.y)<1e-7)
    assert.ok(reflected.z>=-1 && reflected.z<1)
    assert.ok(point.addScaledVector(plane.normal,-.1).project(view).z< -1)
    assert.ok(camera.matrixWorld.equals(original))
  }
})

test('capture borrows nearby actors and culls a separate copy of the building shells',()=>{
  const {scene,draw,focus,renderer}=setup()
  const street=new T.Mesh(),hero=new T.LOD(),walker=new T.Group()
  walker.userData.animate=()=>{}
  walker.position.copy(focus)
  walker.add(new T.Mesh())
  hero.position.copy(focus)
  hero.addLevel(new T.Mesh(),0)
  hero.addLevel(new T.Mesh(),25)
  const shells=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),2)
  shells.userData.streetReflection=true
  shells.setMatrixAt(0,new T.Matrix4().makeTranslation(0,2,60))
  shells.setMatrixAt(1,new T.Matrix4().makeTranslation(0,1,-298))
  const before=shells.instanceMatrix.array.slice()
  scene.add(street,hero,walker,shells)
  const {local,target}=draw(1)
  assert.equal(target.texture.generateMipmaps,true)
  assert.equal(target.texture.type,T.HalfFloatType)
  assert.ok(!local.children.includes(street))
  assert.ok(local.children.includes(walker.children[0]))
  assert.ok(local.children.includes(hero.children[0]))
  assert.ok(!local.children.includes(hero.children[1]))
  assert.equal(hero.children[1].visible,true)
  assert.equal(hero.children[0].parent,hero)
  const reflected=local.children.find(node=>node.isInstancedMesh)
  assert.equal(reflected.count,1)
  assert.equal(reflected.instanceMatrix.array[14],-298)
  assert.equal(shells.count,2)
  assert.deepEqual(shells.instanceMatrix.array,before)
  const umbrellas=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),1)
  umbrellas.userData.wetReflection=true
  scene.add(umbrellas)
  assert.ok(draw(1.1).local.children.includes(umbrellas))
  umbrellas.visible=false
  assert.ok(!draw(1.2).local.children.includes(umbrellas))

  const disposed=[]
  for(const resource of [target,reflected,shells,shells.geometry,shells.material]){
    resource.addEventListener('dispose',()=>disposed.push(resource))
  }
  renderer.domElement.dispatchEvent(new Event('webglcontextlost'))
  assert.equal(disposed.length,2)
  assert.ok(disposed.includes(target) && disposed.includes(reflected))
})

test('the mirror sees the live sky and a completed car cube without sampling its own target',()=>{
  const {scene,camera,focus,weather,pavement,renderer,draw}=setup()
  const sky=new T.Mesh(new T.SphereGeometry(1500),new T.ShaderMaterial({uniforms:{t:weather.time}}))
  sky.name='Marine sky'
  const car=new T.LOD(),body=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
  car.position.copy(focus)
  car.addLevel(body,0)
  car.userData.reflectionMaterials=[body.material]
  scene.fog=new T.Fog(0xffffff,10,600)
  scene.userData.sunDirection=new T.Vector3(1,1,1)
  scene.add(sky,car,new T.DirectionalLight())
  renderer.coordinateSystem=T.WebGLCoordinateSystem
  const vehicle={obj:car,p:car.position}
  const probe=streetReflections(renderer,scene,camera,[vehicle])
  const shader={uniforms:{},fragmentShader:'#include <envmap_physical_pars_fragment>'}
  body.material.onBeforeCompile(shader,renderer)
  const render=renderer.render.bind(renderer)
  renderer.render=()=>assert.ok(renderer.getRenderTarget().isWebGLCubeRenderTarget)
  probe(vehicle)
  const cube=shader.uniforms.streetMap.value
  assert.ok(cube.isCubeTexture)
  renderer.render=(local,view)=>{
    assert.ok(local.children.includes(body))
    assert.equal(local.getObjectByName('Marine sky').material,sky.material)
    assert.equal(shader.uniforms.streetMap.value,cube)
    assert.notEqual(cube,renderer.getRenderTarget().texture)
    render(local,view)
  }
  draw(.1)
  draw(.2)
  assert.notEqual(pavement.image.value,cube)
})

test('Air and dry conditions release the mirror, cuts and context recovery bypass the update cap',()=>{
  const {scene,renderer,camera,frames,weather,pavement,previous,draw}=setup()
  scene.userData.graphics.name='air'
  draw(0)
  scene.userData.graphics.name='max'
  weather.wet.value=0
  draw(.1)
  assert.equal(frames.length,0)
  weather.wet.value=1
  const {target}=draw(.2)
  draw(.21)
  assert.equal(frames.length,1)
  camera.position.x+=5
  draw(.22)
  renderer.domElement.dispatchEvent(new Event('webglcontextrestored'))
  draw(.225)
  draw(.1)
  assert.equal(frames.length,4)
  let released=false
  target.addEventListener('dispose',()=>{released=true})
  weather.wet.value=0
  draw(.2)
  assert.ok(released)
  assert.equal(pavement.image.value,null)
  weather.wet.value=1
  renderer.render=()=>{throw Error('simulated')}
  assert.throws(()=>draw(.3),/simulated/)
  assert.equal(pavement.strength.value,0)
  assert.equal(renderer.getRenderTarget(),previous)
  assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true})
})
