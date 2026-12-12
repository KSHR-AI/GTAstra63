import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {gardenLawn} from '../src/garden-lawn.js'
import {driveHalfWidth,height,pathCenter,terraces,windingCenter} from '../src/street-surface.js'

function setup(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,16/9,.06,2000)
  scene.userData.graphics={name:'max'}
  scene.userData.weather={wet:{value:0}}
  const update=gardenLawn(scene,height)
  function show(x,z,dir,time=0){
    camera.position.set(x,height(x,z)+1.8,z)
    const u=x+dir*8
    camera.lookAt(u,height(u,z),z)
    update(camera,time)
  }
  return {scene,meshes:scene.children,show}
}

test('wind-blown grass and daisies follow all four slopes and stay clear of the walks and masonry',()=>{
  const {meshes,show}=setup()
  assert.equal(meshes.length,2)
  for(const a of [-30,30])for(const b of [-30,-90]){
    show(a-Math.sign(a)*16,b,Math.sign(a))
    for(const {geometry:g,visible} of meshes){
      assert.ok(visible && g.instanceCount>10)
      const {root,turnSlope,tintRange,position}=g.attributes
      let extent=0
      for(let i=0;i<position.count;i++){
        // Account for the maximum amplitude of both oscillations.
        const sway=Math.max(0,position.getY(i))*.144*Math.hypot(1,.44)
        extent=Math.max(extent,Math.hypot(position.getX(i),position.getZ(i))+sway)
      }
      for(let i=0;i<g.instanceCount;i++){
        const x=root.getX(i),y=root.getY(i),z=root.getZ(i),r=root.getW(i)*extent
        assert.ok(Math.abs(y-height(x,z)-.16)<.00001)
        assert.ok(Math.abs(Math.hypot(turnSlope.getX(i),turnSlope.getY(i))-1)<1e-6)
        assert.ok(Math.abs(turnSlope.getW(i)-(height(x,z+.2)-height(x,z))/.2)<.00001)
        assert.ok(tintRange.getW(i)>4 && tintRange.getW(i)<=28)
        const center=a<0?windingCenter(z):pathCenter(a,z-b)
        assert.ok(Math.abs(x-center)>(a<0?driveHalfWidth:2)+.18+r*(a<0?1.6:3))
        assert.ok(Math.max(Math.abs(x-a),Math.abs(z-b))+r<18)
        assert.ok(!terraces.some(w=>x+r>w.left && x-r<w.right && z+r>w.front && z-r<w.back))
      }
    }
  }
})

test('static views keep their buffers, while camera cuts and quality changes repack a stable planting',()=>{
  const {scene,meshes,show}=setup()
  const snapshot=()=>meshes.map(({geometry:g})=>{
    const {data}=g.attributes.root
    return data.array.slice(0,g.instanceCount*data.stride)
  })
  const triangles=()=>meshes.reduce((n,m)=>n+m.geometry.instanceCount*m.geometry.index.count/3,0)
  const versions=()=>meshes.map(m=>m.geometry.attributes.root.data.version)
  const uniforms=meshes.map(mesh=>{
    assert.ok(mesh.receiveShadow && !mesh.castShadow && !mesh.material.transparent)
    const shader={...T.ShaderLib.lambert,uniforms:{}}
    mesh.material.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/transformed=root.xyz/)
    assert.equal(shader.uniforms.lawnWet,scene.userData.weather.wet)
    return shader.uniforms
  })
  show(0,74,-1)
  assert.ok(meshes.every(m=>!m.visible))
  show(-11,-36,-1)
  const original=snapshot(),initial=versions(),full=triangles()
  assert.ok(full>1000 && full<60000)
  show(-11,-36,-1,9)
  assert.deepEqual(versions(),initial)
  assert.ok(uniforms.every(u=>u.lawnTime.value===9))
  scene.userData.graphics.name='air'
  show(-11,-36,-1)
  assert.ok(triangles()<full && triangles()<35000)
  scene.userData.graphics.name='max'
  show(24,-90,1)
  show(-11,-36,-1)
  assert.deepEqual(snapshot(),original)
  show(-50,-36,-1)
  assert.ok(meshes.every(m=>!m.visible))
})
