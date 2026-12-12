import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Matrix4,Mesh,PerspectiveCamera,Scene,Vector3} from 'three'
import {shoreline,waterCamera,waterLevel} from '../src/water-reflection.js'

test('the reflected lens keeps the waterline registered and clips submerged geometry',()=>{
  const camera=new PerspectiveCamera(52,16/9,.1,1200)
  const {view,sync,matrix}=waterCamera()
  for(const [x,y,z] of [[0,4,-330],[6,2,-356],[-25,8,-291]]){
    camera.position.set(x,y,z)
    const point=new Vector3(10,waterLevel,-368)
    camera.lookAt(point)
    camera.updateMatrixWorld()
    assert.ok(sync(camera))
    assert.equal(view.position.y,2*waterLevel-y)
    point.x+=2
    const direct=point.clone().project(camera)
    const mirror=point.clone().applyMatrix4(matrix)
    assert.ok(Math.abs(direct.x-1.18*mirror.x)<1e-7)
    assert.ok(Math.abs(direct.y+1.18*mirror.y)<1e-7)
    assert.ok(mirror.z>=-1&&mirror.z<1)
    point.y-=.1
    assert.ok(point.project(view).z< -1)
  }
})

test('water updates are bounded, skip Air and inland views, and restore render state after failures',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(50,1.5,.1,800)
  const water=new Mesh()
  water.name='Bay water'
  const u=water.material.uniforms={waterImage:{value:null},waterReflection:{value:0},waterProjection:{value:new Matrix4()}}
  scene.add(water)
  let renders=0,cleared=false,broken=false,active=null,restore
  const renderer={
    domElement:{addEventListener(name,fn){restore=fn}},
    getClearColor:color=>color.set(0xaaaabb),getClearAlpha:()=>1,
    setClearColor:(color,alpha)=>{cleared=alpha===0},
    getRenderTarget:()=>active,setRenderTarget:t=>{active=t},
    shadowMap:{autoUpdate:true,needsUpdate:true},
    render(scene,view){
      renders++
      assert.ok(!view.layers.test(water.layers))
      assert.equal(this.shadowMap.autoUpdate,false)
      assert.equal(cleared,true)
      if(broken)throw Error('simulated failure')
    }
  }
  const capture=shoreline(scene)
  const sample=(name,seconds,z=-340)=>{
    Object.assign(scene.userData,{graphics:{name},seconds})
    camera.position.set(0,1,z)
    camera.updateMatrixWorld()
    capture(renderer,camera)
  }
  sample('air',1)
  sample('max',2,60)
  assert.equal(renders,0)
  sample('max',3)
  sample('max',3.02)
  assert.equal(renders,1)
  assert.equal(u.waterReflection.value,1)
  restore()
  sample('max',3.03)
  assert.equal(renders,2)
  const original=u.waterProjection.value.clone()
  camera.rotation.y=.8
  camera.updateMatrixWorld()
  capture(renderer,camera,true)
  assert.equal(renders,3)
  assert.notDeepEqual(u.waterProjection.value,original)
  camera.aspect=.35
  camera.updateProjectionMatrix()
  sample('max',3.1)
  assert.equal(u.waterImage.value.image.height,512)
  broken=true
  assert.throws(()=>sample('max',3.2),/simulated failure/)
  assert.equal(cleared,false)
  assert.equal(active,null)
  assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true})
  sample('air',3.22)
  assert.equal(u.waterImage.value,null)
  assert.equal(u.waterReflection.value,0)
})
