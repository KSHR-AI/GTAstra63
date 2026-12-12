import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bay} from '../src/bay.js'
import {shoreline,waterCamera} from '../src/water-reflection.js'
import {staticView} from '../src/visibility.js'

function setup(){
  const scene=new T.Scene()
  scene.userData.skyClock={value:0}
  bay(scene)
  shoreline(scene)
  scene.updateMatrixWorld()
  const land=scene.getObjectByName('Bay headlands')
  const city=scene.getObjectByName('Bayside buildings')
  const span=scene.getObjectByName('Suspension bridge')
  const coast=scene.getObjectByName('Waterfront silhouette')
  const camera=new T.PerspectiveCamera(52,16/9,.06,2000)
  function draw(view=camera){
    view.updateMatrixWorld()
    scene.onBeforeRender(null,scene,view)
    return new T.Frustum().setFromProjectionMatrix(new T.Matrix4()
      .multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse))
  }
  return {scene,land,city,span,coast,camera,draw}
}

// Reconstruct independent per-primitive bounds. A conservative tile can
// contain extra geometry but must keep all intersecting triangles.
function checkTerrain(land){
  const geometry=land.geometry
  const source=geometry.index.array.slice(),position=geometry.attributes.position
  const point=new T.Vector3(),box=new T.Box3()
  const key=(a,i)=>(a[i]*65536+a[i+1])*65536+a[i+2]
  return view=>{
    const submitted=new Set()
    for(let i=0;i<geometry.drawRange.count;i+=3)submitted.add(key(geometry.index.array,i))
    for(let i=0;i<source.length;i+=3){
      box.makeEmpty()
      for(let j=0;j<3;j++)box.expandByPoint(point.fromBufferAttribute(position,source[i+j]))
      if(view.intersectsBox(box))assert.ok(submitted.has(key(source,i)))
    }
  }
}

function checkBoxes(mesh){
  const {instanceMatrix,instanceColor}=mesh
  const matrices=instanceMatrix.array.slice(),colors=instanceColor.array.slice()
  const matrix=new T.Matrix4(),box=new T.Box3()
  return view=>{
    let slot=0
    for(let i=0;i<matrices.length/16;i++){
      matrix.fromArray(matrices,i*16)
      if(slot<mesh.count && matrix.equals(new T.Matrix4().fromArray(instanceMatrix.array,slot*16))){
        for(let c=0;c<3;c++)assert.equal(instanceColor.array[slot*3+c],colors[i*3+c])
        slot++
      }else{
        box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix.premultiply(mesh.matrixWorld))
        assert.ok(!view.intersectsBox(box),'missing visible part of '+mesh.name)
      }
    }
    assert.equal(slot,mesh.count)
  }
}

test('main, narrow and mirrored views keep every visible bay primitive and its original colour',()=>{
  const {land,span,city,coast,camera,draw}=setup()
  const terrain=checkTerrain(land),bridge=checkBoxes(span)
  const buildings=checkBoxes(city),reflection=checkBoxes(coast)
  const mirror=waterCamera()
  const full=land.geometry.index.count/3+city.count*12
  for(const [x,y,z,aimX,aimY,aimZ,fov] of [
    [-2,54,78,0,18,-460,52],[0,2,-358,378,47,-250,56],
    [-6,2,-359,-301,32,-734,10],[2,3,180,20,35,290,48]
  ]){
    camera.position.set(x,y,z)
    camera.lookAt(aimX,aimY,aimZ)
    camera.fov=fov
    camera.updateProjectionMatrix()
    const view=draw()
    terrain(view)
    bridge(view)
    buildings(view)
    const count=land.geometry.drawRange.count/3+city.count*12
    assert.ok(count<full*.7)
    if(fov===10)assert.ok(count<full*.18)
    const version=city.instanceMatrix.version
    assert.ok(mirror.sync(camera))
    const reflected=draw(mirror.view)
    terrain(reflected)
    bridge(reflected)
    reflection(reflected)
    assert.equal(city.instanceMatrix.version,version)
    draw()
    assert.equal(land.geometry.drawRange.count/3+city.count*12,count)
  }
})

test('stationary views reuse the submitted buffers and a city wall never occludes the mirror',()=>{
  const {scene,land,city,span,camera,draw}=setup()
  camera.position.set(-2,3,78)
  camera.lookAt(-205,33,-710)
  camera.fov=16
  camera.updateProjectionMatrix()
  const versions=()=>[land.geometry.index.version,city.instanceMatrix.version,span.instanceMatrix.version]
  draw()
  const initial=versions()
  assert.ok(span.visible)
  draw()
  assert.deepEqual(versions(),initial)
  const view=staticView(scene)
  view.walls.push(new T.Box3(new T.Vector3(-40,-15,38),new T.Vector3(32,50,42)))
  draw()
  assert.equal(span.visible,false)
  const mirror=waterCamera()
  assert.ok(mirror.sync(camera))
  draw(mirror.view)
  assert.equal(span.visible,true)
  view.walls.length=0
  draw()
  assert.equal(span.visible,true)
})
