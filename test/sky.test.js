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
  const tower = bridge.localToWorld(new T.Vector3(160, 176, 0))
  const yaw = T.MathUtils.radToDeg(Math.atan2(tower.x + 2, 78 - tower.z))
  assert.ok(yaw > -8 && yaw < -6)
  const land = scene.children.find(mesh => mesh.isMesh && !mesh.isInstancedMesh && mesh.geometry.attributes.color)
  for (const end of [-640, 640]) {
    const deck = bridge.localToWorld(new T.Vector3(end, 45, 0))
    const ray = new T.Raycaster(new T.Vector3(deck.x, 200, deck.z), new T.Vector3(0, -1, 0))
    assert.ok(ray.intersectObject(land)[0]?.point.y > deck.y)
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
