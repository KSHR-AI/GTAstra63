import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { atmosphere } from '../src/sky.js'
import { bay } from '../src/bay.js'

function harbor(noon) {
  const scene = new T.Scene()
  const location = globalThis.location
  try {
    globalThis.location = {search: noon ? '?light=noon' : ''}
    const update = atmosphere(scene)
    bay(scene)
    scene.updateMatrixWorld()
    const water = scene.children.find(mesh => mesh.material?.uniforms?.waves)
    return {scene, update, water: water.material.uniforms}
  } finally {
    if (location === undefined) delete globalThis.location
    else globalThis.location = location
  }
}

test('the sun releases the active shadow target before each context is restored',()=>{
  const scene=new T.Scene(),canvas=new EventTarget()
  atmosphere(scene,canvas)
  const {shadow}=scene.children.find(node=>node.isDirectionalLight)
  for(let i=0;i<2;i++){
    const target=shadow.map=new T.WebGLRenderTarget()
    let disposals=0
    target.addEventListener('dispose',()=>disposals++)
    canvas.dispatchEvent(new Event('webglcontextlost'))
    assert.equal(disposals,1)
    canvas.dispatchEvent(new Event('webglcontextrestored'))
    assert.equal(disposals,1)
  }
})

test('both daylight settings keep the sky, water, and shadow direction in sync', () => {
  const camera = new T.PerspectiveCamera()
  for (const noon of [false, true]) {
    const {scene, update, water} = harbor(noon)
    const sun = scene.children.find(light => light.isDirectionalLight)
    const sky = scene.children.find(mesh => mesh.material?.uniforms?.field)
    const dir = scene.userData.sunDirection
    assert.equal(water.sun.value, dir)
    assert.equal(sky.material.uniforms.sun.value, dir)
    assert.equal(water.day.value, Number(noon))
    assert.ok(noon ? dir.y > .9 : dir.y > .25 && dir.y < .4 && dir.x < 0)
    for (const shadowSize of [2048, 1024]) {
      scene.userData.graphics = {shadowSize}
      camera.position.set(-3, 52, 78)
      update(camera, camera.position, 7.5)
      assert.equal(water.clock.value, 7.5)
      assert.equal(sky.material.uniforms.t.value, 7.5)
      assert.ok(sky.position.equals(camera.position))
      assert.ok(sun.position.clone().sub(sun.target.position).normalize().distanceTo(dir) < 1e-6)
      const right = new T.Vector3().crossVectors(sun.up, dir).normalize()
      const step = (sun.shadow.camera.right - sun.shadow.camera.left) / shadowSize
      const u = sun.target.position.dot(right) / step
      assert.ok(Math.abs(u - Math.round(u)) < 1e-6)
    }
  }
})

test('the reflected span lines up west of the channel and both approaches reach land', () => {
  const {scene, water} = harbor(false)
  const bridge = scene.getObjectByName('Suspension bridge')
  assert.ok(bridge.position.equals(water.bridgeCenter.value))
  assert.ok(bridge.scale.equals(water.bridgeScale.value))
  const normal = new T.Vector3(0,0,1).transformDirection(bridge.matrixWorld)
  assert.ok(water.bridgeNormal.value.distanceTo(new T.Vector2(normal.x,normal.z))<1e-7)
  const tower = bridge.localToWorld(new T.Vector3(160, 176, 0))
  const yaw = T.MathUtils.radToDeg(Math.atan2(tower.x + 2, 78 - tower.z))
  assert.ok(yaw > -8 && yaw < -6)
  const land = scene.children.find(mesh => mesh.isMesh && !mesh.isInstancedMesh && mesh.geometry.attributes.color)
  for (const end of [-640, 640]) {
    const deck = bridge.localToWorld(new T.Vector3(end, 45, 0))
    const ray = new T.Raycaster(new T.Vector3(deck.x, 200, deck.z), new T.Vector3(0, -1, 0))
    assert.ok(ray.intersectObject(land)[0]?.point.y > deck.y)
  }
  // Both edges of the approach disappear into the hillside behind the
  // eastern cable anchorage instead of emerging from a gap in the slope.
  for (const side of [-13,13]) {
    const deck=bridge.localToWorld(new T.Vector3(400,45,side))
    const ray=new T.Raycaster(new T.Vector3(deck.x,200,deck.z),new T.Vector3(0,-1,0))
    assert.ok(ray.intersectObject(land)[0]?.point.y>deck.y)
  }
  const fleet = scene.getObjectByName('Bay sailboats')
  const m = new T.Matrix4(), p = new T.Vector3()
  let distant = 0
  for (let i = 0; i < fleet.count; i++) {
    fleet.getMatrixAt(i, m)
    p.setFromMatrixPosition(m)
    if (Math.abs(p.x) > 60 || p.z > -460) continue
    const ray = new T.Raycaster(new T.Vector3(p.x, 200, p.z), new T.Vector3(0, -1, 0))
    assert.ok((ray.intersectObject(land)[0]?.point.y ?? -2) < -1)
    distant++
  }
  assert.ok(distant >= 3)
})

test('coast, water, wakes and sails share live weather uniforms through a squall', () => {
  const scene = new T.Scene()
  const weather=scene.userData.weather=Object.fromEntries(
    ['mist','cloud','rain','wet','time'].map(key=>[key,{value:0}])
  )
  atmosphere(scene)
  bay(scene)
  const material=name=>scene.getObjectByName(name).material
  function compile(name) {
    const shader={...T.ShaderLib.lambert,uniforms:{}}
    material(name).onBeforeCompile(shader)
    return shader.uniforms
  }
  const ocean=material('Bay water'),wakes=material('Hull reflections and wakes')
  const hills=compile('Bay headlands'),bridge=compile('Suspension bridge')
  for(const m of [ocean,wakes]){
    assert.equal(m.fog,true)
    assert.ok(m.uniforms.fogFar && m.uniforms.fogNear && m.uniforms.fogColor)
  }
  for(const u of [ocean.uniforms,wakes.uniforms,hills,bridge])assert.equal(u.bayMist,weather.mist)
  for(const u of [ocean.uniforms,compile('Bay sailboats'),bridge])assert.equal(u.bayCloud,weather.cloud)
  assert.equal(ocean.uniforms.bayRain,weather.rain)
  assert.equal(ocean.uniforms.bayTime,weather.time)
  assert.equal(hills.bayWet,weather.wet)
  weather.mist.value=.6
  weather.rain.value=1
  assert.equal(bridge.bayMist.value,.6)
  assert.equal(ocean.uniforms.bayRain.value,1)
})

test('shore and summit rings are joined by upward-facing triangles',()=>{
  const scene=new T.Scene()
  bay(scene)
  const land=scene.getObjectByName('Bay headlands').geometry
  const position=land.attributes.position
  const p=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
  for(let i=0;i<land.index.count;i+=3){
    p.fromBufferAttribute(position,land.index.getX(i))
    a.fromBufferAttribute(position,land.index.getX(i+1)).sub(p)
    b.fromBufferAttribute(position,land.index.getX(i+2)).sub(p)
    assert.ok(a.cross(b).y>0)
  }
})
