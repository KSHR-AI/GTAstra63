import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {track,axle,radius} from '../src/car-model.js'

const estate=()=>car(0x336560,2,59)
function surface(root,from,dir) {
  root.updateWorldMatrix(true,true)
  const [hit]=new T.Raycaster(new T.Vector3(...from),new T.Vector3(...dir)).intersectObject(root)
  assert.ok(hit,'missing panel from '+from)
  const attributes=hit.object.geometry.attributes
  const i=hit.face.a
  return {
    name:hit.object.name,
    point:hit.point,
    normal:hit.face.normal,
    finish:new T.Vector3().fromBufferAttribute(attributes.finish,i),
    colour:new T.Color().fromBufferAttribute(attributes.color,i)
  }
}

test('estate wood and raised rails follow the front doors, leaving both sills open',()=>{
  const {cabin,door}=estate().userData
  for(const s of [-1,1]){
    const panel=(y,z)=>surface(cabin,[s*1.2,y,z],[-s,0,0])
    const veneer=panel(.55,0)
    const rail=panel(.447,0)
    assert.equal(veneer.name,s<0?'Left door':'Right door')
    assert.equal(veneer.finish.z,-6)
    assert.equal(rail.name,veneer.name)
    assert.ok(rail.colour.r>veneer.colour.r && s*(rail.point.x-veneer.point.x)>.003)
    assert.ok(s*veneer.normal.x>.95)
    assert.equal(panel(.615,-.795).finish.z,-7)
    assert.equal(panel(.845,axle).finish.z,-6)
    assert.equal(panel(.655,1.91).finish.z,-6)
    const pull=panel(.78,.58)
    assert.equal(pull.name,veneer.name)
    assert.ok(pull.finish.y>.8)
    door(s,1)
    cabin.updateWorldMatrix(true,true)
    const ray=new T.Raycaster(new T.Vector3(s*1.15,.55,0),new T.Vector3(-s,0,0),0,.41)
    assert.equal(ray.intersectObject(cabin).length,0)
    door(s,0)
  }
})

test('estate headlamps, segmented tail stacks, timber hatch and plate remain exposed',()=>{
  const {cabin,plate}=estate().userData
  const rear=(x,y)=>surface(cabin,[x,y,3],[0,0,-1])
  const front=(x,y)=>surface(cabin,[x,y,-3],[0,0,1])
  for(const s of [-1,1]){
    for(const x of [.506,.708]){
      const lens=front(x*s,.653)
      assert.ok(lens.finish.z>.25 && lens.normal.z<-.98)
    }
    const lamp=y=>rear(.731*s,y)
    for(const y of [.544,.649])assert.equal(lamp(y).finish.z,-3)
    assert.ok(lamp(.747).colour.b>lamp(.836).colour.b)
    assert.equal(rear(.29*s,.6).finish.z,-6)
  }
  assert.match(plate,/^[A-Z]{3}[0-9]{3}$/)
  assert.equal(rear(0,.62).finish.z,-5)
  assert.ok(rear(0,.799).finish.y>.8)
})

test('Wharf wagon shares its art with traffic and retains independent contact heights and braking',()=>{
  const wagon=estate(),traffic=car(0xf2cc89,2,5)
  const {cabin,contact,drive}=wagon.userData
  assert.equal(cabin.geometry,traffic.userData.cabin.geometry)
  assert.notEqual(wagon.userData.plate,traffic.userData.plate)
  const grid=wagon.levels[0].object.children.find(mesh=>mesh.material?.isShaderMaterial)
  const heights=[.015,-.032,-.006,.023]
  contact(...heights)
  drive(.016,12,.27,-10)
  const {brake}=grid.material.uniforms
  assert.equal(brake.value,1)
  assert.deepEqual(grid.material.uniforms.heights.value,new Float32Array(heights))
  const wheels=wagon.getObjectByProperty('isInstancedMesh',true)
  for(let i=0;i<4;i++){
    const transform=new T.Matrix4()
    wheels.getMatrixAt(i,transform)
    const position=new T.Vector3().setFromMatrixPosition(transform)
    const expected=new T.Vector3(i%2?track:-track,radius+heights[i],i<2?-axle:axle)
    assert.ok(position.distanceTo(expected)<1e-5)
  }
  let count=0,triangles=0
  wagon.levels[0].object.traverse(node=>{
    if(!node.isMesh)return
    count++
    triangles+=node.geometry.index.count/3*(node.count??1)
  })
  assert.ok(count<=9 && triangles<25000)
  const far=wagon.levels[1].object
  assert.equal(far.geometry,traffic.levels[1].object.geometry)
  assert.ok(far.isMesh && far.geometry.index.count/3<3000)
  for(const model of [cabin,far]){
    const top=surface(model,[.565,2,.613],[0,-1,0])
    assert.ok(top.point.y>1.64 && top.point.y<1.68)
    assert.equal(surface(model,[1.2,.55,0],[-1,0,0]).finish.z,-6)
    assert.equal(surface(model,[.731,.649,3],[0,0,-1]).finish.z,-3)
  }
})
