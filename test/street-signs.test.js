import test from 'node:test'
import assert from 'node:assert/strict'
import {OrthographicCamera,Raycaster,Scene,Vector3} from 'three'
import {props} from '../src/props.js'
import {height} from '../src/street-surface.js'
import {resetObstacles} from '../src/obstacles.js'

test('Hyde and Lombard read through the suffix from both sides of the pole',t=>{
  const previous=globalThis.document
  t.after(()=>{
    resetObstacles()
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const gradient={addColorStop(){}}
  const context=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},
    {get:(target,key)=>target[key]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const scene=new Scene(),camera=new OrthographicCamera(-16,16,16,-16,.1,160)
  camera.position.set(0,125,60)
  camera.rotation.x=-Math.PI/2
  camera.updateMatrixWorld()
  props(scene,height)
  scene.onBeforeRender(null,scene,camera)
  const panels=scene.children.find(m=>!m.isInstancedMesh&&m.material?.map?.image?.height===2048)
  const hardware=scene.children.filter(m=>m.isInstancedMesh&&m.visible&&m.layers.test(camera.layers)&&
    (m.geometry.type==='BoxGeometry'||m.geometry.type==='CylinderGeometry'))
  const {position,normal,uv}=panels.geometry.attributes
  let faces=0
  for(let i=0;i<position.count;i+=4){
    const left=new Vector3().fromBufferAttribute(position,i)
    const end=new Vector3().fromBufferAttribute(position,i+3)
    const center=left.clone().lerp(end,.5)
    if(Math.abs(center.x)>13||Math.abs(center.z-60)>13||left.distanceTo(end)<2)continue
    faces++
    const outward=new Vector3().fromBufferAttribute(normal,i)
    const right=new Vector3(outward.z,0,-outward.x)
    assert.ok(uv.getX(i)<uv.getX(i+1))
    // Probe each end of the lettering at cap height. A mast passing
    // through the metal blade used to hide the final letter in "St".
    for(const offset of [-.99,.99]){
      const eye=center.clone().addScaledVector(right,offset).addScaledVector(outward,3)
      eye.y+=.06
      const ray=new Raycaster(eye,outward.clone().negate(),0,3.01)
      const [hit]=ray.intersectObjects([...hardware,panels])
      assert.ok(hit?.object===panels,'a mounting piece hides the name')
    }
  }
  assert.equal(faces,8)
})
