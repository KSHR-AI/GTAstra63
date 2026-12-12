import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {fieldScope,stands,standAt} from '../src/lookout.js'
import {sights,directions,instruction} from '../src/navigation.js'
import {wall} from '../src/world.js'

test('each viewer is reachable on foot and faces out across its own side of the pier',()=>{
  const camera=new PerspectiveCamera(60,16/9,.1,1000)
  const scope=fieldScope(camera)
  for(const stand of stands){
    const x=stand.x-Math.sign(stand.x)*1.3,z=stand.z
    assert.equal(wall(x,z,.4),false)
    assert.equal(standAt({x,z}),stand)
    assert.equal(standAt({x:0,z}),null)
    scope.begin(stand)
    scope.follow(1/60,false)
    assert.equal(scope.active,true)
    assert.equal(scope.zoom,stand.zoom)
    assert.ok(Math.abs(camera.position.x)>7.62)
    for(const direction of [1,-1]){
      scope.pan(direction*100,direction*100)
      scope.follow(1/60,false)
      assert.ok(camera.getWorldDirection(new Vector3()).x*stand.x>0)
      assert.ok(camera.projectionMatrix.elements.every(Number.isFinite))
      assert.ok(scope.bearing>=0&&scope.bearing<360)
    }
    scope.end()
    assert.equal(scope.active,false)
  }
})

test('zoom interpolates at a fixed rate, respects reduced motion and stays within the optical limits',()=>{
  const camera=new PerspectiveCamera()
  const scope=fieldScope(camera)
  scope.begin(stands[0])
  scope.follow(0,false)
  const initial=camera.fov
  scope.cycle()
  scope.follow(1/60,false)
  assert.ok(scope.zoom>1.2&&scope.zoom<2.75)
  assert.ok(camera.fov<initial)
  scope.follow(1/60,true)
  assert.equal(scope.zoom,2.75)
  for(const [operation,expect] of [[()=>scope.cycle(),5.5],[()=>scope.cycle(),1],
      [()=>scope.turn(100),8],[()=>scope.turn(-100),1]]){
    operation()
    scope.follow(.001,true)
    assert.equal(scope.zoom,expect)
    assert.ok(Math.abs(camera.fov-2*Math.atan(Math.tan(25*Math.PI/180)/expect)*180/Math.PI)<1e-6)
  }
})

test('shop and pier directions end on foot, without sending visitors back into the street',()=>{
  for(const place of sights){
    const route=directions(place,true)({x:0,z:120})
    assert.equal(route.segments.at(-1).walk,true)
    assert.ok(route.segments.some(s=>!s.walk))
    const {from,to}=route.segments.at(-1)
    assert.equal(to,place)
    const walk=directions(place,false)
    assert.equal(walk(place).distance,0)
    const half={x:(from.x+to.x)/2,z:(from.z+to.z)/2}
    assert.equal(walk(half).segments.length,1)
    assert.equal(walk(half).segments[0].to,place)
    assert.equal(wall(half.x,half.z,.4),false)
    assert.equal(wall(place.x,place.z,.4),false)
    if(place.stand)assert.equal(standAt(place),place.stand)
    else assert.equal(instruction(directions(place,true)(from),0).control,'KeyE')
  }
})
