import assert from 'node:assert/strict'
import test from 'node:test'
import {Object3D,Raycaster,Scene,Vector3} from 'three'
import {bakeryBeds,waterworksBeds} from '../src/juniper-planters.js'
import {solarDirection} from '../src/city-time.js'
import {southScenery} from '../src/south-scenery.js'
import {ground,wall} from '../src/world.js'
import {seedDistrict} from '../src/district.js'
import {car} from '../src/car.js'
import {person} from '../src/person.js'
import {beginTransfer,stepTransfer,createDoorCheck,passage,pose} from '../src/driving.js'
import {clearance,restorePositions} from '../src/traffic.js'
import {createOnFoot} from '../src/on-foot.js'
import {obstaclesNear,resetObstacles} from '../src/obstacles.js'
import {loadSave,writeSave} from '../src/saves.js'

const beds=[...bakeryBeds,...waterworksBeds]
function district(t){
  const previous=globalThis.document
  t.after(()=>{
    resetObstacles()
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})})}
  const scene=new Scene()
  southScenery(scene,{})
  return scene
}

test('four planted bowls stay on the actual paving and inside the previous Juniper batch budget',t=>{
  const scene=district(t)
  const batches=scene.children.filter(m=>m.name==='Juniper scenery')
  assert.equal(batches.length,1)
  const g=batches[0].geometry
  assert.ok(g.index.count/3<=83255)
  assert.ok(Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index.array.byteLength)<=6815220)
  const pavement=scene.getObjectByName('Juniper sidewalk')
  const shadows=scene.getObjectByName('Juniper shadow casters')
  assert.ok(shadows.geometry.attributes.position.count/3<=1984)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,2)
  const obstacles=obstaclesNear(0,390,180,[])
  assert.equal(obstacles.length,30)
  const {position,normal,uv}=g.attributes
  const p=new Vector3(),n=new Vector3()
  for(const [x,z,r] of beds){
    const footprint=obstacles.find(p=>p.x===x&&p.z===z)
    assert.equal(footprint.radius,r)
    let buried=0,leaves=0,rim=0
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      if(Math.abs(p.x-x)>1.6*r||Math.abs(p.z-z)>1.6*r)continue
      const rise=p.y-ground(p.x,p.z)
      if(rise<-.1)continue // buried backing
      assert.ok(Math.abs(n.fromBufferAttribute(normal,i).length()-1)<1e-5)
      assert.ok(p.y<=footprint.top+.0001)
      if(uv.getX(i)>0){
        assert.equal(uv.array[i*2]%2,0)
        assert.ok(uv.getX(i)<1/128&&uv.getY(i)<.75)
        leaves++
        continue
      }
      // No coloured pad outside the ceramic, even on the uphill side.
      const distance=Math.hypot(p.x-x,p.z-z)
      assert.ok(distance<=r+.0001)
      if(distance>r-.0001)rim++
      if(rise>.03)continue
      ray.ray.origin.copy(p).y++
      const gap=p.y-ray.intersectObject(pavement,false)[0].point.y
      assert.ok(gap<-.01&&gap>-.05,'foot clearance '+gap)
      buried++
    }
    assert.ok(buried&&leaves&&rim)
    assert.ok(wall(x,z,.4))
    assert.ok(wall(x,z,2.2))
    // Afternoon shadow beyond the rim, in the same draw as the trees.
    const sun=solarDirection(17,new Vector3())
    const patch=new Vector3(x,0,z).addScaledVector(sun,-1.8*r)
    patch.y=ground(patch.x,patch.z)
    assert.ok(new Raycaster(patch,sun,0,3*r).intersectObject(shadows,false).length)
  }
})

test('sidewalk routes, corner entry, service bays and curb-side door sweeps stay clear',t=>{
  district(t)
  for(let i=0;i<=100;i++){
    const d=i/100
    for(const x of [12,12.5,13,13.5])assert.ok(!wall(x,369+25*d,.4))
    for(const z of [372,372.5,373,373.5])assert.ok(!wall(9+25*d,z,.4))
    assert.ok(!wall(9+4.5*d,369+4.5*d,.4))
    for(const z of [430,431,432])assert.ok(!wall(9+42*d,z,.4))
    for(const x of [25.9,30,34.1])assert.ok(!wall(x,429+10*d,.4))
  }
  for(const [x,z] of beds){
    const alongX=x>15
    for(const curb of [6.6,7.02])for(const sign of [-1,1]){
      for(let offset=-4;offset<=4;offset+=.25){
        const p=alongX?new Vector3(x+offset,0,Math.round(z/60)*60+curb):new Vector3(curb,0,z+offset)
        const car={p,a:alongX?sign*Math.PI/2:sign===1?0:Math.PI,obj:new Object3D()}
        car.obj.userData.contact=()=>{}
        pose(car)
        assert.ok(!wall(p.x,p.z,2.2,car.a))
        const exit=passage(car,{x,z},[car],clearance)
        assert.equal(exit?.side,sign)
        assert.ok(!wall(exit.outside.x,exit.outside.z,.4))
      }
    }
  }
})

