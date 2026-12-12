import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cafeBarista} from '../src/cafe-barista.js'

test('the barista wipes, greets and serves without moving either foot or clipping the marble',()=>{
  const group=new T.Group(),update=cafeBarista(group)
  const get=name=>group.getObjectByName(name)
  const cup=get('Sunset latte'),cloth=get('Striped bar towel')
  const hands=[-1,1].map(s=>get('fore'+s).children.find(m=>m.isMesh))
  const feet=[-1,1].map(s=>get('foot'+s))
  group.updateMatrixWorld(true)
  const planted=feet.map(f=>f.matrixWorld.clone())
  const point=new T.Vector3(),start=cup.position.z
  let minX=Infinity,maxX=-Infinity
  for(let frame=0;frame<=210;frame++){
    update(frame/30,frame>=40 && frame<123)
    group.updateMatrixWorld(true)
    const phase=group.userData.baristaTime
    for(const [i,foot] of feet.entries())assert.ok(foot.matrixWorld.equals(planted[i]))
    assert.equal(cup.position.y,1.05)
    assert.equal(cloth.position.y,1.05)
    minX=Math.min(minX,cloth.position.x)
    maxX=Math.max(maxX,cloth.position.x)
    for(const [i,hand] of hands.entries()){
      const prop=i?cup:cloth
      let distance=Infinity,clearance=Infinity
      for(let j=0;j<hand.geometry.attributes.position.count;j++){
        hand.getVertexPosition(j,point).applyMatrix4(hand.matrixWorld)
        if(point.z< -5.95)continue
        clearance=Math.min(clearance,point.y-1.05)
        prop.worldToLocal(point)
        // Distance from the centreline of the porcelain loop.
        if(i)distance=Math.min(distance,Math.hypot(Math.hypot(point.x+.065,point.y-.047)-.03,point.z))
      }
      assert.ok(clearance>=0)
      if(!i)assert.ok(clearance>.01 && clearance<.02)
      if(i && phase<=1.38)assert.ok(distance<.009)
      if(i && phase>2.3)assert.ok(clearance<.003 && distance>.1)
    }
    if(phase>2.3){
      assert.ok(cup.position.z>start+.16)
      assert.ok(get('head').children[0].morphTargetInfluences[2]>.7)
    }
  }
  assert.ok(maxX-minX>.17)
  assert.equal(cup.position.z,start)
})

test('interrupting the slide reverses it smoothly in a rotated shop',()=>{
  const group=new T.Group(),update=cafeBarista(group)
  group.position.set(15,2,90)
  group.rotation.y=-Math.PI/2
  const cup=group.getObjectByName('Sunset latte')
  const world=()=>cup.getWorldPosition(new T.Vector3())
  const start=world()
  update(10,false)
  update(11,true)
  const mid=world()
  assert.ok(mid.distanceTo(start)>.08)
  update(11.016,false)
  const back=world()
  assert.ok(back.distanceTo(mid)<.006 && back.distanceTo(start)<mid.distanceTo(start))
  update(15,false)
  assert.ok(world().distanceTo(start)<1e-7)
})
