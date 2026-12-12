import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera } from 'three'
import { frameStats } from '../src/performance.js'
import { seedDistrict } from '../src/district.js'

test('only the wharf replay selects the scripted round trip', async t => {
  t.after(() => { delete globalThis.location })
  for (const [search,enabled,stress] of [
    ['?view=wharf',false,false], ['?replay=wharf&tour',false,false],
    ['?replay=wharf&reference&quality=air',true,false],
    ['?replay=wharf&step&capture&stress=2',true,true]
  ]) {
    globalThis.location = {search}
    const replay = await import('../src/replay.js'+search)
    assert.equal(replay.replay,null)
    assert.equal(replay.wharf,enabled)
    assert.equal(replay.drive,enabled)
    assert.equal(replay.recording,enabled)
    assert.equal(replay.stress,stress)
  }
})

// Use the shipped recorder to generate all input changes, vehicle identities
// and sample indices. Synthetic poses below exercise classification only.
async function capture(actors,seconds=120) {
  const {createTrace} = await import('../src/recording.js')
  const player = new Group(), camera = new PerspectiveCamera(), cars = []
  player.position.set(-1.6,51,74)
  seedDistrict({ stress:actors===2, pedestrian(){}, addCar(x,z,a,variant,color,auto) {
    cars.push({ p:new Group().position.set(x,0,z), a, variant, auto })
  } })
  const session = createTrace({player,camera,cars,seconds,scripted:true,route:'wharf'})
  const keys = new Set(), presses = []
  while (!session.done) {
    session.beforeStep(keys, () => presses.push(session.trace.steps))
    session.afterStep({speed:0, yaw:0, pitch:0, steering:0})
  }
  return {presses, ...session.trace}
}

test('120-second wharf trace preserves the hill opening and records all four door presses at 10 Hz', async () => {
  const {createDrive} = await import('../src/replay.js')
  const keys = new Set(), drive = createDrive()
  const full = await capture(1), smoke = await capture(1,8)
  assert.equal(full.steps,7200)
  assert.equal(full.poses.length,1201)
  assert.deepEqual(full.presses,[30,2430,4280,5797])
  assert.deepEqual(smoke.presses,[30])
  assert.deepEqual(smoke.inputs,full.inputs.filter(i=>i.step < 480))
  const expected = []
  for (let step=0;step<3224;step++) {
    drive(step,keys,()=>{})
    const held = [...keys].sort()
    if (expected.at(-1)?.keys.join() !== held.join()) expected.push({step,keys:held})
  }
  assert.deepEqual(full.inputs.filter(i=>i.step < 3224), expected)
})

async function fixture(actors) {
  const trace = await capture(actors)
  const wagon = actors === 2 ? 113 : 59
  const samples = new Set(trace.poses.map(p=>p.step))
  for (const step of [31,116,2431,2529,4281,4369,5798,5895]) samples.add(step)
  const poses = [...samples].sort((a,b)=>a-b).map(step => {
    const mode = step < 31 ? 'walk' : step < 116 ? 'enter' : step < 2431 ? 'drive' :
      step < 2529 ? 'exit' : step < 4281 ? 'walk' : step < 4369 ? 'enter' :
      step < 5798 ? 'drive' : step < 5895 ? 'exit' : 'walk'
    const position = step < 31 ? [-1.6,51,74] : step < 162 ? [1.1,51,71.7] :
      step < 340 ? [1,51,88] : step < 2250 ? [0,45,50] : step < 2700 ? [.19,1,-278.57] :
      step < 4000 ? [0,1,-355] : step < 4700 ? [-6.6,1,-279] : step < 5300 ? [-3.4,29,-10] :
      step < 6000 ? [-6.56,51,79.36] : [-1.6,51,74]
    const speed = step >= 7031 || position[2] === -278.57 || position[2] === 79.36 ? 0 : position[2] === 88 ? -5 : 12
    const vehicle = mode === 'walk' ? null : {id:step < 4281 ? 0 : wagon, position,
      gaps:[.01,0,-.02,0], steering:step < 240 ? -.2 : .2}
    return {step,mode,position,speed,visible:true,vehicle,camera:{position,yaw:0}}
  })
  const intervalsMs = Array(7200).fill(1000/60)
  const settings = actors === 1 ? {quality:'max',width:1920,height:1080} : {quality:'air',width:1280,height:720}
  return {...trace,poses,actors,schema:1,route:'wharf',build:'0123456789abcdef',seconds:120,
    smoke:false,accelerated:false,trafficSeed:630,warnings:[],...settings,settings:[settings],
    device:{userAgent:'Macintosh',renderer:'Apple GPU'},
    notes:{machine:'M5 '+settings.quality+' 32 GB',display:'60 Hz',power:'Adapter',software:'Chrome'},
    ...frameStats(intervalsMs),timingSource:'requestAnimationFrame',intervalsMs,
    elapsedMs:120000,frameSteps:intervalsMs.map((_,i)=>i+1)}
}

