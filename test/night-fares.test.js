import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,PerspectiveCamera} from 'three'
import {nightFares,validate} from '../src/night-fares.js'
import {night} from '../src/daylight.js'
import {liftAdvice} from '../src/activities.js'
import {car} from '../src/car.js'
import {pose} from '../src/driving.js'
import {record,resetObstacles} from '../src/obstacles.js'
import {createTraction} from '../src/vehicle-motion.js'
import {advanceVehicle} from '../src/vehicle-impact.js'
import {seedDistrict} from '../src/district.js'
import {createTraffic} from '../src/traffic.js'
import {createCableLine} from '../src/cable-line.js'
import {createController} from '../src/settings.js'
import {createCity} from '../src/city.js'

const dt=1/60
function setup({accept=true,rep=0,stress=false,integrated=false}={}){
  resetObstacles()
  record(9.2,69.2,.25) // Lombard signal
  night.value=1
  const scene=new Scene(),camera=new PerspectiveCamera(),cars=[],commits=[]
  const tram=createCableLine(),slide=createTraction()
  function addCar(x,z,a,variant,color,auto=0){
    const obj=car(color,variant,cars.length)
    scene.add(obj)
    const c={p:obj.position.set(x,0,z),obj,a,variant,auto}
    pose(c)
    cars.push(c)
    return c
  }
  seedDistrict({afterHours:true,stress,south:integrated,pedestrian(){},addCar})
  let message='',tick=0,speed=0
  const modules={}
  const city=integrated?createCity({modules,now:()=>tick,vehicleCount:cars.length}):
    {commit(...args){commits.push(args);return accept},reputation(){return rep}}
  const ride=cars[0],traffic=createTraffic({cars,tram,crowd:[],pose,seed:630,onIncident:city.emit})
  traffic.rebuild({p:ride.p,ride})
  const fares=nightFares(scene,cars,tram,city,(who,cam,target,hint,caption)=>{
    message=who?hint+' '+caption:''
  })
  modules.fares={validate,snapshot:fares.snapshot,restore:fares.restore}
  function step(ticks=1,{driver=ride,busy=false,velocity=0,pad=false,drive=false,brake=false,handbrake=false}={}){
    for(let i=0;i<ticks;i++){
      const time=++tick*dt
      let impact
      if(drive){
        const motion=slide.step(ride,speed,0,brake?0:1,0,brake,handbrake,0,dt)
        const hit=advanceVehicle(ride,motion,dt,traffic.blocked)
        if(hit){
          impact={time,force:hit.force}
          if(integrated&&hit.kind==='car')traffic.deflect(hit,time,ride)
        }
        speed=motion.speed
        pose(ride)
      }else speed=velocity
      if(drive||integrated)traffic.update({dt,time,ride,transfer:fares.crossing,p:ride.p,camera})
      fares.step(dt,time,driver?.p??ride.p,driver,busy,speed,slide,impact,true)
    }
    fares.paint(camera,pad)
    return message
  }
  function park(z){
    ride.p.z=z
    pose(ride)
  }
  function board(){
    assert.match(step(),/Give/)
    fares.press()
    const greeting=step()
    assert.ok(fares.crossing)
    assert.match(step(430),/↑/)
    const seated=ride.obj.userData.cabin.children.find(o=>o.userData.animate)
    assert.equal(seated.position.x,.4)
    return greeting
  }
  return {step,park,board,ride,fares,commits,addCar,cars,scene,city,get speed(){return speed},get tick(){return tick}}
}

