import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three'
import { car } from '../src/car.js'
import { driverCamera } from '../src/driver-camera.js'
import { rearView } from '../src/rear-view.js'

test('the eye follows the sprung cabin, then hands the camera back on exit or a car change',()=>{
  const camera=new PerspectiveCamera(), player=new Group(), head=new Group()
  head.name='head'
  player.add(head)
  let resets=0,followed=0
  const view=driverCamera(camera,player,{reset(){resets++},follow(state){assert.equal(state.player,player);followed++}})
  const state={inside:true,time:3,speed:6,steering:0,yaw:.7,pitch:.03}
  let previous,cockpit
  for(const variant of [0,1,2,3]){
    const obj=car(undefined,variant)
    const ride={obj,variant,a:.7}
    obj.position.set(-6,11,42)
    obj.rotation.set(.05,-ride.a,.06)
    const {cabin,windowGlass}=obj.userData
    cabin.rotation.x=.08
    view.follow({...state,ride})
    if(previous){
      assert.equal(previous.windowGlass.visible,true)
      assert.equal(previous.cabin.getObjectByName('Cockpit'),undefined)
    }
    cockpit??=cabin.getObjectByName('Cockpit')
    assert.equal(cockpit.parent,cabin)
    assert.equal(head.visible,false)
    assert.equal(windowGlass.visible,false)
    assert.ok(cabin.worldToLocal(camera.position.clone()).distanceTo(new Vector3(-.4,1.16,.15))<1e-6)
    const forward=cabin.getWorldDirection(new Vector3()).negate()
    assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(forward)<1e-6)
    const original=camera.matrixWorld.clone()
    view.portrait(true)
    assert.deepEqual([head.visible,windowGlass.visible,cockpit.visible],[true,true,false])
    view.portrait(false)
    assert.deepEqual([head.visible,windowGlass.visible,cockpit.visible],[false,false,true])
    assert.deepEqual(camera.matrixWorld,original)
    previous=obj.userData
  }
  assert.equal(followed,0)
  view.follow({...state,transfer:{enter:false}})
  assert.equal(resets,4)
  assert.equal(followed,1)
  assert.equal(head.visible,true)
  assert.equal(previous.windowGlass.visible,true)
  assert.equal(cockpit.parent,null)
})

test('side mirror caps updates by profile and restores render state even on failure',()=>{
  const mirror=new Group()
  mirror.material={}
  const view=rearView(mirror),scene=new Scene(),obj=car()
  obj.add(mirror)
  const sky=new Group()
  sky.name='Marine sky'
  scene.add(obj,sky)
  let draws=0,target=null
  const renderer={
    extensions:{has:()=>false},domElement:{addEventListener(){}},
    shadowMap:{autoUpdate:true,needsUpdate:true},
    getRenderTarget:()=>target,setRenderTarget(next){target=next},
    render(_,camera){
      draws++
      assert.ok(camera.getWorldDirection(new Vector3()).z>.9)
      assert.equal(obj.visible,false)
      assert.equal(renderer.shadowMap.autoUpdate,false)
      assert.equal(target.width,scene.userData.graphics.name==='max'?240:144)
      if(draws===3)throw Error('Frame interrupted')
    }
  }
  scene.userData.graphics={name:'max'}
  for(const t of [0,.01,.03,.05]){
    scene.userData.seconds=t
    view.render(renderer,scene,obj)
  }
  assert.equal(draws,2)
  scene.userData.graphics.name='air'
  scene.userData.seconds=.12
  view.render(renderer,scene,obj)
  assert.equal(draws,2)
  scene.userData.seconds=.15
  assert.throws(()=>view.render(renderer,scene,obj),/interrupted/)
  assert.equal(mirror.material.map.repeat.x,-1)
  assert.equal(sky.scale.x,1)
  assert.equal(obj.visible,true)
  assert.equal(target,null)
  assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true})
})
