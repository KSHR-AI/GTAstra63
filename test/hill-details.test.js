import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Scene,Vector3,Vector4} from 'three'
import {screenProjection} from '../src/contact-light.js'
import {hillDetails} from '../src/hill-details.js'

test('contact taps recover view positions for foot, chase, and portrait lenses',()=>{
  const projection=new Vector4()
  for(const [fov,aspect,near,far,zoom] of [[45,16/9,.06,2000,1],[60,16/10,.03,500,1],[67,.62,.09,800,1.8]]){
    const camera=new PerspectiveCamera(fov,aspect,near,far)
    camera.zoom=zoom
    camera.updateProjectionMatrix()
    const {x,y,z,w}=screenProjection(projection,camera)
    for(const d of [near,.3,3.5,64]){
      const point=new Vector3(.23*d*x,-.32*d*y,-d)
      const ndc=point.clone().project(camera)
      const depth=z/(w-(ndc.z+1)*.5)
      const recovered=new Vector3(ndc.x*.5*x,ndc.y*.5*y,-1).multiplyScalar(depth)
      assert.ok(recovered.distanceTo(point)<1e-8)
    }
  }
})

test('Russian Hill trim respects view direction, range and live quality changes',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(46,16/9,.06,2000)
  hillDetails(scene)
  const roof=scene.getObjectByName('Hyde • eaves and chimneys')
  const curb=scene.getObjectByName('Hyde • enamel and cast iron')
  assert.equal(roof.material,curb.material)
  function render(name,z,target=58){
    scene.userData.graphics={name}
    camera.position.set(-1.6,54,z)
    camera.lookAt(0,52,target)
    camera.updateMatrixWorld()
    scene.onBeforeRender(null,scene,camera)
    assert.equal(roof.castShadow,name==='max')
    assert.equal(curb.castShadow,roof.castShadow)
    return [roof.visible,curb.visible]
  }
  assert.deepEqual(render('max',76),[true,true])
  assert.deepEqual(render('air',76),[true,true])
  assert.deepEqual(render('air',108),[true,false])
  assert.deepEqual(render('max',108),[true,true])
  assert.deepEqual(render('max',129),[true,false])
  assert.deepEqual(render('air',129),[false,false])
  assert.deepEqual(render('max',160),[false,false])
  assert.deepEqual(render('max',76,120),[false,false])
})