for(const stress of [false,true])test('Hyde street traffic, two paid Moth rides and a separate Crumb memory with '+(stress?139:85)+' cars',()=>{
  const game=setup({stress,integrated:true})
  const {step,board,ride,fares,city,park,cars}=game
  assert.equal(cars.length,stress?139:85)
  assert.equal(cars[2].p.x,3.4)
  assert.equal(cars[8].p.x,3.4)
  function driveTo(z){
    for(let i=0;i<1400;i++){
      const brake=ride.p.z-z<=game.speed**2/48
      step(1,{drive:true,brake})
      if(brake&&!game.speed)break
    }
    assert.ok(Math.abs(ride.p.z-z)<6,ride.p.z)
    assert.ok(fares.busy)
    step(600)
    assert.ok(!fares.busy&&!fares.crossing)
  }
  function curb(){
    for(let i=0;i<900;i++)if(step().includes('Give'))return
    assert.fail(step())
  }
  step(180,{driver:null,busy:true})
  curb()
  fares.press()
  fares.interrupt()
  step()
  assert.equal(fares.busy,false)
  assert.ok(city.payForward(18,90))
  assert.match(board(),/Paloma/)
  assert.equal(fares.route.goal.z,-41)
  assert.deepEqual(fares.pickups().map(place=>place.pickup),['Crumb'])
  assert.equal(city.cash,115)
  driveTo(-41)
  assert.equal(city.cash,136)
  assert.equal(city.reputation(5,-41),8)
  curb()
  assert.equal(fares.route,null)
  assert.ok(Math.abs(fares.pickups().find(place=>place.pickup==='Moth').z+41)<10)
  assert.ok(fares.status().offer)
  assert.match(board(),/velvet wheels/)
  assert.equal(fares.route.goal.z,-278)
  assert.ok(fares.route.segments.at(-1).to.z<ride.p.z)
  assert.match(step(),/Moth.*Hyde Street Pier/)
  driveTo(-278)
  assert.equal(fares.route,null)
  assert.equal(city.cash,165)
  assert.equal(city.snapshot().riders[0].trips,2)
  const paid=city.snapshot()
  assert.ok(city.restore(paid,game.tick))
  park(71.7)
  curb()
  assert.match(board(),/velvet wheels/)
  step(2,{driver:null,busy:true})
  assert.equal(fares.route,null)
  assert.ok(!fares.busy&&!fares.crossing)
  assert.deepEqual(city.snapshot(),paid)
  park(153)
  curb()
  assert.match(board(),/sourdough/)
  assert.equal(fares.route.goal.z,94)
  driveTo(94)
  assert.equal(city.cash,181)
  assert.deepEqual(city.snapshot().modules.fares,{v:1,moth:'smooth',crumb:'smooth'})
  const both=city.snapshot()
  assert.equal(city.restore({...both,modules:{fares:{...both.modules.fares,moth:'bad'}}},game.tick),false)
  assert.deepEqual(city.snapshot(),both)
  assert.ok(city.restore(undefined,game.tick))
  assert.equal(city.cash,120)
  assert.deepEqual(fares.snapshot(),{v:1,moth:null,crumb:null})
  assert.ok(city.restore(both,game.tick))
  step(600)
  assert.deepEqual(city.snapshot(),both)
})

test('two real drives, single settlement per exit and deterministic recognition',()=>{
  function run(){
    const game=setup()
    const {step,board,ride,commits,fares}=game
    function driveTo(z){
      for(let i=0;i<1400;i++){
        const brake=ride.p.z-z<=game.speed**2/48
        step(1,{drive:true,brake})
        if(brake&&!game.speed)break
      }
      assert.ok(Math.abs(ride.p.z-z)<6,ride.p.z)
      step(600)
    }
    assert.match(board(),/Paloma/)
    driveTo(-41)
    assert.equal(commits.length,1)
    assert.match(board(),/velvet wheels/)
    driveTo(-278)
    assert.equal(commits.length,2)
    for(const [slot,data,{event}] of commits){
      assert.equal(slot,'fares')
      assert.ok(validate(data))
      assert.equal(event.vehicleId,0)
      assert.equal(event.kind,'fare-complete')
      assert.equal(event.intensity,1)
      assert.equal(event.riderId,'moth')
      assert.ok(Number.isInteger(event.amount)&&event.amount>=1&&event.amount<=500)
      assert.ok(Number.isInteger(event.tick))
    }
    assert.deepEqual(fares.snapshot(),{v:1,moth:'smooth',crumb:null})
    return commits
  }
  assert.deepEqual(run(),run())
})

for(const [rider,pickup,stops] of [['Crumb',153,[94]],['Moth',72,[-41,-278]]]){
  test(rider+' distinguishes rail, curb, heading and approaching traffic at each door',()=>{
    const {ride,park,step,fares,addCar,board,commits}=setup()
    const passing=addCar(4.8,240,0,1,0,6)
    function stop(x,z,a=0){
      ride.p.x=x
      ride.a=a
      park(z)
      step()
      return fares.status()
    }
    function checkDoor(z){
      assert.equal(stop(0,z).hint,'Move right of the tracks')
      const [,line,curbHint]=liftAdvice({ride,p:ride.p,fares},{guide:'I'})
      assert.match(line,/Move right of the tracks/)
      assert.equal(curbHint,true)
      assert.equal(stop(3.4,z,Math.PI).hint,'Face north on Hyde')
      assert.equal(stop(7.36,z).hint,'Move left into the lane')
      passing.p.z=z+4.7
      assert.match(stop(3.4,z).hint,/Wait for traffic/)
      fares.press()
      step()
      assert.equal(fares.crossing,undefined)
      passing.p.z=240
    }
    if(rider==='Moth')for(const z of [59,69])assert.equal(stop(3.4,z).hint,'Back up from the junction')
    let z=pickup
    for(const [i,goal] of stops.entries()){
      checkDoor(z)
      const ready=stop(3.4,z)
      assert.equal(ready.rider,rider)
      assert.ok(ready.offer,ready.hint)
      board()
      assert.equal(fares.route.goal.z,goal)
      checkDoor(goal)
      assert.equal(commits.length,i)
      assert.equal(stop(3.4,goal).state,'leaving')
      step(600)
      assert.equal(commits.length,i+1)
      z=goal
    }
  })
}

