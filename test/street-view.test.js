import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,PerspectiveCamera,Scene,Vector3} from 'three'
import {person} from '../src/person.js'
import {car} from '../src/car.js'
import {mirrorPose} from '../src/car-model.js'
import {createCockpit} from '../src/cockpit.js'
import {installCrowdRenderer} from '../src/crowd-renderer.js'
import {streetView,lookPitch} from '../src/street-view.js'
import {snapshot,validSave} from '../src/saves.js'

test('the full walker casts a shadow at eye level and returns for portraits and third person',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(68,16/9,.06),player=person()
  const sun=new DirectionalLight()
  sun.castShadow=true
  scene.add(sun,player)
  const update=installCrowdRenderer([],player)
  const view=streetView(scene,camera,player)
  const mesh=name=>player.getObjectByName(name).children.find(part=>part.isMesh)
  const full=['head','chest','arm-1','arm1'].map(mesh)
  const shadow=sun.shadow.camera.layers
  const original=shadow.mask
  const tick=1/60
  let jacket
  for(let i=1;i<=6;i++){
    const time=i*tick
    player.userData.animate(time,9,i%2===0)
    view.follow({dt:tick,time,yaw:0,pitch:1.38,speed:9})
    assert.ok(view.active)
    update(true,false)
    view.body(true)
    player.updateMatrixWorld()
    for(const part of full){
      assert.ok(part.visible && part.castShadow && part.layers.test(shadow))
      assert.ok(!part.layers.test(camera.layers))
    }
    jacket??=player.getObjectByName('Jacket from above')
    assert.ok(jacket.visible && !jacket.castShadow && jacket.layers.test(camera.layers))
    assert.equal(player.getObjectsByProperty('name','Jacket from above').length,1)
    for(const side of [-1,1]){
      const sleeve=player.getObjectByName('arm'+side).getObjectByName('Sleeve from above')
      const elbow=player.getObjectByName('fore'+side)
      const seam=sleeve.localToWorld(elbow.position.clone())
      assert.ok(seam.distanceTo(elbow.getWorldPosition(new Vector3()))<1e-7)
    }
    // A portrait temporarily suppresses the close jacket without losing the view.
    view.body(false)
    assert.ok(view.active && !jacket.visible)
    assert.equal(shadow.mask,original)
    for(const part of full)assert.ok(part.layers.test(camera.layers))
    view.body(true)
    view.leave()
    assert.ok(!view.active && !jacket.visible)
    update(false,false)
    assert.ok(player.getObjectByName('Player limbs').visible)
  }
  update.dispose()
})

test('a first-person save keeps the full look range and independent car preference',()=>{
  for(const pitch of [-1.25,1.38]){
    const save=snapshot({cars:[],player:{position:{x:0,z:1}},yaw:0,pitch,time:0,firstPerson:true,inside:false})
    assert.ok(save.firstPerson && !save.inside && validSave(save,0))
    assert.equal(lookPitch(pitch,true),pitch)
    assert.equal(lookPitch(pitch,false),pitch>0?.85:-.65)
    for(const firstPerson of [0,1,'yes',null,false,undefined])
      assert.ok(!validSave({...save,firstPerson},0))
    for(const invalid of [-1.251,1.381,Infinity,NaN])assert.ok(!validSave({...save,pitch:invalid},0))
    delete save.firstPerson
    save.pitch=.19
    assert.ok(validSave(save,0))
  }
})

test('driver mirror stays in its housing through both directions of hinge motion',()=>{
  const cockpit=createCockpit()
  for(const variant of [0,1,2,3]){
    const obj=car(undefined,variant)
    const {cabin,door}=obj.userData
    cabin.add(cockpit.object)
    const left=cabin.getObjectByName('Left door'),mirror=cabin.getObjectByName('Driver mirror')
    const {x,y,z,yaw}=mirrorPose(variant)
    const local=new Vector3(x,y,z).sub(left.position)
    for(const lift of [0,.4,1,.4,0]){
      door(-1,lift)
      cockpit.update(0,0,variant,1)
      assert.ok(mirror.getWorldPosition(new Vector3()).distanceTo(left.localToWorld(local.clone()))<1e-7)
      assert.ok(Math.abs(mirror.rotation.y-left.rotation.y-yaw)<1e-7)
    }
  }
})
