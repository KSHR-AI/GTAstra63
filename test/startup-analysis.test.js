import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera} from 'three'
import {seedDistrict} from '../src/district.js'
import {createTrace} from '../src/recording.js'
import {frameStats} from '../src/performance.js'
import {checkDrive} from '../tools/drive-analysis.mjs'
import {v1Inputs} from '../tools/handling-v1.mjs'

// Synthetic poses and timings exercise classification only. Use the actual
// recorder for the global key clock, mode transitions and sample cadence.
function trace(repeating) {
  const player = new Group(), camera = new PerspectiveCamera(), cars = []
  player.position.set(-1.6,51,74)
  seedDistrict({pedestrian(){},addCar(x,z,a,variant,color,auto=0) {
    const obj = new Group()
    cars.push({obj,p:obj.position.set(x,0,z),a,auto,variant})
  }})
  const route = repeating ? 'wharf' : 'drive', seconds = repeating ? 1200 : 60
  let resets = 0
  const session = createTrace({route,seconds,player,camera,cars,scripted:true,
    resetLoop:repeating ? () => resets++ : undefined})
  const keys = new Set()
  while (!session.done) {
    session.beforeStep(keys,()=>{})
    const step = session.trace.steps%7200+1
    const car = step < 4281 ? cars[0] : cars[59]
    const mode = step<31 ? 'walk' : step<116 ? 'enter' : step<2431 ? 'drive' : step<2530 ? 'exit'
      : step<4281 ? 'walk' : step<4370 ? 'enter' : step<5798 ? 'drive' : step<5896 ? 'exit' : 'walk'
    const [x,z] = step<31 ? [-1.6,74] : step<165 ? [1,71] : step<340 ? [1,88] : step<2250 ? [0,50]
      : step<2700 ? [.19,-278.57] : step<4000 ? [0,-355] : step<4700 ? [-6.6,-279]
      : step<5300 ? [-3.4,-10] : step<6000 ? [-6.56,79.36] : [-1.6,74]
    player.position.set(x,1,z)
    car.p.copy(player.position)
    const speed = z===88 ? -5 : step>=7031 || z===-278.57 || z===79.36 ? 0 : 12
    session.afterStep({speed, yaw:step>3200 && step<3310 ? 3.14 : 0, pitch:0, steering:step<240 ? -.2 : .2,
      ride:mode==='drive' ? car : null, transfer:['enter','exit'].includes(mode) ? {enter:mode==='enter',car} : null})
  }
  assert.equal(resets,repeating ? 9 : 0)
  for (const p of session.trace.poses) if (p.vehicle) p.vehicle.gaps = [0,.02,0,0]
  return {...session.trace,route,seconds}
}

function startup(loops=0,live=false) {
  const sample = elapsedMs => ({elapsedMs,jsHeapBytes:null,geometries:55,textures:41,programs:14,
    glBytes:loops ? 90 : null,peakGlBytes:loops ? 120 : null,glPartial:loops ? false : null})
  return {schema:1,cache:'unspecified',live,hidden:false,timeOrigin:0,started:new Date(0).toISOString(),
    readyMs:60,firstDrawMs:80,firstFrameMs:100,inputOpportunityMs:live ? 100 : null,firstInputMs:null,
    navigation:{type:'navigate',workerStartMs:0,responseEndMs:30,protocol:null},
    resources:{entries:1,zeroTransferEntries:1,transferBytes:0,encodedBytes:40,decodedBytes:80,
      largest:[{file:'index.html',transferBytes:0,encodedBytes:40,decodedBytes:80}]},
    first:sample(80),loops:Array.from({length:loops},(_,i)=>({loop:i+1,...sample(100+(i+1)*120000)})),
    final:sample(100+(loops || .5)*120000)}
}

