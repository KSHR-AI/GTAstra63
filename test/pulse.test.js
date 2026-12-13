import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Scene} from 'three'
import {createPulse} from '../src/pulse.js'
import {pulseKey} from '../src/pulse-panel.js'
import {createController} from '../src/settings.js'

function street(wall=()=>false){
  const player=new Group(),arm=new Group(),fore=new Group()
  arm.name='arm1'
  fore.name='fore1'
  player.add(arm)
  arm.add(fore)
  const scene=new Scene(),camera=new PerspectiveCamera(60,16/9,.06,2000)
  camera.position.set(3,1.6,5)
  player.position.set(3,0,5)
  const events=[],sounds=[]
  const pulse=createPulse({scene,player,camera,ground:()=>0,wall,
    sound:key=>sounds.push(key),onIncident:event=>{events.push(event);return false}})
  let ticks=0
  function step(count=1,reduced=false){
    for(let i=0;i<count;i++)pulse.step(++ticks/60,0,reduced)
    pulse.paint(ticks/60,reduced)
  }
  return {player,scene,camera,pulse,s:pulse.state,step,events,sounds}
}

test('Pulse starts dormant, scores only deliberate edges, limits incidents even across re-equip',()=>{
  const {pulse,step,events,s,scene,sounds}=street()
  pulse.press()
  step()
  assert.equal(scene.children.length,0)
  pulse.toggle()
  step()
  assert.ok(s.locked)
  pulse.press()
  pulse.interrupt()
  step()
  assert.deepEqual(events,[])
  pulse.press()
  pulse.press()
  step()
  assert.equal(s.score,100)
  assert.equal(s.cells,2)
  assert.deepEqual(events,[{kind:'pulse-burst',x:3,z:5,tick:4,intensity:.45}])
  pulse.press()
  step(35)
  assert.equal(s.score,100)
  pulse.stop()
  assert.equal(scene.children[0].visible,false)
  pulse.toggle()
  pulse.press()
  step()
  assert.equal(events.length,1)
  assert.equal(scene.children.length,1)
  step(180)
  pulse.press()
  step()
  assert.equal(events.length,2)
  assert.equal(sounds.filter(s=>s==='pulse').length,3)
  pulse.restore()
  step()
  assert.ok(!s.active)
})

test('lantern moves in the world, misses consume charge, timeout drains the chain and recovers',()=>{
  const {pulse,step,camera,s,sounds,events}=street()
  pulse.toggle()
  pulse.press()
  step()
  assert.equal(s.chain,1)
  step(34)
  const p=s.target.clone()
  camera.rotation.y=Math.PI
  for(let i=0;i<2;i++){
    pulse.press()
    step(25)
  }
  assert.equal(s.score,100)
  assert.equal(s.cells,0)
  assert.equal(events.length,1)
  pulse.press()
  step(54)
  assert.ok(p.distanceTo(s.target)>1)
  assert.equal(s.cells,3)
  assert.ok(sounds.includes('pulseReady'))
  step(s.duration-s.age)
  assert.ok(s.shock)
  assert.equal(s.chain,0)
  assert.equal(s.cells,0)
  pulse.press()
  step(84,true)
  assert.ok(!s.shock&&s.live)
  camera.lookAt(s.target)
  pulse.press()
  step(1,true)
  assert.equal(s.score,200)
  assert.equal(events.length,2)
})

test('no pulse through a wall, no queued input leaks after stow, and no unbounded geometry',()=>{
  let blocked=true
  const {pulse,step,s,events,scene,camera}=street((x,z)=>blocked&&z<3)
  pulse.toggle()
  pulse.press()
  step()
  assert.ok(s.blocked&&!s.live)
  assert.deepEqual(events,[])
  blocked=false
  step(15)
  assert.ok(s.locked)
  blocked=true
  step()
  assert.ok(!s.locked)
  pulse.press()
  pulse.stop()
  blocked=false
  pulse.toggle()
  step()
  assert.deepEqual(events,[])
  for(let n=0;n<800;n++){
    if(n%2===0)camera.lookAt(s.target)
    else camera.rotation.y=Math.PI
    pulse.press()
    step(1,n>=400)
    assert.equal(scene.children.length,1)
    for(const mesh of scene.children[0].children){
      assert.ok(mesh.count<=mesh.instanceMatrix.count)
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    }
  }
  assert.equal(s.chain,6)
  assert.ok(s.score>2100)
})

test('custom O has an unassignable fallback and RT edges leave continuous driving values intact',t=>{
  assert.equal(pulseKey({command:k=>k}),'KeyO')
  assert.equal(pulseKey({command:()=> 'KeyW'}),'BracketRight')
  const buttons=Array.from({length:16},()=>({pressed:false,value:0}))
  const pad={mapping:'standard',axes:[0,0,0,0],buttons}
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[pad]}})
  t.after(()=>original?Object.defineProperty(globalThis,'navigator',original):delete globalThis.navigator)
  const read=createController()
  read()
  buttons[7]={pressed:true,value:.9}
  buttons[15].pressed=true
  const first=read(),held=read()
  assert.ok(first.pulse&&first.right)
  assert.ok(!held.pulse&&!held.right)
  assert.equal(held.throttle,.9)
})

test('a stowed lantern uses the last release across reloads, even between two onsets',()=>{
  function run(reload){
    const {pulse,events,s}=street()
    const burst=t=>{pulse.press();pulse.step(t/60,0,false)}
    pulse.toggle()
    burst(2748)
    for(let t=2749;t<=2964;t++){
      if(t===2856||t===2964)pulse.press()
      pulse.step(t/60,0,false)
    }
    pulse.stop()
    const saved=pulse.snapshot()
    assert.deepEqual(saved,{v:1,release:2964})
    if(reload)pulse.restore(JSON.parse(JSON.stringify(saved)),2748)
    assert.equal(s.active,false)
    pulse.toggle()
    assert.equal(s.score,0)
    burst(3018)
    assert.equal(events.length,1)
    pulse.stop()
    pulse.toggle()
    burst(3198)
    assert.equal(events.length,2)
    pulse.restore(null,3198)
    pulse.toggle()
    burst(3199)
    assert.equal(events.length,2)
    pulse.restore()
    assert.equal(pulse.snapshot(),null)
    return events
  }
  assert.deepEqual(run(true),run(false))
})
