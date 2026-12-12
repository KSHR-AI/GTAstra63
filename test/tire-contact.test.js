import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {radius} from '../src/car-model.js'

function setup(variant=0,id=variant){
  const vehicle=car(0xe6aa32,variant,id)
  const wheels=vehicle.getObjectByProperty('isInstancedMesh',true)
  const grid=vehicle.levels[0].object.children.find(node=>node.material?.isShaderMaterial)
  const shader={...T.ShaderLib.standard,uniforms:{}}
  wheels.material.onBeforeCompile(shader)
  const depth={...T.ShaderLib.depth,uniforms:{}}
  wheels.customDepthMaterial.onBeforeCompile(depth)
  assert.equal(depth.uniforms.tireSink,shader.uniforms.tireSink)
  assert.match(depth.vertexShader,/transformed \+= tireOffset/)
  const {drive,contact}=vehicle.userData
  const run=(speed,steer,acceleration)=>{
    for(let frame=0;frame<120;frame++)drive(1/60,speed,steer,acceleration)
  }
  return {wheels,grid:grid.material.uniforms,sink:shader.uniforms.tireSink.value,run,contact}
}

test('sprung tire loads transfer under braking and cornering, then settle at rest',()=>{
  for(const variant of [0,1,2]){
    const {run,sink,wheels,contact}=setup(variant)
    const parked=setup(variant)
    assert.equal(wheels.geometry,parked.wheels.geometry)
    assert.notEqual(sink,parked.sink)
    const rest=sink[0]
    run(16,0,-12)
    assert.ok(sink[0]>rest && sink[2]<rest)
    assert.equal(sink[0],sink[1])
    run(16,0,10)
    assert.ok(sink[0]<rest && sink[2]>rest)
    run(13,1,0)
    assert.ok(sink[0]>rest && sink[1]<rest && sink[2]>rest && sink[3]<rest)
    run(13,-1,0)
    assert.ok(sink[0]<rest && sink[1]>rest)
    assert.ok(parked.sink.every(v=>v===rest))
    run(0,0,0)
    assert.ok(sink.every(v=>Math.abs(v-rest)<1e-5))
    contact(.018,-.018,-.018,.018)
    assert.ok(sink[0]>rest && sink[3]>rest && sink[1]<rest && sink[2]<rest)
  }
})

test('close contact shadows share the load and the independent front axle directions',()=>{
  const m=new T.Matrix4()
  for(const [variant,id] of [[0,0],[2,59]]){
    const {run,sink,grid,wheels}=setup(variant,id)
    assert.equal(grid.tireSink.value,sink)
    for(const turn of [-1,1]){
      run(5,turn,-8)
      const axes=grid.frontAxes.value
      assert.ok(Math.abs(Math.abs(axes[1])-Math.abs(axes[3]))>.05)
      for(let i=0;i<2;i++){
        wheels.getMatrixAt(i,m)
        assert.equal(axes[2*i],m.elements[0])
        assert.equal(axes[2*i+1],m.elements[2])
      }
    }
  }
})

test('the crown spans the flat patch even at minimum load, with no normal seam at a revolution',()=>{
  for(const variant of [0,1,2]){
    const {wheels,contact,sink}=setup(variant)
    contact(-.12,.12,.12,-.12)
    const {position,normal}=wheels.geometry.attributes
    const crown=[]
    for(let i=0;i<position.count;i++){
      const y=position.getY(i),z=position.getZ(i),r=Math.hypot(y,z)
      if(r<.231)continue
      assert.ok(Math.abs(y*normal.getZ(i)-z*normal.getY(i))<1e-6)
      if(Math.abs(radius-r)<1e-6)crown.push([y,z])
    }
    // The shader blends from the flat part to the rolling shoulder as
    // the rise above the road approaches half the available deflection.
    for(let i=0;i<360;i++){
      const a=i*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a)
      let lo=Infinity,hi=-Infinity
      for(const [y,z] of crown){
        const rise=radius+y*cos-z*sin
        if(rise>sink[0]*(.5-T.MathUtils.smoothstep(rise,0,.133)))continue
        const along=y*sin+z*cos
        lo=Math.min(lo,along)
        hi=Math.max(hi,along)
      }
      assert.ok(lo<=1e-6 && hi>=-1e-6 && hi-lo>.05)
    }
  }
})
