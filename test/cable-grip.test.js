import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {createCableAudio} from '../src/cable-audio.js'
import {cableStops,createCableLine,resetCableLine,saveTram,stepCableLine,blocksTramCar} from '../src/cable-line.js'
import {takeGrip,mark,tolerance} from '../src/cable-grip.js'
import {cableRide} from '../src/cable-ride.js'
import {signalPhase} from '../src/traffic.js'
import {person} from '../src/person.js'
import {ground} from '../src/world.js'

const dt=1/60,green=()=>'north'
function service(direction=-1,stop='Russian Hill'){
  const tram=createCableLine()
  resetCableLine(tram,[],[],null,{stop,direction})
  tram.grip=takeGrip(tram)
  let ticks=0
  function step(input=1,signal=green,nearby=[]){
    const z=tram.p.z
    if(tram.grip)tram.grip.input=input
    const time=++ticks*dt
    stepCableLine(tram,dt,time,nearby,null,null,signal)
    assert.ok(Math.abs(tram.velocity)<=4.4&&Math.abs(tram.p.z-z)<=4.4*dt+1e-8)
    assert.equal(tram.p.y,ground(-3,tram.p.z))
    return time
  }
  return {tram,step}
}

function until(done,advance){
  for(let i=0;i<3600;i++){
    if(done())return
    advance()
  }
  assert.fail('Unexpected hold on Hyde')
}

function run({tram,step},{ring=true,offset=0,tick=()=>{}}={}){
  let brake=false,called=false
  const g=tram.grip
  for(let i=0;i<60*85;i++){
    const time=step(brake?-1:1,signalPhase)
    tick(time)
    if(tram.stopped&&g.result)return g.result
    if(!tram.stopped&&!g.red){
      if(ring&&!called&&g.distance<=19){g.ring(time);called=true}
      if(g.prediction<=offset)brake=true
    }
  }
  assert.fail('Coach did not arrive')
}

test('the grip follows the whole line both ways, including red lights and terminal turns',()=>{
  const s=service(),{tram}=s
  const order=[]
  for(let i=1;i<=12;i++){
    const result=run(s)
    assert.ok(result.success,JSON.stringify(result))
    assert.equal(tram.grip.streak,i)
    assert.equal(tram.velocity,0)
    const distance=Math.abs(cableStops.find(c=>c.name===tram.current).z-tram.p.z)
    assert.ok(Math.abs(distance-mark)<=tolerance)
    order.push(tram.current)
    // Let the dwell finish so the next run starts with a new leg.
    until(()=>!tram.stopped,s.step)
  }
  assert.deepEqual(order,[3,2,1,0,1,2,3,4,5,6,5,4].map(i=>cableStops[i].name))
})

test('a clean stop needs a call in range and a real brake, with distinct near misses',()=>{
  const late=run(service(),{offset:-.84})
  assert.equal(late.success,false)
  assert.ok(late.error< -tolerance)
  const silent=run(service(1),{ring:false})
  assert.ok(silent.dock&&!silent.success)
  const {tram,step}=service()
  for(let i=0;i<2000&&tram.current==='Russian Hill';i++){
    const time=step()
    if(!tram.grip.called&&tram.grip.distance<20)tram.grip.ring(time)
  }
  assert.ok(tram.grip.called&&!tram.grip.result.success)
  assert.equal(tram.p.z,-18)
})

test('an early brake can be corrected on this approach, without a reset',()=>{
  const s=service(),{tram,step}=s
  until(()=>tram.grip.distance<=18,step)
  tram.grip.ring(30)
  until(()=>tram.grip.distance<=8.8,step)
  until(()=>!tram.velocity,()=>step(-1))
  assert.ok(!tram.stopped&&tram.grip.prediction>tolerance)
  assert.ok(run(s,{ring:false}).success)
})

test('red holds, a parked blocker and idle recovery all outrank manual input',()=>{
  const {tram,step}=service()
  for(let i=0;i<1000;i++)step(1,()=> 'red')
  assert.ok(tram.grip.held&&tram.grip.red)
  assert.ok(tram.p.z>=76.2&&tram.velocity===0)
  const parked={p:{x:-3,z:60},a:0}
  for(let i=0;i<1000&&tram.direction===-1;i++){
    step(1,green,[parked])
    assert.ok(!blocksTramCar(tram,parked.p,0))
  }
  assert.equal(tram.direction,1)
  const learner=service(1)
  for(let i=0;i<900;i++)learner.step(-1)
  assert.ok(!learner.tram.grip&&learner.tram.p.z>78)
})