test('clear approach required, recheck moving traffic, recover on interruption and swap',()=>{
  const {step,ride,fares,board,commits,park,cars,addCar}=setup({stress:true})
  night.value=0
  assert.equal(step(),'')
  night.value=1
  assert.match(step(2,{velocity:.6}),/Stop alongside/)
  assert.match(step(2,{pad:true}),/D-pad/)
  const panel=ride.obj.getObjectByName('Right door')
  const blocker=addCar(3.5,72,0,1)
  assert.match(step(),/blocked/)
  fares.press()
  step()
  assert.equal(fares.crossing,undefined)
  blocker.p.z=100
  step()
  fares.press()
  step(60)
  blocker.p.z=72
  step()
  assert.equal(fares.crossing,undefined)
  assert.equal(panel.rotation.y,0)
  blocker.p.z=100
  board()
  park(-41)
  step(32)
  assert.ok(panel.rotation.y>.1)
  step(1,{velocity:1})
  assert.equal(panel.rotation.y,0)
  step(20)
  step(1,{driver:null,busy:true})
  assert.equal(panel.rotation.y,0)
  assert.equal(fares.crossing,undefined)
  step(100,{driver:cars[1]})
  assert.equal(commits.length,0)
})

test('host rejection, reputation, rough ride, restore and empty legacy slot',()=>{
  for(const accept of [false,true]){
    const {step,board,ride,fares,park,commits}=setup({accept,rep:-40})
    assert.match(board(),/Go easy/)
    step(90,{drive:true})
    step(12,{drive:true,handbrake:true})
    park(-41)
    step(620)
    assert.equal(commits.length,1)
    assert.equal(commits[0][1].moth,'rough')
    assert.equal(fares.snapshot().moth,accept?'rough':null)
    const save=fares.snapshot()
    assert.ok(fares.restore(save))
    park(71.7)
    assert.match(board(),accept?/glove box/:/Go easy/)
    assert.ok(!fares.restore({...save,moth:'forged'}))
    assert.ok(fares.restore(null))
    assert.equal(fares.snapshot().moth,null)
    assert.equal(ride.obj.userData.cabin.children.some(o=>o.userData.animate),false)
    assert.equal(commits.length,1)
  }
  for(const bad of [[],false,1,'x',{v:1,moth:null},{v:1,moth:null,crumb:null,cash:500}])assert.equal(validate(bad),false)
})

test('Crumb keeps separate memories and can recognize a detour',()=>{
  const {park,step,board,commits,fares}=setup()
  park(153)
  assert.match(board(),/sourdough/)
  step(420,{velocity:18})
  park(94)
  step(590)
  assert.equal(commits.length,1)
  assert.equal(commits[0][2].event.riderId,'crumb')
  assert.deepEqual(fares.snapshot(),{v:1,moth:null,crumb:'scenic'})
  park(153)
  step(3)
  assert.match(board(),/scenic route/)
})

test('D-pad Down is a single edge, independent of Y, RB and the map',t=>{
  const buttons=Array.from({length:16},()=>({pressed:false,value:0}))
  const saved=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
    getGamepads:()=>[{mapping:'standard',axes:[],buttons}]
  }})
  t.after(()=>saved?Object.defineProperty(globalThis,'navigator',saved):delete globalThis.navigator)
  const {step,fares}=setup({rep:55})
  const controller=createController()
  assert.match(step(1,{pad:true}),/D-pad/)
  buttons[13].pressed=true
  const pad=controller()
  assert.ok(pad.down&&!pad.use&&!pad.cable&&!pad.map)
  if(pad.down)fares.press()
  assert.match(step(),/cable crew/)
  assert.equal(controller().down,false)
  assert.ok(fares.crossing)
  fares.restore(null)
  assert.equal(fares.crossing,undefined)
})

test('the passenger can board every body style and the driver can leave at any time',()=>{
  for(let variant=0;variant<4;variant++){
    const {ride,step,fares,commits,addCar}=setup()
    const driver=addCar(1.1,71.7,0,variant)
    ride.p.z=104
    assert.match(step(2,{driver}),/Give/)
    fares.press()
    step(480,{driver})
    const cabin=driver.obj.userData.cabin
    assert.equal(cabin.children.filter(o=>o.userData.animate).length,1)
    step(1,{driver:null,busy:true})
    assert.ok(!cabin.children.some(o=>o.userData.animate))
    assert.equal(driver.obj.getObjectByName('Right door').rotation.y,0)
    assert.equal(commits.length,0)
  }
})