function report(repeating=false,accelerated=false) {
  const drive = trace(repeating)
  const frames = accelerated ? drive.steps/300-1 : drive.steps
  const intervalsMs = Array(frames).fill(1000/60)
  const screen = {quality:'max',width:1920,height:1080}
  const r = {...drive,schema:1,smoke:false,accelerated,actors:1,trafficSeed:630,
    warnings:[],build:'0123456789abcdef',...screen,settings:[screen],
    notes:{machine:'M5 Max 32 GB',display:'60 Hz',power:'Adapter',software:'Chrome'},
    device:{renderer:'Apple GPU',userAgent:'Macintosh'},timingSource:'requestAnimationFrame',
    intervalsMs,...frameStats(intervalsMs),elapsedMs:frames*1000/60,
    frameSteps:intervalsMs.map((_,i)=>accelerated ? (i+2)*300 : i+1)}
  if (repeating) {
    r.loopCount = 10
    r.startup = startup(10)
    const n = frames+1, cpuMs = {samples:n,total:n,mean:1,peak:1}
    const scene = {renders:n,frames:n,calls:n,triangles:n,cpuMs,gpuMs:null}
    const peak = {totalBytes:120,bufferBytes:50,textureBytes:50,targetTextureBytes:10,renderbufferBytes:10}
    r.renderProfile = {frames:n,cpuMs,passes:{scene},gpu:{supported:false,pending:0,discarded:0},
      memory:{peak,unknownAllocations:0,blockedHooks:[]}}
  }
  return r
}

test('startup measurements opt a drive out of grading even without a warning',()=>{
  const r = report()
  assert.equal(checkDrive(r).status,'PASS')
  r.startup = startup()
  r.startup.cache = 'warm'
  const checked = checkDrive(r)
  assert.equal(checked.kind,'startup')
  assert.equal(checked.status,'DIAGNOSTIC')
  assert.deepEqual(checked.missing,[])
  assert.equal(checked.startup.resources.transferBytes,0)
  assert.equal(checked.startup.final.glBytes,null)
  delete r.startup
  r.warnings = ['Startup diagnostics enabled']
  assert.ok(checkDrive(r).missing.length)
})

test('scripted checks catch reversed facing even after a successful car exit',()=>{
  const r = report(true,true)
  const segment = r.poses.filter(p=>p.step>=7200+2760 && p.step<=7200+2790)
  segment.forEach((p,i)=>{
    p.position = [-2,0,-302-i*.48]
    p.playerRotation = [0,1,0,0]
  })
  assert.ok(checkDrive(r).failures.includes('Loop 2 player faces away from travel on foot'))
  for (const p of segment.slice(2)) p.playerRotation = [0,0,0,1]
  assert.deepEqual(checkDrive(r).failures,[])
})

test('live readiness and byte counters distinguish unavailable values from zero',()=>{
  const r = {...report(),route:'live',firstInputMs:90}
  const data = {...startup(0,true),firstInputMs:90,cache:'cold'}
  for (const s of [data,{...data,inputOpportunityMs:null,hidden:true,resources:null}]) {
    const checked = checkDrive({...r,startup:s})
    assert.deepEqual(checked.missing,[])
    assert.deepEqual(checked.startup,s)
  }
  for (const damage of [s=>s.cache='cached',s=>s.firstFrameMs=65,s=>s.firstInputMs=-1,
    s=>s.hidden=true,s=>s.resources.transferBytes=17,s=>s.resources.largest[0].encodedBytes=null,
    s=>s.first.jsHeapBytes=-1,s=>s.readyMs=900,s=>s.timeOrigin=Infinity,
    s=>s.final.elapsedMs={valueOf:1,toString:false}]) {
    const startup = structuredClone(data)
    damage(startup)
    const checked = checkDrive({...r,startup})
    assert.equal(checked.startup,undefined)
    assert.ok(checked.missing.length)
  }
})

