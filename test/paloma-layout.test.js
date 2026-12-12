import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {houseX,houseY,houseZ,rampLength,atPaloma,canWatch,palomaDoor} from '../src/paloma-layout.js'
import {paloma} from '../src/paloma.js'
import {ground,height,wall} from '../src/world.js'
import {followCamera} from '../src/follow-camera.js'
import {drizzle} from '../src/drizzle.js'

const diagonal=(depth,side=0)=>[
  houseX+1+(depth+side)*Math.SQRT1_2,
  houseZ+1+(depth-side)*Math.SQRT1_2
]

test('the diagonal entrance opens for walkers, keeps cars out and closes on either side',()=>{
  for(const side of [-.5,0,.5]){
    for(let i=-32;i<=24;i++){
      const [x,z]=diagonal(i*.05,side)
      assert.equal(wall(x,z,.4),false)
      assert.equal(wall(x,z,2.2,3*Math.PI/4),true)
      if(i>=-10)assert.equal(palomaDoor(x,z),1)
    }
  }
  for(const side of [-.65,.65])assert.ok(wall(...diagonal(.34,side),.4))
  assert.equal(palomaDoor(...diagonal(-3)),0)
  assert.equal(palomaDoor(houseX+2,houseZ+4.93),0)
  assert.equal(canWatch(...diagonal(.34)),false)
  assert.equal(canWatch(houseX+2,houseZ+4.93),true)
})

test('the visible ramp meets the sloping pavement and the level auditorium floor',()=>{
  const scene=new Scene()
  paloma(scene)
  scene.updateMatrixWorld()
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,1)
  for(const side of [-.5,0,.5]){
    const [u,v]=diagonal(-rampLength,side)
    let previous=ground(u,v)
    assert.ok(Math.abs(previous-height(u,v)-.15)<1e-6)
    for(let i=1;i<=40;i++){
      const [x,z]=diagonal(rampLength*(i/40-1),side)
      ray.ray.origin.set(x,houseY+.5,z)
      const hit=ray.intersectObjects(scene.children)[0]
      const y=ground(x,z)
      assert.ok(hit && Math.abs(hit.point.y-y)<.01)
      assert.ok(Math.abs(y-previous)<.006)
      previous=y
    }
    assert.ok(Math.abs(previous-houseY)<1e-6)
  }
})

test('walk from the door through all three aisles around the seats and candy counter',()=>{
  function walk([u,v],[a,b]){
    const steps=Math.ceil(Math.hypot(a-u,b-v)/.05)
    for(let i=0;i<=steps;i++){
      const x=houseX+u+(a-u)*i/steps,z=houseZ+v+(b-v)*i/steps
      assert.equal(wall(x,z,.4),false,`blocked at ${x}, ${z}`)
      assert.equal(ground(x,z),houseY)
    }
  }
  walk([1.8,1.8],[1.8,9])
  walk([1.8,4.93],[7.2,4.93])
  walk([7.2,.82],[7.2,9])
  walk([2.7,.82],[7.2,.82])
  walk([1.8,9],[7.2,9])
  for(const [x,z] of [[.1,4],[.9,8],[4,2],[4,7],[6.3,7.38],[8.4,5],[5,.1],[5,9.8],[5,10.1]]){
    assert.ok(wall(houseX+x,houseZ+z,.4))
  }
})

test('the camera goes to eye level at the threshold and stays outside the doors on exit',()=>{
  const camera=new PerspectiveCamera(50,16/9,.06,2000),view=followCamera(camera)
  const player={position:new Vector3()}
  function walk(d,yaw){
    const [x,z]=diagonal(d)
    player.position.set(x,ground(x,z)+.02,z)
    view.follow({dt:1/60,player,yaw,pitch:.06,speed:3})
    if(d>=0){
      assert.ok(view.atEye)
      assert.ok(camera.position.distanceTo(new Vector3(x,player.position.y+1.624,z))<.001)
    }else assert.ok(!atPaloma(camera.position.x,camera.position.z))
  }
  for(let i=-90;i<=22;i++)walk(i*.05,3*Math.PI/4)
  for(let i=22;i>=-90;i--)walk(i*.05,-Math.PI/4)
  assert.ok(!view.atEye)
  assert.ok(camera.position.distanceTo(player.position)>2)
})

test('rain lands outside the cinema and skips the open aisles',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera()
  scene.userData.weather={rain:{value:1},wet:{value:1}}
  camera.position.set(houseX+4,houseY+1.6,houseZ+4)
  drizzle(scene,[])(camera,1)
  const {foot}=scene.getObjectByName('Raindrop impacts').geometry.attributes
  let inside=0,outside=0
  for(let i=0;i<foot.count;i++){
    const x=foot.getX(i),z=foot.getZ(i)
    if(wall(x,z))continue
    if(atPaloma(x,z)){
      assert.ok(foot.getY(i)<-50)
      inside++
    }else if(x<14){
      assert.ok(Math.abs(foot.getY(i)-ground(x,z)-.015)<1e-5)
      outside++
    }
  }
  assert.ok(inside && outside)
})
