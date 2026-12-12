import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {night} from '../src/daylight.js'
import {streetReflections} from '../src/reflections.js'
import {wetReflections} from '../src/wet-reflection.js'
import {wetPaving} from '../src/wet-paving.js'
import {districtWeather} from '../src/weather.js'

function district(t) {
  const previous=night.value
  night.value=0
  t.after(()=>{night.value=previous})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,16/9,.1,2000)
  const weather=districtWeather('rain')
  const focus=new T.Vector3(0,0,-290)
  camera.position.copy(focus).add(new T.Vector3(0,2,5))
  camera.lookAt(focus)
  camera.updateMatrixWorld()
  Object.assign(scene.userData,{weather,pavementFocus:focus,sunDirection:new T.Vector3(.4,1,.5),
    graphics:{name:'max'},seconds:0})
  scene.fog=new T.Fog(0x212c41,4,320)
  const fill=new T.HemisphereLight(0x9cbee0,0x84767a,.27)
  const windows=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),1)
  windows.material.userData.nightReflection=true
  windows.userData.streetReflection=true
  windows.setMatrixAt(0,new T.Matrix4().makeTranslation(0,3,-296))
  const bulbs=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2)
  bulbs.userData.nightReflection=true
  bulbs.setMatrixAt(0,new T.Matrix4().makeTranslation(0,5,-302))
  bulbs.setMatrixAt(1,new T.Matrix4().makeTranslation(230,5,-290))
  const halo=new T.Mesh()
  halo.userData.nightReflection=true
  const cafe=new T.Group(),shell=new T.Mesh()
  cafe.name='Sunset Coffee'
  cafe.position.copy(focus)
  cafe.add(new T.Group(),shell)
  scene.add(fill,new T.DirectionalLight(),windows,bulbs,halo,cafe)
  const cars=[0,12,70].map(x=>{
    const obj=new T.Group()
    obj.userData.reflectionMaterials=[new T.MeshPhysicalMaterial()]
    obj.userData.lamps={power:{value:1},brake:{value:.33}}
    obj.position.copy(focus).x=x
    return {obj,p:obj.position}
  })
  const frames=[]
  let target=null,face
  const renderer={
    domElement:new EventTarget(),extensions:{has:()=>true},coordinateSystem:T.WebGLCoordinateSystem,
    shadowMap:{autoUpdate:true,needsUpdate:true},
    setRenderTarget(t,f){target=t;face=f},
    getRenderTarget:()=>target,
    render(local){
      const copy=local.children.find(m=>m.geometry===bulbs.geometry)
      frames.push({
        face,ambient:local.children.find(m=>m.isHemisphereLight).intensity,
        lit:local.children.some(m=>m.material===windows.material),
        halos:local.children.includes(halo),shell:local.children.includes(shell),
        bulbs:copy?.visible ? copy.count : 0,
        traffic:local.getObjectByName('Reflected traffic')?.count ?? 0
      })
    }
  }
  return {scene,weather,camera,renderer,cars,frames,bulbs,shell,cafe}
}

test('a parked vehicle drops stale daylight and captures nearby lamp batches one face at a time',t=>{
  const {scene,camera,renderer,cars,frames,bulbs,cafe,shell}=district(t)
  const reflect=streetReflections(renderer,scene,camera,cars)
  const shader={uniforms:{},fragmentShader:T.ShaderLib.physical.fragmentShader}
  cars[0].obj.userData.reflectionMaterials[0].onBeforeCompile(shader)
  assert.equal(shader.uniforms.probeNight,night)
  reflect(cars[0])
  assert.equal(frames.length,6)
  assert.equal(frames[0].lit,false)
  assert.equal(frames[0].halos,false)
  assert.equal(frames[0].ambient,.74)
  night.value=1
  for(let i=0;i<6;i++){
    scene.userData.seconds+=1/60
    reflect(cars[0])
    assert.equal(frames.length,7+i)
    const frame=frames.at(-1)
    assert.equal(frame.face,i)
    assert.equal(frame.ambient,.27)
    assert.equal(frame.lit,true)
    assert.equal(frame.halos,true)
    assert.equal(frame.bulbs,1)
    assert.equal(frame.shell,true)
    assert.equal(frame.traffic,6,'only one adjacent car')
    if(i<5)assert.equal(cars[0].reflection.value,0)
  }
  assert.equal(bulbs.count,2)
  assert.equal(shell.parent,cafe)
  assert.ok(cars[0].reflection.value>.9)
  assert.equal(shader.uniforms.streetPrevious.value,null)
  reflect(cars[0])
  assert.equal(frames.length,12)
  scene.userData.seconds+=1
  reflect(cars[0])
  assert.equal(frames.length,13)
})

test('night transitions invalidate a wet frame immediately, and Air keeps only the environment',t=>{
  const {scene,weather,camera,renderer,frames}=district(t)
  const capture=wetReflections(scene)
  const materials={asphalt:new T.MeshPhysicalMaterial()}
  wetPaving(materials,weather)
  const shader={uniforms:{},fragmentShader:T.ShaderLib.physical.fragmentShader}
  materials.asphalt.onBeforeCompile(shader)
  assert.equal(shader.uniforms.pavingNight,night)
  capture(renderer,camera)
  assert.equal(frames[0].halos,false)
  night.value=1
  capture(renderer,camera)
  assert.equal(frames.length,2)
  assert.equal(frames[1].halos,true)
  assert.equal(frames[1].shell,true)
  assert.equal(frames[1].bulbs,1)
  capture(renderer,camera)
  assert.equal(frames.length,2)
  scene.userData.graphics.name='air'
  capture(renderer,camera)
  assert.equal(shader.uniforms.streetMirror.value,null)
  assert.equal(shader.uniforms.mirrorStrength.value,0)
})

test('the promenade retains concrete absorption when Three clones a physical material',()=>{
  const weather=districtWeather('rain')
  const {sidewalk}=wetPaving({sidewalk:new T.MeshPhysicalMaterial()},weather)
  const apron=sidewalk.clone()
  apron.onBeforeCompile=sidewalk.onBeforeCompile
  const shader={uniforms:{},fragmentShader:T.ShaderLib.physical.fragmentShader}
  apron.onBeforeCompile(shader)
  assert.equal(shader.uniforms.pavingAbsorption.value,.43)
  assert.equal(shader.uniforms.pavingWet,weather.wet)
  assert.match(shader.fragmentShader,/uniform float [^;]*pavingAbsorption;/)
  assert.doesNotMatch(shader.fragmentShader,/PAVING_ABSORPTION/)
})
