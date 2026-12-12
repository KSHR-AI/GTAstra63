import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {createCockpit} from '../src/cockpit.js'

test('the padded hood covers the stock housing shoulders and the spokes cover the stock wheel',()=>{
  const eye=new T.Vector3(-.4,1.16,.15)
  const {object,update}=createCockpit()
  const panel=object.getObjectByName('Instrument panel')
  const wheel=object.getObjectByName('Stitched steering rim')
  for(const variant of [0,1,2]){
    const {cabin}=car(0xe9b731,variant).userData
    cabin.add(object)
    update(0,0,variant,0)
    cabin.updateMatrixWorld()
    function firstOpaque(point){
      const direction=point.clone().sub(eye).normalize()
      return new T.Raycaster(eye,direction).intersectObject(cabin).find(hit=>!hit.object.material.transparent)
    }
    for(const side of [-1,1]){
      // Just inside the edge of the bevelled housing used for exterior views.
      for(const z of [-.599,-.54,-.486]){
        const point=new T.Vector3(-.4+.249*side,.8784,z)
        const hit=firstOpaque(point)
        assert.equal(hit.object,panel)
        assert.ok(hit.point.z>point.z)
        assert.equal(panel.geometry.attributes.surface.getZ(hit.face.a),variant===2?-1:-6)
      }
      for(const x of [.083,.117]){
        const spoke=wheel.localToWorld(new T.Vector3(x*side,0,.0055))
        const hit=firstOpaque(spoke)
        assert.equal(hit.object,wheel)
        assert.ok(hit.point.z>spoke.z)
      }
    }
  }
})

test('cockpit highlights retain the moving cabin frame and share one upholstery map',()=>{
  const cabin=new T.Group()
  const {object,update}=createCockpit()
  let grain
  cabin.add(object)
  for(const variant of [0,1,2,0]){
    cabin.rotation.set(.11,variant*1.23,-.03)
    update(11,.8,variant,1)
    cabin.updateMatrixWorld()
    const panel=object.getObjectByName('Instrument panel')
    const shader={...T.ShaderLib.standard,uniforms:{}}
    panel.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.cabWorld.value,object.matrixWorld)
    assert.equal(shader.uniforms.coupeCabin.value,variant===0)
    const samplers=source=>source.match(/uniform\s+sampler\w+\s+\w+/g)
    assert.deepEqual(samplers(shader.fragmentShader),[
      'uniform sampler2D upholsteryMap',...samplers(T.ShaderLib.standard.fragmentShader)
    ])
    const map=shader.uniforms.upholsteryMap.value
    grain??=map
    assert.equal(map,grain)
    assert.equal(map.image.data.byteLength,256*256*4)
    assert.equal(map.generateMipmaps,true)
    assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
    const wheel=object.getObjectByName('Stitched steering rim')
    assert.equal(shader.uniforms.wheelUp.value.x,Math.sin(wheel.rotation.z))
    assert.equal(object.children.length,5)
    let triangles=0
    object.traverse(mesh=>{
      if(!mesh.isMesh)return
      assert.ok(mesh.geometry.index)
      if(mesh.name!=='Driver mirror')assert.equal(mesh.material,panel.material)
      triangles+=mesh.geometry.index.count/3
    })
    assert.ok(triangles<14000)
  }
})
