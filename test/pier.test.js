import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {deckGeometry} from '../src/pier-deck.js'
import {pier} from '../src/pier.js'
import {ground} from '../src/world.js'
import {hitsObstacle,resetObstacles} from '../src/obstacles.js'

test('pier boards keep the walking datum and every bevel faces up',()=>{
  const board=deckGeometry()
  board.computeBoundingBox()
  const {min,max}=board.boundingBox
  assert.ok(min.x>=-8 && max.x<=8)
  assert.equal(min.z,-370)
  assert.equal(max.z,-300)
  assert.ok(min.y>.14 && Math.abs(max.y-.15)<1e-5)
  const {normal,uv}=board.attributes
  assert.ok(uv.array.every(v=>v>=0 && v<=1))
  for(let i=0;i<normal.count;i++)assert.ok(normal.getY(i)>.7)
})

test('pier passage and fixtures are independent of the near and distant models',t=>{
  const previous=globalThis.document
  t.after(()=>{
    resetObstacles()
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  resetObstacles()
  const ctx={
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData(){},fillRect(){},strokeRect(){},beginPath(){},arc(){},ellipse(){},
    moveTo(){},lineTo(){},fill(){},stroke(){},fillText(){}
  }
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  pier(scene,new T.MeshLambertMaterial())
  const apron=scene.getObjectByName('Promenade')
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  for(const x of [-5,-3.85,-3.5,-3.1,-2,0,2,3.1,3.5,3.85,5]){
    for(let z=-286.01;z>-289;z-=.125){
      ray.ray.origin.set(x,1,z)
      const [hit]=ray.intersectObject(apron)
      assert.ok(Math.abs(hit.point.y-ground(x,z))<1e-6,`apron at ${x}, ${z}`)
    }
  }
  function sample(name,z){
    scene.userData.graphics={name}
    camera.position.set(0,1.6,z)
    scene.onBeforeRender(null,scene,camera)
    let details=0,bevels=0
    scene.traverseVisible(m=>{
      if(m.geometry?.name==='Pier decking')bevels=m.geometry.index.count
      if(m.instanceMatrix?.usage!==T.DynamicDrawUsage)return
      if(name==='air')assert.equal(m.castShadow,false)
      details+=m.count
    })
    for(const x of [-4.3,0,4.3])for(let p=-300;p>=-368;p-=.25)assert.ok(!hitsObstacle(x,p,.4))
    for(const [x,p] of [[6.88,-317.34],[-7.1,-322.12],[6.85,-307.21],[7,-356.75]]) {
      assert.ok(hitsObstacle(x,p,.4))
    }
    return {details,bevels}
  }
  assert.deepEqual(sample('max',74),{details:0,bevels:0})
  const max=sample('max',-350),air=sample('air',-350)
  assert.ok(max.bevels>0 && air.bevels===max.bevels)
  assert.ok(air.details>0 && air.details<max.details)
  assert.deepEqual(sample('air',74),{details:0,bevels:0})
  assert.deepEqual(sample('max',-350),max)
})