test('bell practice is debounced, silent between presses and independent of boarding',()=>{
  const {tram}=service()
  const g=tram.grip
  g.ring(1)
  g.ring(1.1)
  assert.equal(g.bellAt,1)
  g.ring(1.32)
  assert.match(g.echo,/320 ms/)
  assert.equal(g.called,false)
  assert.deepEqual(saveTram(tram),{stop:'Russian Hill',direction:-1})
  resetCableLine(tram,[],[],null,saveTram(tram))
  assert.ok(tram.riding&&!tram.grip)
})

test('a local steps up, rides the grade, then clears on load without joining traffic',()=>{
  const s=service(),{tram}=s,scene=new Group(),object=new Group(),player=person()
  const crowd=[]
  scene.add(object)
  const ride=cableRide(tram,{object,update(){}},player,[],crowd,new PerspectiveCamera(),{reset(){}},null,null,true)
  ride.reset()
  assert.ok(ride.toggleGrip())
  const tick=time=>ride.tick(dt,time)
  const result=run(s,{tick})
  assert.ok(result.success)
  const guest=scene.children[1]
  assert.ok(guest&&guest.position.x> -2)
  for(let i=0;i<500;i++)tick(s.step())
  assert.ok(result.boarded&&guest.userData.rail)
  assert.ok(object.worldToLocal(guest.position.clone()).distanceTo(new Vector3(.59,.66,2.52))<1e-6)
  assert.equal(crowd.length,0)
  ride.request('Wharf')
  assert.ok(ride.toggleGrip()&&!tram.grip)
  assert.equal(ride.destination,'Wharf')
  ride.reset()
  assert.equal(scene.children.length,1)
})

test('manual strikes use the moving bell bus once, including between draws, and never queue on mute',()=>{
  const {tram}=service()
  const strikes=[]
  const node=()=>({frequency:{},gain:{},pan:{},connect(){},start(){},setPeriodicWave(){}})
  const context={createBiquadFilter:node,createOscillator:node,createPeriodicWave(){}}
  const update=createCableAudio(context,{},{
    pan:node,gain:node,lowpass:node,noise:node,target(){},play(){},
    ring(partials,now){assert.equal(partials[0][0],732);strikes.push(now)}
  })
  function sample(t){
    context.currentTime=t
    update(tram,tram.p,0,t)
  }
  sample(0)
  tram.grip.ring(0)
  sample(.1)
  sample(.2)
  tram.grip.ring(.32)
  sample(.4)
  sample(.4)
  update()
  tram.grip.ring(.72)
  sample(1)
  sample(1.1)
  assert.deepEqual(strikes,[.1,.4])
})

test('stopping on a signal mark waits for green, without the inactivity handback',()=>{
  const {tram,step}=service(-1,'Filbert')
  const red=()=>'red'
  until(()=>tram.grip.prediction<=.05,()=>step(1,red))
  until(()=>!tram.velocity,()=>step(-1,red))
  const z=tram.p.z
  assert.ok(Math.abs(z-136.2-mark)<tolerance)
  for(let i=0;i<600;i++)step(1,red)
  assert.ok(tram.grip?.held&&tram.p.z===z)
  step()
  assert.ok(tram.p.z<z)
})

test('unattended passenger service and a held grip share motion until a manual input changes it',()=>{
  const manual=service(),passenger=service()
  passenger.tram.grip=null
  for(let i=0;i<60*80;i++){
    for(const s of [manual,passenger])s.step(1,signalPhase)
    const {tram}=manual
    for(const field of ['velocity','stopped','dwell','direction','current','next']){
      assert.equal(tram[field],passenger.tram[field])
    }
    assert.equal(tram.p.z,passenger.tram.p.z)
  }
  for(let i=0;i<180;i++){manual.step(-1);passenger.step()}
  assert.notEqual(manual.tram.p.z,passenger.tram.p.z)
})

test('disabled shifts and boarding steps ignore takeovers, pending exits survive an active shift',()=>{
  const {tram}=service()
  const player=person(),object=new Group()
  const args=[tram,{object,update(){}},player,[],[],new PerspectiveCamera(),{reset(){}}]
  const disabled=cableRide(...args)
  disabled.reset()
  assert.ok(!disabled.toggleGrip()&&!tram.grip)
  const ride=cableRide(...args,null,null,true)
  ride.reset()
  assert.ok(ride.toggleGrip())
  ride.request('Russian Hill')
  ride.tick(dt,0)
  assert.ok(ride.crossing&&!ride.crossing.enter)
  assert.ok(!ride.toggleGrip()&&!tram.grip)
  for(let i=1;i<=90;i++)ride.tick(dt,i*dt)
  assert.equal(tram.riding,false)
  assert.ok(!ride.toggleGrip()&&!tram.grip)
})
