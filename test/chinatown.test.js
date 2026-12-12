import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {chinatown} from '../src/chinatown.js'
import {isChinatown,jadeLots,gateFootprints,taylor,gateZ} from '../src/jade-layout.js'
import {staticView} from '../src/visibility.js'
import {resetObstacles,hitsObstacle} from '../src/obstacles.js'
import {landmarks,sights} from '../src/navigation.js'

test('each address owns a single occluder behind its display and shares a lit sign batch with its neighbors',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(50,16/9,.06,2000)
  const show=chinatown(scene)
  const walls=staticView(scene).walls
  assert.equal(walls.length,12)
  for(const {x,y,side,center} of jadeLots){
    assert.equal(walls.filter(b=>b.containsPoint({x:x+side*5,y:y+5,z:center})).length,1)
    assert.ok(!walls.some(b=>b.containsPoint({x:x+side,y:y+2,z:center})))
  }
  const signs=scene.children.filter(m=>m.userData.wetReflection && m.userData.nightReflection)
  assert.equal(signs.length,5)
  assert.equal(new Set(signs.map(m=>m.material)).size,1)
  const detail=scene.children.filter(m=>m.name.startsWith('Chinatown') && m.castShadow && !m.userData.wetReflection)
  assert.equal(detail.length,5)
  const children=scene.children.length
  function approach(z,name){
    scene.userData.graphics={name}
    camera.position.set(taylor,43,z)
    camera.updateMatrixWorld()
    show(camera,0,false)
    scene.onBeforeRender(null,scene,camera)
    assert.equal(scene.children.length,children)
    return detail.filter(m=>m.visible).length
  }
  assert.equal(approach(90,'air'),0)
  assert.equal(approach(90,'max'),3)
  assert.equal(approach(70,'air'),3)
  assert.equal(approach(0,'max'),2)
  assert.equal(approach(-75,'max'),0)
})

test('the gate surrounds two clear sidewalks and two traffic lanes at both map destinations',t=>{
  resetObstacles()
  t.after(resetObstacles)
  const shadows=[]
  gateFootprints((x,z)=>shadows.push([x,z]))
  assert.equal(shadows.length,6)
  for(const [x,z] of shadows)assert.ok(hitsObstacle(x,z,.4))
  for(const side of [-1,1])for(let z=gateZ-3;z<gateZ+4;z+=.1){
    assert.ok(!hitsObstacle(taylor+side*11,z,.4))
    assert.ok(!hitsObstacle(taylor+side*3.4,z,2.2,0))
  }
  for(const {x,z,walk} of [landmarks.find(l=>l.name==='Chinatown'),sights.find(l=>l.name==='Jade Gate')]){
    assert.ok(isChinatown(x,z))
    assert.ok(!hitsObstacle(x,z,walk?.4:2.2))
  }
})
