import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {overlook} from '../src/overlook.js'
import {ground,wall} from '../src/world.js'
import {night} from '../src/daylight.js'
import {southWidth} from '../src/south-ridge.js'

test('stone lips track the three outer collision planes up to the promenade rail',()=>{
  const scene=new T.Scene()
  overlook(scene)
  const mesh=scene.getObjectByName('Overlook railing')
  const {position,normal}=mesh.geometry.attributes
  const v=new T.Vector3(),lip=new Set()
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    assert.ok(Math.max(Math.abs(x),z)>=294)
    assert.ok(z>=-299.421)
    assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<1e-5)
    if(Math.max(Math.abs(x),z)===294&&Math.abs(y-ground(x,z)-.445)<.0001){
      assert.equal(wall(x,Math.round(z*100)/100),false)
      assert.equal(wall(x,z,.01),true)
      lip.add([x,Math.round(z*100)].join())
    }
  }
  for(let u=-294;u<=294;u+=3){
    assert.equal(lip.has([u,29400].join()),Math.abs(u)>=southWidth)
    for(const x of [-294,294])assert.ok(lip.has([x,u*100].join()))
  }
  for(const x of [-294,294]){
    assert.ok(lip.has([x,-29942].join()))
    assert.ok(lip.has([x,-28600].join()))
  }
})

test('daylight, street lamps and headlights share the same material and narrow lens mask',()=>{
  const scene=new T.Scene()
  overlook(scene)
  const [mesh]=scene.children
  assert.equal(scene.children.length,1)
  assert.ok(mesh.receiveShadow&&mesh.material.isMeshStandardMaterial)
  const {map,bumpMap,roughnessMap,metalnessMap}=mesh.material
  assert.equal(map.colorSpace,T.SRGBColorSpace)
  assert.equal(bumpMap,roughnessMap)
  assert.equal(bumpMap,metalnessMap)
  const {data,width}=map.image
  let pixels=0
  for(let i=3;i<data.length;i+=4)if(data[i])pixels++
  assert.ok(pixels>1100&&pixels<1500)
  const center=4*(width*480+256)
  assert.ok(data[center]>data[center+1]&&data[center+1]>data[center+2])
  const shader={...T.ShaderLib.standard,uniforms:{}}
  mesh.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.overlookNight,night)
  assert.ok(shader.fragmentShader.includes('#include <opaque_fragment>'))
})

test('district view selects one short stretch nearby and simplifies the long view from the pier',()=>{
  const scene=new T.Scene(),sun=new T.DirectionalLight()
  sun.castShadow=true
  sun.position.set(290,32,20)
  sun.target.position.set(294,20,18)
  scene.add(sun,sun.target)
  scene.updateMatrixWorld()
  overlook(scene)
  const mesh=scene.getObjectByName('Overlook railing')
  const camera=new T.PerspectiveCamera(52,16/9,.04,2000)
  const geometry=mesh.geometry
  function draw(){
    camera.updateMatrixWorld()
    scene.onBeforeRender(null,scene,camera)
    return geometry.drawRange.count/3
  }
  camera.position.set(290,ground(290,18)+1.45,18)
  camera.lookAt(294,ground(294,18)+.55,18)
  const near=draw()
  assert.ok(near>0&&near<3000)
  assert.ok(mesh.castShadow)
  mesh.onBeforeShadow()
  assert.ok(geometry.drawRange.count>0&&geometry.drawRange.count<=near*3)
  mesh.onAfterShadow()
  assert.equal(geometry.drawRange.count,near*3)
  const version=geometry.index.version
  draw()
  assert.equal(geometry.index.version,version)
  camera.position.set(0,4,-335)
  camera.lookAt(0,4,0)
  const far=draw()
  assert.ok(far>near&&far<12000)
  assert.equal(mesh.castShadow,false)
  camera.lookAt(0,4,-380)
  assert.equal(draw(),0)
  assert.equal(mesh.visible,false)
})
