import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Scene, Vector3 } from 'three'
import { gullCount, gullPosition, gulls } from '../src/gulls.js'
import { bay } from '../src/bay.js'

test('one gull batch shares the audio clock and repeats poses on a tour seek',()=>{
  const scene=new Scene()
  gulls(scene)
  assert.equal(scene.children.length,1)
  const flock=scene.children[0]
  assert.equal(flock.count,gullCount)
  assert.ok(flock.isInstancedMesh)
  const flight=flock.geometry.attributes.flight
  const matrix=new Matrix4(),p=new Vector3()
  const sample=t=>{
    scene.userData.seconds=t
    scene.onBeforeRender()
    for(let i=0;i<gullCount;i++){
      const out={}
      assert.equal(gullPosition(i,t,out),out)
      flock.getMatrixAt(i,matrix)
      p.setFromMatrixPosition(matrix)
      assert.ok(p.distanceTo(out)<.0001)
      assert.ok(flock.boundingSphere.containsPoint(p))
      assert.ok(matrix.determinant()>0)
    }
    return {pose:flock.instanceMatrix.array.slice(),wings:flight.array.slice()}
  }
  const start=sample(18.3)
  const end=sample(122.7)
  assert.notDeepEqual(start.pose,end.pose)
  assert.notDeepEqual(start.wings,end.wings)
  assert.deepEqual(sample(18.3),start)
  let gliding=0, flapping=0, mixed=0
  for(let frame=0;frame<=600;frame++){
    scene.userData.seconds=frame/30
    scene.onBeforeRender()
    const folded=Array.from({length:gullCount},(_,i)=>flight.getZ(i))
    if(folded[0]<.06)gliding++
    if(folded[0]>.26)flapping++
    if(Math.min(...folded)<.06 && Math.max(...folded)>.26)mixed++
  }
  assert.ok(gliding>90 && flapping>10 && mixed>30)
})

test('flight paths stay offshore and clear of pier lamps, other birds and rigging over a shipping circuit',()=>{
  const scene=new Scene()
  bay(scene)
  gulls(scene)
  const points=Array.from({length:gullCount},()=>new Vector3())
  const prev=new Vector3()
  for(let tick=0;tick<=2500;tick++){
    const t=tick/10
    scene.userData.seconds=t
    scene.onBeforeRender()
    for(let i=0;i<gullCount;i++){
      const p=points[i]
      prev.copy(p)
      gullPosition(i,t,p)
      assert.ok(p.y>1 && p.z< -303 && p.z> -530 && Math.abs(p.x)<150)
      if(Math.abs(p.x)<10 && p.z> -372)assert.ok(p.y>6)
      if(tick)assert.ok(p.distanceTo(prev)>.45 && p.distanceTo(prev)<1.6)
      for(let j=0;j<i;j++)assert.ok(p.distanceTo(points[j])>1.8)
      for(const boat of scene.userData.boats){
        // Expand the 16.4 m mast height and 6.65 m bow for roll and wing span.
        if(p.y<17*boat.size+1)
          assert.ok(Math.hypot(p.x-boat.x,p.z-boat.z)>7*boat.size+1)
      }
    }
  }
})
