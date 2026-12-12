import test from 'node:test'
import assert from 'node:assert/strict'
import {LinearMipmapLinearFilter, PerspectiveCamera, Scene} from 'three'
import {bay} from '../src/bay.js'
import {shoreline} from '../src/water-reflection.js'

test('wave mips transfer slope energy from moving normals into unresolved roughness',()=>{
  const scene=new Scene()
  bay(scene)
  const waves=scene.getObjectByName('Bay water').material.uniforms.waves.value
  assert.equal(waves.generateMipmaps,true)
  assert.equal(waves.minFilter,LinearMipmapLinearFilter)
  const {data,width,height}=waves.image
  // Average the stored channels before decoding, as the mip sampler does.
  function energy(size){
    let resolved=0,unresolved=0
    for(let y=0;y<height;y+=size)for(let x=0;x<width;x+=size){
      let dx=0,dy=0,moment=0
      for(let j=y;j<y+size;j++)for(let i=x;i<x+size;i++){
        const at=(i+j*width)*4
        dx+=(data[at]-128)/255
        dy+=(data[at+1]-128)/255
        moment+=data[at+2]/510
      }
      const slope=(dx*dx+dy*dy)/(size*size)
      resolved+=slope
      unresolved+=Math.max(0,moment-slope)
    }
    return [resolved/(width*height),unresolved/(width*height)]
  }
  const [near,error]=energy(1)
  assert.ok(near>.01&&error<.001)
  const [medium,soft]=energy(8),[far,rough]=energy(32)
  assert.ok(near>medium&&medium>far&&far<.1*near)
  assert.ok(error<soft&&soft<rough)
  assert.ok(Math.abs(near-medium-soft)<.001)
  assert.ok(Math.abs(near-far-rough)<.001)
})

test('Max filters one mirror capture and recovers the mip chain after resize and context restore',()=>{
  const scene=new Scene()
  bay(scene)
  const {waterImage}=scene.getObjectByName('Bay water').material.uniforms
  const capture=shoreline(scene)
  const camera=new PerspectiveCamera(52,16/9,.1,1200)
  camera.position.set(0,2,-350)
  camera.updateMatrixWorld()
  const events=new EventTarget()
  let active=null,draws=0
  const renderer={
    domElement:events,shadowMap:{},
    getClearAlpha:()=>1,getClearColor(){},setClearColor(){},
    getRenderTarget:()=>active,setRenderTarget:target=>{active=target},
    render(){
      draws++
      assert.ok(active.texture===waterImage.value)
      assert.equal(active.texture.generateMipmaps,true)
      assert.equal(active.texture.minFilter,LinearMipmapLinearFilter)
    }
  }
  scene.userData.graphics={name:'max'}
  scene.userData.seconds=20
  capture(renderer,camera)
  const first=waterImage.value
  capture(renderer,camera)
  assert.equal(draws,1)
  events.dispatchEvent(new Event('webglcontextrestored'))
  camera.aspect=1
  camera.updateProjectionMatrix()
  capture(renderer,camera)
  assert.equal(draws,2)
  assert.ok(first===waterImage.value)
  assert.equal(first.image.width,first.image.height)
  scene.userData.graphics.name='air'
  capture(renderer,camera)
  assert.equal(draws,2)
  assert.equal(waterImage.value,null)
  scene.userData.graphics.name='max'
  capture(renderer,camera)
  assert.equal(draws,3)
  assert.ok(waterImage.value!==first)
})