test('wharf checker validates the correct wagon at each density without grading the run', async () => {
  const {checkDrive} = await import('../tools/check-drive.mjs')
  for (const actors of [1,2]) {
    const report = await fixture(actors)
    const wagon = actors === 1 ? 59 : 113
    const checked = checkDrive(report)
    assert.equal(checked.status,'DIAGNOSTIC')
    assert.deepEqual(checked.failures,[])
    assert.deepEqual(checked.missing,[])
    assert.deepEqual(checked.transfers.map(p=>p.vehicle),[0,0,wagon,wagon])
    assert.deepEqual(checked.transfers.map(p=>p.step),[31,2431,4281,5798])
    assert.equal(checked.maxTireGapM,.02)
    assert.ok(checked.diagnostic.includes('wharf round trip'))
    // Earlier captures used the same traffic IDs before parking expanded.
    for (const count of [wagon+1,wagon+19,wagon+20]) {
      const older = checkDrive({...report,vehicleCount:undefined,vehicles:report.vehicles.slice(0,count)})
      assert.deepEqual(older.missing,[])
      assert.deepEqual(older.failures,[])
    }
  }
})

test('stepped smoke checks only the opening of the wharf trip', async () => {
  const {checkDrive} = await import('../tools/check-drive.mjs')
  const full = await fixture(1)
  const intervalsMs = full.intervalsMs.slice(0,480)
  const smoke = {...full, seconds:8, steps:480, smoke:true, accelerated:true,
    inputs:full.inputs.filter(p=>p.step < 480), poses:full.poses.filter(p=>p.step <= 480),
    elapsedMs:8000, frameSteps:full.frameSteps.slice(0,480), intervalsMs, ...frameStats(intervalsMs)}
  const result = checkDrive(smoke)
  assert.equal(result.status,'DIAGNOSTIC')
  assert.deepEqual(result.failures,[])
  assert.deepEqual(result.missing,[])
  assert.equal(result.transfers,undefined)
})

test('an empty warning list cannot hide an invalid vehicle change, route or recording', async () => {
  const {checkDrive} = await import('../tools/check-drive.mjs')
  const report = await fixture(1)
  for (const damage of [
    r=>r.inputs.splice(8,1),
    r=>r.vehicles.pop(),
    r=>r.vehicles[78].variant=0,
    r=>r.vehicles[79].variant=0,
    r=>r.vehicles[59].variant=0,
    r=>r.poses.find(p=>p.step===4281).step++,
    r=>r.poses.find(p=>p.step===4369).vehicle.id=0,
    r=>r.poses.find(p=>p.step===5798).visible=false,
    r=>r.poses.find(p=>p.step===4369).vehicle.gaps[2]=.05,
    r=>r.poses.filter(p=>p.position[2] < -340).forEach(p=>p.position[2]=-279),
    r=>r.poses.filter(p=>p.mode==='drive' && p.vehicle.id===59).forEach(p=>p.speed=12),
    r=>r.poses.at(-1).mode='drive',
    r=>r.poses.at(-1).position[2]=160,
    r=>r.collisions.count++,
    r=>r.steps=3600
  ]) {
    const copy = structuredClone(report)
    damage(copy)
    const result = checkDrive(copy)
    assert.ok(result.failures.length || result.missing.length,String(damage))
    assert.notEqual(result.status,'PASS')
  }
})
