import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {streetReflections} from '../src/reflections.js'

function setup() {
  const scene=new T.Scene()
  scene.fog=new T.Fog(0xffffff)
  scene.userData.sunDirection=new T.Vector3(1,1,1)
  scene.userData.graphics={name:'air'}
  scene.add(new T.DirectionalLight())
  const houses=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),3)
  houses.userData.streetReflection=true
  for(const [i,x] of [10,60,240].entries()) {
    houses.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,0))
    houses.setColorAt(i,new T.Color(i/3,1,1))
  }
  scene.add(houses)
  const cars=[0,10,90].map(x=>{
    const obj=new T.Group()
    obj.userData.reflectionMaterials=[new T.MeshStandardMaterial()]
    return {obj,p:obj.position.set(x,0,0)}
  })
  let target=null,face=0
  const frames=[]
  const renderer={
    domElement:new EventTarget(),extensions:{has:()=>false},coordinateSystem:T.WebGLCoordinateSystem,
    setRenderTarget(t,f){target=t;face=f},
    getRenderTarget(){return target},
    render(local){
      frames.push({face,target,mips:target.texture.mipmapsAutoUpdate,
        count:local.children.find(m=>m.isInstancedMesh).count})
    }
  }
  const reflect=streetReflections(renderer,scene,new T.PerspectiveCamera(),cars)
  const material=cars[0].obj.userData.reflectionMaterials[0]
  const shader={fragmentShader:'#include <envmap_physical_pars_fragment>',uniforms:{}}
  material.onBeforeCompile(shader,renderer)
  return {scene,cars,reflect,shader,frames,renderer}
}

test('Air skips neighbourhood captures and toggling off Max releases the cubemaps',()=>{
  const {scene,cars,reflect,shader,frames,renderer}=setup()
  assert.match(shader.fragmentShader,/textureLod\(streetMap/)
  reflect(cars[0])
  assert.equal(frames.length,0)
  scene.userData.graphics.name='max'
  reflect(cars[0])
  assert.deepEqual(frames.map(f=>f.face),[0,1,2,3,4,5])
  assert.deepEqual(frames.map(f=>f.mips),[false,false,false,false,false,true])
  assert.ok(frames.every(f=>f.count===1))
  assert.ok(cars[0].reflection.value>cars[1].reflection.value && cars[1].reflection.value>0)
  assert.equal(cars[2].reflection.value,0)
  assert.equal(renderer.getRenderTarget(),null)
  reflect(cars[0])
  assert.equal(frames.length,6)
  let released=false
  frames[0].target.addEventListener('dispose',()=>{released=true})
  scene.userData.graphics.name='air'
  reflect(cars[0])
  assert.ok(released)
  assert.equal(shader.uniforms.streetMap.value,null)
  assert.ok(cars.every(car=>car.reflection.value===0))
})

test('a moving coupe captures one face at a time and blends only complete maps',()=>{
  const {scene,cars,reflect,shader,frames,renderer}=setup()
  scene.userData.graphics.name='max'
  reflect(cars[0])
  const {streetMap,streetPrevious,streetBlend}=shader.uniforms
  const start=streetMap.value
  cars[0].p.x=5
  for(let i=1;i<=6;i++){
    reflect(cars[0])
    assert.equal(frames.length,6+i)
    assert.equal(frames.at(-1).count,2)
    assert.equal(streetMap.value===start,i<6)
  }
  assert.equal(streetPrevious.value,start)
  scene.userData.seconds=.04
  reflect(cars[0])
  assert.ok(streetBlend.value>0 && streetBlend.value<1)
  scene.userData.seconds=.1
  reflect(cars[0])
  assert.equal(streetPrevious.value,null)
  assert.equal(streetBlend.value,1)
  const disposed=[]
  for(const target of new Set(frames.map(frame=>frame.target))){
    target.addEventListener('dispose',()=>disposed.push(target))
  }
  renderer.domElement.dispatchEvent(new Event('webglcontextlost'))
  assert.equal(new Set(disposed).size,2)
  renderer.domElement.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(streetMap.value,null)
  reflect(cars[0])
  assert.equal(frames.length,18)
  reflect(cars[2])
  assert.equal(frames.length,24)
  assert.equal(cars[0].reflection.value,0)
})

test('a parked car tracks daylight and discards an unfinished capture after a time jump',()=>{
  const {scene,cars,reflect,frames,shader}=setup()
  scene.userData.graphics.name='max'
  const sun=scene.userData.sunDirection
  sun.set(0,1,0)
  reflect(cars[0])
  const first=shader.uniforms.streetMap.value
  sun.set(.02,1,0).normalize()
  reflect(cars[0])
  assert.equal(frames.length,6)
  sun.set(.055,1,0).normalize()
  reflect(cars[0])
  reflect(cars[0])
  sun.set(1,.2,0).normalize()
  for(let i=0;i<5;i++)reflect(cars[0])
  assert.equal(shader.uniforms.streetMap.value,first)
  reflect(cars[0])
  assert.deepEqual(frames.slice(6).map(f=>f.face),[0,1,0,1,2,3,4,5])
  assert.notEqual(shader.uniforms.streetMap.value,first)
  scene.userData.seconds=2
  reflect(cars[0])
  assert.equal(frames.length,14)
})

test('a parked car captures the changed sky once and releases the previous reflection',()=>{
  const {scene,cars,reflect,frames,shader}=setup()
  scene.userData.graphics.name='max'
  const cloud={value:0}
  scene.userData.weather={cloud,wet:{value:.6}}
  reflect(cars[0])
  const first=shader.uniforms.streetMap.value
  cloud.value=.11
  reflect(cars[0])
  assert.equal(frames.length,6)
  cloud.value=.78
  for(let i=0;i<6;i++)reflect(cars[0])
  assert.equal(frames.length,12)
  assert.notEqual(shader.uniforms.streetMap.value,first)
  scene.userData.seconds=2
  reflect(cars[0])
  assert.equal(shader.uniforms.streetPrevious.value,null)
  assert.equal(frames.length,12)
})
