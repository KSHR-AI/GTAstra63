import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {night} from '../src/daylight.js'
import {harbor} from '../src/harbor.js'
import {pier} from '../src/pier.js'
import {wharfMaterial} from '../src/wharf-shops.js'
import {resetObstacles} from '../src/obstacles.js'

function shader(material){
  const template=material.isMeshLambertMaterial?T.ShaderLib.lambert:T.ShaderLib.standard
  const s={...template,uniforms:{}}
  material.onBeforeCompile(s)
  return s
}

test('port and starboard lamps follow hull motion and refresh when the clock is paused',t=>{
  const start=night.value
  t.after(()=>night.value=start)
  night.value=0
  const scene=new T.Scene()
  scene.userData.skyClock={value:0}
  let seed=15
  harbor(scene,()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),null)
  const lamps=scene.getObjectByName('Bay running lights')
  const {position,beacon,sector}=lamps.geometry.attributes
  assert.equal(position.count,4*scene.userData.boats.length)
  assert.equal(lamps.visible,false)
  const wakes=scene.getObjectByName('Hull reflections and wakes')
  for(const mesh of [lamps,wakes])assert.equal(mesh.material.uniforms.wharfNight,night)
  for(const name of ['Fishing cutter and crew','Distant fishing cutter','Bay sailboats']){
    assert.equal(shader(scene.getObjectByName(name).material).uniforms.wharfNight,night)
  }
  night.value=.56
  scene.onBeforeRender()
  assert.ok(lamps.visible)
  const first=position.array.slice()
  const p=new T.Vector3(),q=new T.Vector3(),m=new T.Matrix4()
  const hours=[0,32,66,107,160,225]
  for(const time of hours){
    scene.userData.skyClock.value=time
    scene.onBeforeRender()
    for(const boat of scene.userData.boats){
      const i=boat.index*4
      wakes.getMatrixAt(boat.index,m)
      m.invert()
      p.fromBufferAttribute(position,i).applyMatrix4(m)
      q.fromBufferAttribute(position,i+1).applyMatrix4(m)
      assert.ok(p.z<0 && q.z>0 && p.y>0 && q.y>0)
      assert.ok(beacon.getX(i)>beacon.getY(i))
      assert.ok(beacon.getX(i+1)<beacon.getY(i+1))
      for(const side of [0,1]){
        p.set(sector.getX(i+side),0,sector.getY(i+side)).transformDirection(m)
        assert.ok(Math.abs(p.x-.55557)<.0001)
        assert.ok(side?p.z>.83:p.z<-.83)
      }
    }
  }
  assert.notDeepEqual(position.array,first)
  night.value=0
  scene.onBeforeRender()
  assert.equal(lamps.visible,false)
  scene.userData.skyClock.value=0
  night.value=1
  scene.onBeforeRender()
  assert.deepEqual(position.array,first)
})

test('the pier, wet promenade and market share twilight without modifying city sidewalk material',t=>{
  const previous=globalThis.document,start=night.value
  t.after(()=>{
    resetObstacles()
    night.value=start
    if(previous)globalThis.document=previous
    else delete globalThis.document
  })
  resetObstacles()
  const empty=()=>{}
  const ctx=new Proxy({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    createLinearGradient:()=>({addColorStop:empty}),createRadialGradient:()=>({addColorStop:empty}),
    getImageData:()=>({data:new Uint8ClampedArray(0)})
  },{get:(c,k)=>c[k]??empty})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  night.value=0
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  camera.position.set(0,1.7,-342)
  const pavement=new T.MeshStandardMaterial()
  const wet={value:.47}
  scene.userData.weather={wet}
  pavement.onBeforeCompile=s=>{s.uniforms.pavingWet=wet}
  pier(scene,pavement)
  const pierGroup=scene.getObjectByName('Hyde Street Pier')
  const glow=scene.getObjectByName('Wharf lamp halos')
  const apron=pierGroup.children.find(m=>m.geometry?.parameters?.width===600)
  assert.equal(shader(apron.material).uniforms.pavingWet,wet)
  assert.equal(shader(pavement).uniforms.wharfNight,undefined)
  const decking=pierGroup.children.find(m=>m.geometry?.name==='Pier decking')
  assert.equal(shader(decking.material).uniforms.boardWet,wet)
  const sign=pierGroup.children.find(m=>m.material?.map?.image?.height===192)
  assert.ok(sign)
  const sides=new Set()
  const {normal}=sign.geometry.attributes
  for(let i=0;i<normal.count;i++)sides.add(normal.getZ(i))
  assert.deepEqual(sides,new Set([-1,1]))
  for(const material of [wharfMaterial(),decking.material,apron.material]){
    assert.equal(shader(material).uniforms.wharfNight,night)
  }
  assert.equal(glow.visible,false)
  night.value=1
  scene.onBeforeRender(null,scene,camera)
  assert.equal(glow.visible,true)
  night.value=0
  scene.onBeforeRender(null,scene,camera)
  assert.equal(glow.visible,false)
  assert.equal(scene.children.some(m=>m.isPointLight),false)
})
