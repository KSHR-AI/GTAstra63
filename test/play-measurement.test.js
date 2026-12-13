import test from 'node:test'
import assert from 'node:assert/strict'
import { createSample, limit, measurePlay } from '../src/play-measurement.js'
import { checkDrive } from '../tools/drive-analysis.mjs'

const build='0123456789abcdef'
const sample=()=>createSample(build,'air',1280,720)
const activities={fares:{busy:false},pursuit:{active:false},pulse:{state:{active:false}},
  daylight:{mode:'afternoon'},weather:{mode:'clear'}}

test('elapsed callback gaps include genuine long frames and count strictly over 100 ms',()=>{
  const run=sample()
  for(let i=0;i<=100;i++)run.frame(70000+i*(i+1)/2,activities)
  run.frame(77050,activities)
  const data=run.report('manual')
  assert.deepEqual(data.callbacks,{intervals:101,activeMs:7050,medianMs:51,p95ms:96,p99ms:100,worstMs:2000,over100ms:1})
  assert.equal(data.classification,'Diagnostic only')
  assert.equal(checkDrive(data).status,'INCOMPLETE')
  assert.deepEqual(Object.keys(data).sort(),['activities','build','callbacks','classification','height','quality','schema','stopped','width'])
})

test('breaks exclude gaps even if pause and resume happen inside one callback interval',()=>{
  const run=sample()
  const fare={...activities,fares:{busy:true,rider:'private'},save:'private',position:[99,42]}
  const both={...activities,pursuit:{active:true},pulse:{state:{active:true}},weather:{mode:'coast'},daylight:{mode:'night'}}
  run.frame(20,activities)
  run.frame(36,fare)
  run.frame(260,activities)
  run.interrupt()
  run.interrupt()
  run.frame(50000,both)
  run.frame(50020,activities)
  const data=run.report('manual')
  assert.equal(data.callbacks.activeMs,260)
  assert.equal(data.activities.other.activeMs,16)
  assert.equal(data.activities.fare.over100ms,1)
  assert.equal(data.activities.fare.activeMs,224)
  for(const group of ['tide','pulse','coast','night'])assert.equal(data.activities[group].activeMs,20)
  assert.doesNotMatch(JSON.stringify(data),/private|50000|position|rider|save|device|url|timeOrigin|started/)
})

test('bounded sample retains the last active hitch, never rolls over or exports empty timing',()=>{
  const run=sample()
  assert.equal(run.report('manual'),null)
  for(let i=0;i<limit;i++)assert.equal(run.frame(i*10,activities),false)
  assert.equal(run.frame(limit*10+300,activities),true)
  const data=run.report('limit')
  assert.equal(data.callbacks.intervals,limit)
  assert.equal(data.callbacks.worstMs,310)
  assert.equal(data.activities.fare,undefined)
  assert.ok(JSON.stringify(data).length<2048)
})

test('only focused gameplay counts and every stop detaches the sampler and its listeners',t=>{
  let status,stop,now=0,paused=false,focused=true,draws=0
  t.mock.method(performance,'now',()=>now)
  globalThis.window=new EventTarget()
  globalThis.document=Object.assign(new EventTarget(),{
    hidden:false,hasFocus:()=>focused,
    // The overwrite prompt has its own actions before the main pause options.
    querySelector:selector=>selector==='#pauseOptions .actions'?{after(){}}:null,
    createElement:()=>({setAttribute(){},append(s,b){status=s;stop=b}})
  })
  t.after(()=>{delete globalThis.window;delete globalThis.document})
  const gl={canvas:new EventTarget(),drawingBufferWidth:1280,drawingBufferHeight:720}
  const button=new EventTarget()
  for(const reason of ['manual','resize','profile change','context loss']){
    let detached=0
    const runner=measurePlay({build,gl,button,graphics:{name:'air'},activities,
      play(){draws++},playing:()=>!paused,detach(){detached++}})
    const frame=ms=>runner.frame(now+=ms)
    frame(1)
    frame(4000) // loading
    frame(120)
    paused=true
    runner.interrupt()
    frame(17000)
    paused=false
    runner.interrupt()
    frame(300)
    window.dispatchEvent(new Event('blur'))
    frame(10000) // focus returned between callbacks
    focused=false
    frame(900)
    focused=true
    frame(500)
    document.dispatchEvent(new Event('visibilitychange'))
    frame(18000)
    frame(16)
    if(reason==='manual')stop.onclick()
    if(reason==='resize')window.dispatchEvent(new Event('resize'))
    if(reason==='profile change')button.dispatchEvent(new Event('click'))
    if(reason==='context loss')gl.canvas.dispatchEvent(new Event('webglcontextlost'))
    assert.equal(stop.textContent,'Download JSON')
    const message=status.textContent
    assert.ok(message.includes('Stopped ('+reason+') · 2 intervals'))
    window.dispatchEvent(new Event('blur'))
    assert.equal(status.textContent,message)
    assert.equal(detached,1)
    const before=draws
    frame(20) // a callback queued before stopping must still play
    assert.equal(draws,before+1)
  }
})
