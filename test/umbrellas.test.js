import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Matrix4,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {person} from '../src/person.js'
import {installCrowdRenderer} from '../src/crowd-renderer.js'
import {installUmbrellas} from '../src/umbrellas.js'

function city(){
  const scene=new Scene(),camera=new PerspectiveCamera(),crowd=[]
  const rain={value:0}
  scene.userData.weather={rain}
  const batch=installCrowdRenderer(crowd)
  const weather=installUmbrellas(scene,crowd)
  function walker(id){
    const obj=person(id)
    obj.position.x=crowd.length*2
    scene.add(obj)
    crowd.push({obj})
    return obj
  }
  function draw(time){
    batch()
    weather(camera,time)
    scene.updateMatrixWorld()
    return scene.children.filter(o=>o.isInstancedMesh && o.visible)
  }
  return {crowd,rain,walker,draw,weather}
}

test('dry, hidden, seated and player actors never receive an umbrella',()=>{
  const {walker,draw,rain,crowd}=city()
  const normal=walker(1)
  walker(0)
  walker(2).userData.animate(1,0,false,false,0,1)
  walker(3).visible=false
  walker(4)
  crowd.at(-1).stun=1
  assert.deepEqual(draw(0),[])
  const arm=normal.getObjectByName('arm1'),fore=normal.getObjectByName('fore1')
  const rest=[arm.quaternion.clone(),fore.quaternion.clone()]
  rain.value=1
  const [mesh]=draw(1)
  assert.equal(mesh.count,1)
  assert.ok(!arm.quaternion.equals(rest[0]))
  draw(1)
  rain.value=0
  assert.deepEqual(draw(1),[])
  assert.ok(arm.quaternion.equals(rest[0]) && fore.quaternion.equals(rest[1]))
  assert.equal(mesh.count,0)
})

test('both street detail levels hold the shaft while the canopy shades the crown',()=>{
  const {walker,draw,rain,crowd}=city()
  for(let i=1;i<=4;i++)walker(i)
  rain.value=1
  for(let i=0;i<54;i++){
    const t=i/60
    for(const [j,{obj}] of crowd.entries()){
      obj.userData.setRange((j+i%2)%2?3**2:27**2)
      obj.rotation.y=j*1.26+.12*t
      obj.position.z-=1.57/60
      obj.userData.animate(t,1.57,false,false,.18)
    }
    const meshes=draw(t)
    assert.equal(meshes.length,2)
    const stems=[]
    for(const mesh of meshes)for(let k=0;k<mesh.count;k++){
      const m=new Matrix4()
      mesh.getMatrixAt(k,m)
      stems.push(m)
    }
    assert.equal(stems.length,crowd.length)
    for(const {obj} of crowd){
      const grip=obj.getObjectByName('fore1').localToWorld(new Vector3(0,-.337,0))
      const head=obj.getObjectByName('head')
      const face=head.localToWorld(new Vector3(0,.15,-.025))
      const matrix=stems.find(m=>new Vector3().setFromMatrixPosition(m).distanceTo(grip)<.00001)
      assert.ok(matrix)
      assert.ok(new Vector3(0,1,0).transformDirection(matrix).y>.9)
      const local=face.applyMatrix4(matrix.clone().invert())
      assert.ok(Math.hypot(local.x,local.z)>.135)
      const crown=head.localToWorld(new Vector3(0,.3,0))
      const hits=new Raycaster(crown,new Vector3(0,1,0),0,.65).intersectObjects(meshes)
      assert.ok(hits.length && hits[0].distance>.04)
    }
  }
})

test('a growing crowd shares two colors-and-geometry batches and releases both on disposal',()=>{
  const {walker,draw,rain,crowd,weather}=city()
  rain.value=1
  walker(1)
  draw(0)
  for(let i=0;i<30;i++)walker(i%6+1)
  const meshes=draw(2),palette=new Set()
  assert.equal(meshes.length,2)
  let count=0
  for(const m of meshes){
    assert.ok(m.userData.wetReflection && m.castShadow && m.receiveShadow)
    assert.ok(m.geometry.index.count/3<1800)
    for(const a of Object.values(m.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
    count+=m.count
    for(let i=0;i<m.count;i++){
      const color=new Color()
      m.getColorAt(i,color)
      palette.add(color.getHex())
    }
  }
  assert.ok(count>20 && count<crowd.length)
  assert.ok(palette.size>=6)
  const arm=crowd[0].obj.getObjectByName('arm1')
  crowd[0].obj.userData.animate(2,1.5)
  const fresh=arm.quaternion.clone()
  weather.dispose()
  assert.ok(arm.quaternion.equals(fresh))
  assert.ok(meshes.every(m=>!m.parent))
})

test('nearby walkers tilt away from one another without moving their feet',()=>{
  const {walker,draw,rain}=city()
  const a=walker(2),b=walker(3)
  rain.value=1
  const slope=()=>draw(1).map(m=>{
    const matrix=new Matrix4()
    m.getMatrixAt(0,matrix)
    return new Vector3(0,1,0).transformDirection(matrix).x
  })
  const separated=slope()
  b.position.x=.91
  const feet=[a,b].map(o=>o.getObjectByName('foot1').getWorldPosition(new Vector3()))
  const passing=slope()
  assert.ok(passing[0]<separated[0]-.07 && passing[1]>separated[1]+.07)
  for(const [i,o] of [a,b].entries()){
    assert.ok(o.getObjectByName('foot1').getWorldPosition(new Vector3()).equals(feet[i]))
  }
})
