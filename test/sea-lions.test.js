import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {seaLions} from '../src/sea-lions.js'
import {seaLionCalls,seaLionCycle,seaLionSplashes} from '../src/sea-lion-cues.js'

function setup(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const dock=seaLions(scene)
  camera.position.set(5,2,-357)
  const skin=dock.getObjectByName('California sea lions')
  const seek=seconds=>{
    scene.userData.seconds=seconds
    scene.onBeforeRender(null,scene,camera)
    skin.skeleton.update()
  }
  return {scene,camera,dock,skin,seek}
}

test('the entire haul-out moves on one skin and stays clear of the pier',()=>{
  const {skin,seek}=setup(),p=new T.Vector3()
  const {skinIndex,position}=skin.geometry.attributes
  const starts=skin.children.map(root=>skinIndex.array.indexOf(skin.skeleton.bones.indexOf(root))/4)
  starts.push(position.count)
  assert.equal(skin.children.length,7)
  let submerged=false,swimming=false
  for(let i=0;i<seaLionCycle*5;i++){
    seek(i/5)
    for(let j=0;j<7;j++){
      let low=Infinity,high=-Infinity,ashore=Infinity,minX=Infinity
      for(let k=starts[j];k<starts[j+1];k++){
        skin.getVertexPosition(k,p)
        if(Math.abs(p.x)<=2.25 && Math.abs(p.z)<=4.2)ashore=Math.min(ashore,p.y)
        p.applyMatrix4(skin.matrixWorld)
        low=Math.min(low,p.y)
        high=Math.max(high,p.y)
        minX=Math.min(minX,p.x)
      }
      assert.ok(minX>9 && Number.isFinite(high),'pier and fenders remain clear')
      assert.ok(ashore>-.035,'animal penetrates the deck')
      if(j<6||i===0)assert.ok(ashore<.01,'belly or flippers must rest on the timber')
      if(j===6){
        submerged ||= high< -1
        swimming ||= high> -1 && low< -1 && minX<11
      }
    }
  }
  assert.ok(submerged && swimming)
})

test('barks and splashes follow shared sound cues through a replay seek',()=>{
  const {skin,dock,seek}=setup()
  const droplets=dock.getObjectByName('Sea spray')
  for(const [time,x,z] of seaLionCalls){
    seek(time+.11)
    const calling=skin.skeleton.bones.find(b=>b.name==='Jaw' && b.rotation.z<-.55)
    assert.ok(calling)
    const p=calling.getWorldPosition(new T.Vector3())
    assert.ok(Math.hypot(p.x-x,p.z-z)<.5)
  }
  for(const [time,x,z] of seaLionSplashes){
    seek(time+.24)
    assert.ok(droplets.visible && droplets.count>10)
    const m=new T.Matrix4()
    droplets.getMatrixAt(0,m)
    const p=new T.Vector3().setFromMatrixPosition(m).applyMatrix4(droplets.matrixWorld)
    assert.ok(Math.hypot(p.x-x,p.z-z)<.75)
  }
  seek(0)
  assert.equal(droplets.visible,false)
  const initial=skin.skeleton.boneMatrices.slice()
  seek(17.1)
  seek(0)
  assert.deepEqual(skin.skeleton.boneMatrices,initial)
})

test('the colony culls away from the pier and stays within its draw budget',()=>{
  const {dock,camera,seek}=setup()
  seek(7.54)
  let draws=0,triangles=0
  dock.traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    draws++
    triangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3*(mesh.count??1)
  })
  assert.ok(draws<=6 && triangles<22000)
  camera.position.set(0,2,73)
  seek(9)
  assert.equal(dock.visible,false)
  camera.position.set(0,2,-354)
  seek(13)
  assert.equal(dock.visible,true)
})

test('distant animals use fewer triangles and keep the same animated rig when magnified',()=>{
  const {camera,dock,skin,seek}=setup()
  const distant=dock.getObjectByName('California sea lions (distant)')
  assert.equal(distant.skeleton,skin.skeleton)
  assert.ok(distant.geometry.index.count<skin.geometry.index.count/3)
  camera.position.set(6,2.6,-319)
  seek(7.5)
  assert.equal(skin.visible,false)
  assert.equal(distant.visible,true)
  const swimmer=skin.children.at(-1)
  const previous=swimmer.position.x
  seek(7.75)
  assert.notEqual(swimmer.position.x,previous)
  camera.zoom=4
  camera.updateProjectionMatrix()
  seek(7.75)
  assert.equal(skin.visible,true)
  assert.equal(distant.visible,false)
})

test('each head and all four flippers share a closed skin throughout the cycle at both detail levels',()=>{
  const {dock,skin,seek}=setup()
  const distant=dock.getObjectByName('California sea lions (distant)')
  for(const [mesh,maxTriangles,maxVertices] of [[skin,18050,11621],[distant,5418,3157]]){
    const {index,attributes:{position,skinIndex,skinWeight}}=mesh.geometry
    assert.ok(index.count/3<=maxTriangles && position.count<=maxVertices)
    // Walk indexed edges from the pelvis. Overlapping but separate lofts
    // cannot reach the fully weighted vertices of the head and flippers.
    const fans=Array.from({length:position.count},()=>new Map())
    const faces=[]
    for(let i=0;i<index.count;i+=3){
      const [a,b,c]=index.array.subarray(i,i+3)
      const face={a,b,c,normal:new T.Vector3()}
      for(const [x,y] of [[a,b],[b,c],[c,a]]){
        assert.ok(!fans[x].has(y),'edge reused in the same direction')
        fans[x].set(y,face)
      }
    }
    const edges=[],points=[]
    for(const root of skin.children){
      const bones=mesh.skeleton.bones
      const start=skinIndex.array.indexOf(bones.indexOf(root))/4
      const connected=new Set([start]),joints=new Set()
      for(const i of connected){
        points[i]=new T.Vector3()
        for(let k=0;k<4;k++){
          if(skinWeight.getComponent(i,k)>.99)joints.add(bones[skinIndex.getComponent(i,k)])
        }
        for(const [j,face] of fans[i]){
          connected.add(j)
          const opposite=fans[j].get(i)
          assert.ok(opposite,'open skin edge')
          if(i<j)edges.push([face.normal,opposite.normal])
          if(face.a===i)faces.push(face)
        }
      }
      for(const joint of root.children){
        assert.ok(joints.has(joint))
        for(const child of joint.children)assert.ok(joints.has(child))
      }
    }
    for(let step=0;step<seaLionCycle*5;step++){
      seek(step/5)
      points.forEach((point,i)=>mesh.getVertexPosition(i,point))
      for(const {a,b,c,normal} of faces)T.Triangle.getNormal(points[a],points[b],points[c],normal)
      // Catch folds where adjacent triangles turn almost back-to-back.
      for(const [a,b] of edges)assert.ok(a.dot(b)>-.9)
    }
  }
})
