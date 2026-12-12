import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group, PerspectiveCamera, Vector3} from 'three'
import {blocksTram,createCableLine,resetCableLine,saveTram,stepCableLine} from '../src/cable-line.js'
import {boardingStop,cableRide} from '../src/cable-ride.js'
import {person} from '../src/person.js'
import {snapshot,validSave} from '../src/saves.js'
import {signalPhase} from '../src/traffic.js'
import {ground} from '../src/world.js'

const dt=1/60
function setup(x=-1.28,z=74.8,arriving=false,onBoard){
  const tram=createCableLine(),camera=new PerspectiveCamera(),player=person()
  const model={object:new Group(),update(){}},cars=[],crowd=[]
  player.userData.ground=ground
  player.position.set(x,ground(x,z)+.02,z)
  if(!arriving){
    resetCableLine(tram,cars,crowd,player.position,{stop:'Russian Hill',direction:-1})
    tram.riding=false
    tram.dwell=8.5
  }
  const journey=cableRide(tram,model,player,cars,crowd,camera,{reset(){}},onBoard)
  journey.reset()
  let time=0
  function run(seconds){
    for(let n=0;n<Math.round(seconds*60);n++){
      time+=dt
      stepCableLine(tram,dt,time,[],player.position,null,signalPhase)
      journey.tick(dt,time,false)
      if(tram.riding)journey.follow(journey.side===1?0:Math.PI,.17,false,time)
    }
  }
  return {journey,tram,player,cars,crowd,model,camera,run,
    use:()=>journey.interact(time),status:()=>journey.status(time,true)}
}

test('leave the walking view once at boarding, whether waiting for a car or already at its steps',()=>{
  for(const arriving of [false,true]){
    let boards=0
    const {use,run,tram}=setup(-1.6,74,arriving,()=>boards++)
    use()
    assert.equal(boards,arriving?0:1)
    run(arriving?15:2)
    assert.ok(tram.riding)
    assert.equal(boards,1)
    use()
    run(2)
    assert.equal(boards,1)
  }
})

for(const side of [1,-1]){
  test('boarding from side '+side+' plants the rider on the deck and keeps the brass grip on a grade',()=>{
    const {journey,tram,player,model,camera,run,use}=setup(-3+side*1.72,78-2.52*side)
    const coat=player.getObjectByName('chest').children.find(n=>n.isMesh)
    const head=player.getObjectByName('head')
    use()
    assert.equal(journey.crossing.enter,true)
    run(1)
    assert.ok(tram.riding&&!journey.crossing)
    assert.equal(journey.side,side)
    assert.equal(coat.visible,false)
    assert.equal(head.visible,false)
    assert.equal(camera.fov,76)
    run(18)
    assert.ok(tram.velocity>4)
    const foot=model.object.worldToLocal(player.position.clone())
    assert.ok(foot.distanceTo(new Vector3(.59*side,.66,-2.52*side))<.001)
    const grip=player.getObjectByName('fore1').localToWorld(new Vector3(0,-.337,0))
    assert.ok(grip.distanceTo(player.userData.rail)<.003)
    journey.switchCamera()
    run(dt)
    assert.equal(camera.fov,53)
    assert.ok(head.visible&&coat.visible)
    journey.switchCamera()
    use()
    run(31)
    assert.equal(tram.current,'Hyde Gardens')
    assert.ok(!tram.riding&&!journey.crossing&&!blocksTram(tram,player.position))
    assert.ok(head.visible&&coat.visible)
    assert.equal(player.userData.rail,null)
    assert.equal(player.userData.ground,ground)
    assert.ok(Math.abs(player.position.y-ground(player.position.x,player.position.z)-.02)<.001)
  })
}

test('the queue cancels away from the stop, on the rails and on a second press',()=>{
  const {status,player,use,run,tram}=setup(-1.6,74,true)
  assert.equal(boardingStop({x:-9,z:78}).name,'Russian Hill')
  assert.equal(boardingStop({x:-1.6,z:89}),undefined)
  use()
  assert.equal(status().waiting.name,'Russian Hill')
  use()
  assert.ok(!status().waiting)
  use()
  player.position.x=-3
  run(dt)
  assert.ok(!status().waiting&&status().warning)
  player.position.x=-1.6
  use()
  player.position.z=68
  run(dt)
  assert.ok(!status().waiting)
  player.position.z=74
  use()
  run(15)
  assert.ok(tram.riding&&!status().crossing)
})

test('a requested stop survives a save and is honored only at that platform',()=>{
  const {journey,tram,player,cars,crowd,run,use}=setup()
  use()
  run(3)
  journey.request('Lombard Gardens')
  journey.switchCamera()
  const cable={...saveTram(tram),side:journey.side,exterior:!journey.inside,destination:journey.destination}
  const save=snapshot({cars,player,cable,yaw:0,pitch:.17,time:3})
  assert.ok(validSave(save,0))
  for(const change of [{stop:'Unknown'},{side:0},{direction:0},{exterior:2},{destination:'Incorrect'}]){
    assert.ok(!validSave({...save,cable:{...cable,...change}},0))
  }
  resetCableLine(tram,cars,crowd,player.position,cable)
  journey.reset(cable)
  assert.ok(!journey.inside&&tram.riding)
  run(51)
  assert.equal(tram.current,'Hyde Gardens')
  assert.ok(tram.riding)
  assert.equal(journey.destination,'Lombard Gardens')
  run(45)
  assert.ok(!tram.riding&&!journey.destination)
  assert.ok(Math.abs(player.position.z+102)<4.6)
})

test('a blocked step never moves the player into a car or bystander',()=>{
  const {tram,player,crowd,run,use,status}=setup()
  crowd.push({p:player.position.clone()})
  use()
  assert.ok(status().warning&&!tram.riding)
  crowd.length=0
  use()
  run(2)
  crowd.push({p:{x:-1.28,z:75.48}})
  use()
  assert.ok(status().warning&&tram.riding)
  crowd.length=0
  use()
  run(2)
  assert.ok(!tram.riding&&!status().crossing)
})
