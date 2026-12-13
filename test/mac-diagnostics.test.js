import test from 'node:test'
import assert from 'node:assert/strict'
import { Script } from 'node:vm'
import { createSlideDrive, releaseTurn, startTurn, stopTurn } from '../src/slide-drive.js'
import { macCheckPage } from '../tools/portable.mjs'

const build = '0123456789abcdef'
const page = await macCheckPage(build)
const checker = new Script(page.match(/<script>([\s\S]*?)<\/script>/)[1])

// Exercise the offline file picker, the bundled validator and its visible
// report cards together. Only the DOM operations used by this page are needed.
function element(tag) {
  const children = [], fields = new Map()
  function child(type) {
    const next = element(type)
    children.push(next)
    return next
  }
  return {
    tag, children, dataset:{}, textContent:'',
    querySelector(key) {
      if (!fields.has(key)) fields.set(key,child(key))
      return fields.get(key)
    },
    append(...entries){ children.push(...entries) },
    after(...entries){ children.push(...entries) },
    createCaption:()=>child('caption'),createTHead:()=>child('thead'),
    createTBody:()=>child('tbody'),insertRow:()=>child('tr'),
    get visible(){ return [this.textContent,...children.map(c=>c.visible)].join(' ').trim() }
  }
}

async function review(...reports) {
  const files = {files:reports.map(report=>({ name:'test.json', text:async()=>JSON.stringify(report) }))}
  const cards = []
  const elements = {
    files, max:element('max'), air:element('air'),
    reports:{replaceChildren(){},scrollIntoView(){},append:card=>cards.push(card)},
    run:{content:{firstElementChild:{cloneNode:()=>element('article')}}}
  }
  const document = {getElementById:key=>elements[key],createElement:element,querySelector:()=>({content:build})}
  checker.runInNewContext({document,URLSearchParams})
  await files.onchange({target:files})
  assert.equal(files.disabled,false)
  assert.equal(cards.length,reports.length)
  for (const card of cards) {
    assert.equal(card.tag,'article',card.visible)
    assert.ok(['DIAGNOSTIC','INCOMPLETE'].includes(card.dataset.status))
    assert.doesNotMatch(card.visible,/Within targets|completed within|undefined|NaN/)
  }
  return cards.map(card=>card.visible)
}

test('handbrake cards show only measured slip and grip recovery, including profiled runs',async()=>{
  // Synthetic samples deliberately conflict with the unverified JSON summary.
  const inputs=[],poses=[],keys=new Set(),drive=createSlideDrive()
  for(let i=0;i<600;i++){
    drive(i,keys,()=>{})
    const held=[...keys].sort()
    if(inputs.at(-1)?.keys.join()!==held.join())inputs.push({step:i,keys:held})
    const step=i+1, position=[22,0,0], mode=step===1?'walk':step<140?'enter':'drive'
    const lock=Number(step>startTurn&&step<=releaseTurn)
    const slip=step>startTurn&&step<releaseTurn+19 ? .477 : 0
    poses.push({step,position,mode,speed:step<=stopTurn?18:0,visible:true,camera:{position,yaw:0},
      vehicle:mode==='walk'?null:{id:0,gaps:[0,0,0,0],slide:{lock,slip,yawRate:0,gripLoss:lock}}})
  }
  const data={schema:1,build,quality:'air',route:'slide',seconds:10,steps:600,stepHz:60,
    smoke:false,accelerated:false,warnings:[],poses,inputs,peakSlipDeg:999,recoveryMs:999}
  const noGrip=structuredClone(data)
  noGrip.warnings.push('Render profiling enabled')
  noGrip.poses[stopTurn-1].vehicle.slide.slip=.2
  const [slide,profile] = await review(data,noGrip)
  assert.match(slide,/Handbrake turn · AIR/)
  assert.match(slide,/Peak lateral slip 27\.3°/)
  assert.match(slide,/Grip recovery after release 317 ms/)
  assert.match(profile,/Handbrake turn · Render passes · AIR/)
  assert.doesNotMatch(profile,/Grip recovery|999/)
})

const MiB = 1048576
function sample(elapsedMs,glBytes=null) {
  return { elapsedMs,jsHeapBytes:null,textures:14,geometries:27,programs:16,
    glBytes,peakGlBytes:glBytes===null ? null : 300*MiB,glPartial:glBytes===null ? null : false }
}