function legacySaves(t){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const saves={cars:[]}
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(_,value)=>{saves.slot=value},getItem:()=>saves.slot
  }})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  })
  const {cars}=saves
  seedDistrict({south:true,pedestrian(){},addCar(x,z,a,variant,color,auto=0){
    cars.push({p:{x,z},a,auto})
  }})
  return saves
}

test('saves made on the old empty slab still allow a walk away or a clear seated restore',t=>{
  const saves=legacySaves(t),{cars}=saves
  const old=[]
  for(const [x,z] of beds){
    assert.ok(!wall(x,z,.4)&&!wall(x,z,2.2))
    const state={cars,player:{position:{x,z}},yaw:Math.PI/2,pitch:0,time:1}
    assert.ok(writeSave(state))
    old.push(saves.slot)
    const driver={p:{x,z},a:0,auto:0}
    assert.ok(writeSave({...state,cars:[driver,...cars.slice(1)],ride:driver}))
    old.push(saves.slot)
  }
  district(t)
  for(const raw of old){
    saves.slot=raw
    const data=loadSave(cars.length)
    const restored=restorePositions(data)
    assert.equal(saves.slot,raw)
    assert.ok(Math.hypot(restored.player.x-data.player.x,restored.player.z-data.player.z)<=2.1)
    const vehicles=restored.cars.map((p,i)=>({p,a:data.cars[i].a}))
    if(data.ride>=0){
      assert.equal(restored.player,vehicles[0].p)
      assert.ok(!wall(restored.player.x,restored.player.z,2.2,vehicles[0].a))
      continue
    }
    const blocked=p=>wall(p.x,p.z,.4)||vehicles.some(c=>clearance(p,c)<1.28)
    assert.ok(!blocked(restored.player))
    const actor={position:{...restored.player},rotation:{},userData:{}}
    const walk=createOnFoot(actor,ground,blocked)
    for(let i=0;i<24;i++)walk.step(1/60,{f:1,r:0,yaw:data.yaw})
    assert.ok(actor.position.x>restored.player.x+1.4)
  }
})

function restoreCoupe(t,x,z,a){
  const saves=legacySaves(t),{cars}=saves
  const ride=cars[0]={p:{x,z},a,auto:0}
  assert.equal(cars.length,85)
  assert.ok(writeSave({cars,ride,player:{},time:6,yaw:a,pitch:.19}))
  const raw=saves.slot
  district(t)
  const data=loadSave(cars.length)
  const positions=restorePositions(data)
  assert.equal(saves.slot,raw)
  const vehicles=positions.cars.map((p,i)=>({p,a:data.cars[i].a}))
  const coupe=vehicles[data.ride]
  coupe.obj=car()
  coupe.p=coupe.obj.position.set(coupe.p.x,0,coupe.p.z)
  pose(coupe)
  return {coupe,vehicles}
}

test('Waterworks exit switches sides and the walker can immediately move away',t=>{
  const {coupe,vehicles}=restoreCoupe(t,22.54,432.81,0)
  const route=passage(coupe,coupe.p,vehicles,clearance)
  assert.ok(createDoorCheck(vehicles,clearance)(coupe))
  const actor=person()
  const exit=beginTransfer(coupe,actor,route,false)
  for(let i=1;i<=120;i++)if(stepTransfer(exit,actor,1/60,i/60))break
  const p=actor.position
  assert.ok(p.distanceTo(route.outside)<1e-6)
  const blocked=p=>wall(p.x,p.z,.4)||vehicles.some(c=>clearance(p,c)<1.28)
  const walker=createOnFoot(actor,ground,blocked)
  const start=p.x
  for(let i=0;i<54;i++)walker.step(1/60,{f:0,r:1,yaw:0})
  assert.ok(p.x-start>3.9)
  assert.equal(route.side,1)
  assert.ok(!blocked(route.outside))
})

test('a seated Bakery save displaced toward the wall must reposition before exiting',t=>{
  const {coupe,vehicles}=restoreCoupe(t,10.6,380.6,5*Math.PI/4)
  assert.ok(Math.hypot(coupe.p.x-10.6,coupe.p.z-380.6)>.9)
  assert.ok(!wall(coupe.p.x,coupe.p.z,2.2,coupe.a))
  const preview=createDoorCheck(vehicles,clearance)
  assert.equal(preview(coupe),false)
  assert.equal(passage(coupe,coupe.p,vehicles,clearance),null)
  coupe.p.set(5,0,380.6)
  pose(coupe)
  assert.ok(preview(coupe))
  const route=passage(coupe,coupe.p,vehicles,clearance)
  assert.ok(!wall(route.outside.x,route.outside.z,.4))
})

test('a Juniper tree cannot overlap the final walking position',t=>{
  const {coupe,vehicles}=restoreCoupe(t,-71.85,315.75,Math.PI/4)
  const route=passage(coupe,coupe.p,vehicles,clearance)
  assert.equal(route,null)
  assert.equal(createDoorCheck(vehicles,clearance)(coupe),false)
})
