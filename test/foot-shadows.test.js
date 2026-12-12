import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {footShadows} from '../src/foot-shadows.js'
import {person} from '../src/person.js'
import {ground} from '../src/world.js'

function setup(surface=()=>0){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const player=person(),crowd=[]
  scene.add(player)
  player.userData.ground=surface
  player.position.y=surface(0,0)+.02
  camera.position.set(0,player.position.y+1.2,4)
  const update=footShadows(scene,player,crowd,surface)
  const mesh=scene.getObjectByName('Walking contact shadows')
  return {scene,camera,player,crowd,mesh,geometry:mesh.geometry,update}
}

test('both shoe frames stay on the sloping pavement through a moving stride',()=>{
  const surface=(x,z)=>.11*x-.28*z
  const {player,camera,update,geometry}=setup(surface)
  const {position,leftSole,rightSole}=geometry.attributes
  const left=player.getObjectByName('foot-1'),right=player.getObjectByName('foot1')
  const point=new T.Vector3(),world=new T.Vector3()
  let raised=false
  for(let tick=0;tick<30;tick++){
    const p=player.position
    p.z-=.08
    p.y=surface(p.x,p.z)+.02
    player.rotation.y=.06*tick
    player.userData.animate(tick/60,4.8,false,false,.28)
    update(camera,false)
    assert.ok(geometry.drawRange.count>0)
    for(const [attr,foot] of [[leftSole,left],[rightSole,right]]){
      foot.updateWorldMatrix(true,false)
      const sole=point.set(0,-.086,-.054).applyMatrix4(foot.matrixWorld)
      if(sole.y>surface(sole.x,sole.z)+.12)raised=true
      for(const i of geometry.index.array.subarray(0,geometry.drawRange.count)){
        world.fromBufferAttribute(position,i)
        const y=surface(world.x,world.z)
        assert.ok(Math.abs(world.y-y-.017)<1e-5)
        world.y=y
        point.fromBufferAttribute(attr,i).applyMatrix4(foot.matrixWorld)
        assert.ok(point.distanceTo(world)<1e-5)
      }
    }
  }
  assert.ok(raised)
})

test('walking contact splits at curb lips and the waterfront step',()=>{
  const {camera,player,geometry,update}=setup(ground)
  const position=geometry.attributes.position
  for(const [x,z,edge,axis] of [[8.03,30,8,'getX'],[26,-8.1,-8,'getZ'],[5,-285.85,-286,'getZ']]){
    player.position.set(x,ground(x,z)+.02,z)
    camera.position.copy(player.position).add(new T.Vector3(0,1,3))
    update(camera,false)
    let low=0,high=0
    for(let i=0;i<geometry.drawRange.count;i+=3){
      let side=0
      for(let j=0;j<3;j++){
        const index=geometry.index.array[i+j]
        if(position[axis](index)<edge)side++
        assert.ok(Math.abs(position.getY(index)-ground(position.getX(index),position.getZ(index))-.017)<1e-5)
      }
      assert.ok(side===0||side===3,'no triangle ramps through the curb face')
      if(side)low++
      else high++
    }
    assert.ok(low&&high)
  }
})

test('one transparent batch follows changes in visibility, occupancy and crowd roster',()=>{
  const {scene,camera,player,crowd,mesh,geometry,update}=setup()
  update(camera,false)
  const one=geometry.drawRange.count
  assert.ok(one>0&&mesh.visible&&mesh.material.depthTest&&!mesh.material.depthWrite)
  const obj=person(2)
  scene.add(obj)
  crowd.push({obj})
  update(camera,false)
  assert.equal(geometry.drawRange.count,2*one)
  assert.equal(scene.children.length,3)
  update(camera,true)
  assert.equal(geometry.drawRange.count,one)
  crowd[0].seated=true
  update(camera,true)
  assert.ok(!mesh.visible)
  crowd[0].seated=false
  obj.position.z=-55
  update(camera,true)
  assert.ok(!mesh.visible)
  obj.position.z=0
  obj.visible=false
  update(camera,true)
  assert.ok(!mesh.visible)
  obj.visible=true
  update(camera,true)
  assert.ok(mesh.visible)
  crowd.length=0
  player.userData.rail=new T.Vector3()
  update(camera,false)
  assert.ok(!mesh.visible)
  player.userData.rail=null
  new T.Group().add(player)
  update(camera,false)
  assert.equal(geometry.drawRange.count,0)
})

test('jump height fades contact smoothly and wet ground preserves reflected detail',()=>{
  const {scene,camera,player,mesh,geometry,update}=setup()
  const strength=()=>geometry.attributes.body.getZ(0)
  for(const name of ['air','max']){
    scene.userData.graphics={name}
    scene.userData.weather={wet:{value:0},cloud:{value:0}}
    player.position.y=.02
    update(camera,false)
    const dry=strength()
    scene.userData.weather.wet.value=1
    update(camera,false)
    const wet=strength()
    assert.ok(wet>0&&wet<dry)
    player.position.y=.34
    update(camera,false)
    assert.ok(strength()>0&&strength()<wet)
    player.position.y=.9
    update(camera,false)
    assert.ok(!mesh.visible)
  }
})

test('the last visible contacts fade through marine fog and the shorter Air range',()=>{
  const {scene,camera,geometry,mesh,update}=setup()
  const strength=()=>geometry.attributes.body.getZ(0)
  camera.position.z=23
  scene.userData.graphics={name:'max'}
  update(camera,false)
  const clear=strength()
  scene.fog=new T.Fog(0xc5cdd1,2,237)
  update(camera,false)
  const fogged=strength()
  assert.ok(fogged>0&&fogged<clear)
  scene.userData.graphics.name='air'
  update(camera,false)
  assert.ok(strength()>0&&strength()<fogged)
  camera.position.z=32
  update(camera,false)
  assert.ok(!mesh.visible)
  scene.userData.graphics.name='max'
  update(camera,false)
  assert.ok(mesh.visible&&strength()>0&&strength()<fogged)
})