test('ten trips reuse the Wharf checks on global clocks at both draw cadences',()=>{
  for (const accelerated of [false,true]) {
    const r = report(true,accelerated)
    const checked = checkDrive(r)
    assert.equal(checked.status,'DIAGNOSTIC')
    assert.deepEqual(checked.failures,[])
    assert.deepEqual(checked.missing,[])
    assert.equal(checked.kind,'loops')
    assert.equal(checked.loopCount,10)
    assert.equal(checked.profile.frames,accelerated ? 240 : 72001)
    assert.equal(checked.startup.loops.length,10)
    assert.equal(checked.transfers.length,40)
    assert.equal(checked.transfers.at(-1).step,9*7200+5798)
    assert.equal(checked.maxTireGapM,.02)
    assert.equal(checked.footfallsPerLoop,undefined)
  }
})

test('each legacy wharf lap uses its own original brake ticks',()=>{
  const r = report(true,true)
  delete r.handlingRevision
  const trip = v1Inputs('wharf',7200)
  r.inputs = Array.from({length:10},(_,i)=>trip.map(({step,keys})=>({step:step+7200*i,keys}))).flat()
  const result = checkDrive(r)
  assert.deepEqual(result.failures,[])
  assert.equal(result.transfers.length,40)
  r.inputs.find(row=>row.step===9*7200+5672).step--
  assert.deepEqual(checkDrive(r).failures,['Loop 10 skipped or changed drive controls'])
})

test('ten trips compare foot identity, tick and position when the recording includes contacts',()=>{
  const r = report(true,true)
  const contacts = r.poses.filter(p=>p.step%7200===12)
  for (const [i,p] of contacts.entries()) p.footfall = {side:1,x:-1.6,y:53+1e-12*i,z:74}
  assert.equal(checkDrive(r).footfallsPerLoop,1)
  const p = contacts[4]
  for (const change of [{side:-1},{x:-1.602},null]) {
    const original = p.footfall
    if (change) p.footfall = {...original,...change}
    else delete p.footfall
    const result = checkDrive(r)
    assert.equal(result.footfallsPerLoop,undefined)
    assert.ok(result.failures.includes('foot contacts differ between Wharf trips'))
    p.footfall = original
  }
  const later = r.poses.find(q=>q.step===p.step+6)
  later.footfall = p.footfall
  delete p.footfall
  assert.ok(checkDrive(r).failures.includes('foot contacts differ between Wharf trips'))
  later.footfall = {side:1,x:0,z:0}
  assert.ok(checkDrive(r).missing.includes('invalid foot contact data'))
})

test('a good first lap cannot mask later transfer, input, return and contact errors',()=>{
  const r = report(true,true)
  r.inputs.find(p=>p.step===7200).keys=[]
  r.poses.find(p=>p.step===3*7200+4281).vehicle.id=0
  r.poses.find(p=>p.step===6*7200+300).vehicle.gaps[1]=-.06
  r.poses.at(-1).speed=5
  r.frameSteps[0]++
  const checked = checkDrive(r)
  for (const loop of [2,4,7,10]) assert.ok(checked.failures.some(m=>m.startsWith('Loop '+loop+' ')))
  assert.equal(checked.maxTireGapM,.06)
  assert.ok(checked.missing.includes('invalid stepped wharf draw cadence'))
  assert.equal(checked.transfers,undefined)
})

test('invalid loop clocks, missing snapshots and reversed memory peaks are reported',()=>{
  const r = report(true,true)
  for (const damage of [s=>s.loops.pop(),s=>s.loops[6].loop=6,s=>s.loops[4].elapsedMs=80,
    s=>s.loops[0].glBytes=130,s=>s.loops[4].peakGlBytes=110,s=>s.final.textures=1.5]) {
    const startup = structuredClone(r.startup)
    damage(startup)
    const checked = checkDrive({...r,startup})
    assert.equal(checked.startup,undefined)
    assert.ok(checked.missing.length)
  }
  assert.ok(checkDrive({...r,loopCount:9}).missing.length)
  assert.ok(checkDrive({...r,steps:7200}).missing.length)
  r.poses.find(p=>p.step===7201).step=7200
  assert.ok(checkDrive(r).missing.includes('invalid global poses sequence'))
})