// Deliberately omit the gameplay trace. A valid startup sample is still
// useful for diagnosis, and must never imply that a run met its targets.
function report(live,cache='unspecified',transferBytes=null) {
  const bytes = {transferBytes, encodedBytes:transferBytes===null ? null : 2*MiB, decodedBytes:3*MiB}
  const loops = live ? [] : Array.from({length:10},(_,i)=>({
    loop:i+1,...sample((i+1)*120000,(150+i)*MiB)
  }))
  return {
    schema:1, build, quality:'max', smoke:false, accelerated:false, warnings:[],
    ...(live ? {route:'live',seconds:60,steps:3600} : {route:'wharf',loopCount:10,seconds:1200,steps:72000}),
    stepHz:60, startup:{
      schema:1, cache, live, timeOrigin:null, started:null, hidden:false,
      readyMs:237, firstDrawMs:309, firstFrameMs:338,
      inputOpportunityMs:live ? 338 : null, firstInputMs:live ? 789 : null,
      navigation:{type:'navigate',workerStartMs:0,responseEndMs:120,protocol:null},
      resources:{entries:1,zeroTransferEntries:transferBytes===0 ? 1 : 0,...bytes,largest:[{file:'game.js',...bytes}]},
      first:sample(309), loops, final:live ? sample(61000) : sample(1200500,166*MiB)
    }
  }
}

test('startup imports distinguish transfer estimates, reported zero and unavailable local file data',async()=>{
  const cold=report(true,'cold',1.5*MiB)
  const warm=report(true,'warm',0)
  const local=report(true)
  local.startup.firstInputMs=null
  const [a,b,c]=await review(cold,warm,local)
  assert.match(a,/cold cache \(declared\)/)
  assert.match(a,/Controls ready \(ms\) 237.0 .*First draw \(ms\) 309.0 .*Next callback \(ms\) 338.0/)
  assert.match(a,/Input opportunity \(ms\) 338.0 .*First input \(ms\) 789.0/)
  assert.match(a,/Transfer estimate 1.50 MiB .*Encoded bodies 2.00 MiB/)
  assert.match(b,/warm cache \(declared\)/)
  assert.match(b,/Transfer estimate 0 B/)
  assert.match(c,/First input \(ms\) —/)
  assert.match(c,/Transfer estimate unavailable/)
  assert.doesNotMatch(c,/Transfer estimate 0/)
})

test('ten-loop comparison uses matching current allocations, distinct from peak and run end',async()=>{
  const measured=report(false)
  // The performance profiler tracks the cumulative peak separately from
  // current allocations. Both should be visible on the same report card.
  measured.frames=72000
  const frames=measured.frames+1
  const cpuMs={samples:frames,total:frames*2,mean:2,peak:4}
  const scene={renders:frames,frames,cpuMs,calls:frames*10,triangles:frames*30,gpuMs:null}
  const peak={bufferBytes:300*MiB,textureBytes:0,targetTextureBytes:0,renderbufferBytes:0,totalBytes:300*MiB}
  measured.renderProfile={frames,cpuMs,passes:{scene},gpu:{supported:false,pending:0,discarded:0},
    memory:{peak,unknownAllocations:0,blockedHooks:[]}}
  measured.startup.loops[3].glPartial=true
  const unavailable=report(false)
  Object.assign(unavailable.startup.loops[0],sample(120000))
  const [a,b]=await review(measured,unavailable)
  assert.match(a,/Wharf memory check · 10 loops/)
  assert.match(a,/Peak GL est. \(MiB\) 300.0/)
  assert.match(a,/Mean time per render pass/)
  assert.match(a,/Loop 1 \(MiB\) 150.00 .*Loop 10 \(MiB\) 159.00 .*Change \(MiB\) \+9.00 .*Run end \(MiB\) 166.00/)
  assert.match(a,/Partial WebGL tracking/)
  assert.match(a,/Loop 7 156.00/)
  assert.doesNotMatch(a,/First input \(ms\)|Door actions/)
  assert.match(b,/Loop 1 \(MiB\) — .*Change \(MiB\) —/)
})

test('malformed startup data cannot supply display values or hide later files',async()=>{
  const broken=report(true)
  broken.startup.cache='<img src=x>'
  const [bad,next]=await review(broken,report(true))
  assert.doesNotMatch(bad,/img src|Input opportunity/)
  assert.match(bad,/invalid or missing startup/)
  assert.match(next,/Input opportunity/)
})

test('After Hours imports remain diagnostic even with conflicting grading fields',async()=>{
  const callbacks={intervals:4,activeMs:158,medianMs:16,p95ms:110,p99ms:110,worstMs:110,over100ms:1}
  const data={schema:'astra.after-hours.callbacks.v1',build,classification:'Diagnostic only',
    quality:'max',width:1920,height:1080,callbacks,activities:{fare:callbacks},stopped:'manual'}
  const [card]=await review({...data,status:'PASS',route:'drive',notes:{machine:'untrusted'}})
  assert.match(card,/After Hours · MAX/)
  assert.match(card,/Diagnostic only/)
  assert.match(card,/Fare/)
  assert.match(card,/p99.*110/)
  assert.doesNotMatch(card,/untrusted|callbacks\/s/)
  for(const bad of [{width:0},{activities:{fare:{...callbacks,over100ms:-1}}},{callbacks:{...callbacks,p95ms:999}}]){
    const [invalid]=await review({...data,...bad})
    assert.match(invalid,/Invalid After Hours/)
  }
})
