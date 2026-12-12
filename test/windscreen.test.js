import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'
import {driverCamera} from '../src/driver-camera.js'
import {windscreenPhase,createWindscreen} from '../src/windscreen.js'

function storm(){
  return {rain:{value:1},time:{value:0}}
}

test('bead clearing matches both strokes of the curved wiper on all four windscreens',()=>{
  const weather=storm()
  for(const variant of [0,1,2,3]){
    const parts=car(undefined,variant).userData
    const {object,update}=createWindscreen(parts,weather)
    const arms=object.getObjectByName('Wiper arms')
    const beads=object.getObjectByName('Rain beads')
    const {drop,position}=beads.geometry.attributes
    assert.equal(beads.material.uniforms.rain,weather.rain)
    assert.equal(beads.material.uniforms.time,weather.time)
    assert.ok(beads.material.forceSinglePass)
    assert.ok(position.array.every(Number.isFinite))
    let swept=0,dry=0
    const center=new T.Vector3(),point=new T.Vector3()
    const vertices=arms.geometry.attributes.position
    for(let i=0;i<drop.count;i+=4){
      const phase=drop.getX(i)
      if(phase<0){dry++;continue}
      swept++
      if(swept%30)continue
      center.fromBufferAttribute(position,i).lerp(point.fromBufferAttribute(position,i+3),.5)
      for(const stroke of [phase,1-phase]){
        weather.time.value=stroke*1.45
        update()
        assert.ok(Math.abs(beads.material.uniforms.phase.value-stroke)<1e-6)
        // The active blade must pass the drop's original centre. Include
        // its thickness and the very small glass clearance in the tolerance.
        let distance=Infinity
        const edge=new T.Line3(),index=arms.geometry.index
        for(let j=0;j<index.count;j+=3){
          edge.start.fromBufferAttribute(vertices,index.getX(j))
          edge.end.fromBufferAttribute(vertices,index.getX(j+2))
          distance=Math.min(distance,edge.closestPointToPoint(center,true,point).distanceTo(center))
        }
        assert.ok(distance<.013,`variant ${variant}, phase ${stroke}, distance ${distance}`)
      }
    }
    assert.ok(swept>700 && dry>200)
  }
})

test('wet geometry follows the active cockpit and is absent when dry or on foot',()=>{
  const weather=storm(),player=new T.Group(),head=new T.Group()
  head.name='head'
  player.add(head)
  const view=driverCamera(new T.PerspectiveCamera(),player,{reset(){},follow(){}},weather)
  const ride={obj:car(),variant:0,a:0}
  const state={ride,inside:true,speed:0,time:0,steering:0,yaw:0,pitch:.15}
  const {cabin}=ride.obj.userData
  weather.rain.value=0
  view.follow(state)
  assert.equal(cabin.getObjectByName('Wet windscreen'),undefined)
  weather.rain.value=1
  view.follow(state)
  const glass=cabin.getObjectByName('Wet windscreen')
  assert.equal(glass.children.length,2)
  const arm=glass.getObjectByName('Wiper arms').geometry.attributes.position
  const parked=arm.array.slice()
  weather.time.value=.725
  view.follow(state)
  assert.notDeepEqual(arm.array,parked)
  weather.time.value=1.45
  view.follow(state)
  assert.deepEqual(arm.array,parked)
  weather.rain.value=0
  view.follow(state)
  assert.equal(glass.parent,null)
  assert.equal(windscreenPhase(.1,0),0)
  weather.rain.value=.5
  view.follow(state)
  assert.equal(cabin.getObjectByName('Wet windscreen'),glass)
  view.follow({...state,inside:false})
  assert.equal(glass.parent,null)
  assert.equal(ride.obj.userData.windowGlass.visible,true)
})
