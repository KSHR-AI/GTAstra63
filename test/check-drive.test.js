import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { Script } from 'node:vm'
import { fileURLToPath } from 'node:url'
import { createDrive, recordingConditions } from '../src/replay.js'
import { createCornerDrive, cornerSpawn } from '../src/corner-drive.js'
import { frameStats } from '../src/performance.js'
import { checkDrive } from '../tools/check-drive.mjs'
import { v1Inputs } from '../tools/handling-v1.mjs'

// In-memory fixtures exercise classification only. These are not device captures.
function fixture(quality = 'max', ms = 16.7) {
  const [width, height] = quality === 'air' ? [1280, 720] : [1920, 1080]
  const intervalsMs = Array(Math.round(60000 / ms)).fill(ms)
  const inputs = [], poses = [], keys = new Set(), drive = createDrive()
  for (let i = 0; i < 3600; i++) {
    drive(i, keys, () => {})
    if (inputs.at(-1)?.keys.join() !== [...keys].sort().join()) inputs.push({step: i, keys: [...keys].sort()})
    const step = i + 1
    if (step !== 1 && step % 6) continue
    const mode = step <= 30 ? 'walk' : step < 140 ? 'enter' : step <= 2430 ? 'drive' : step < 2530 ? 'exit' : 'walk'
    const z = step < 200 ? 74 : step < 310 ? 88 : step < 2330 ? 60 : step < 3000 ? -278 : -356
    const position = [0, 1, z]
    poses.push({
      step, mode, position, visible: true, speed: z === 88 ? -8 : z === -278 ? 0 : 11,
      camera: { position, yaw: step > 3220 && step < 3330 ? 3.14 : 0 },
      vehicle: mode === 'walk' ? null : { id: 0, gaps: [-.03, 0, 0, .018], steering: step < 240 ? -.2 : .2 }
    })
  }
  return {
    schema: 1, handlingRevision: 2, route: 'drive', smoke: false, accelerated: false, steps: 3600, stepHz: 60, seconds: 60,
    actors: 1, trafficSeed: 630, quality, width, height, settings: [{quality, width, height}],
    build: 'a0b1c2d3e4f56789', warnings: [], collisions: {count: 0}, droppedEvents: 0, poses, inputs,
    device: {userAgent: 'Mozilla/5.0 (Macintosh)', renderer: 'Apple GPU'},
    notes: {machine: 'M5 ' + quality + ' 32 GB', display: '60 Hz', power: 'Battery', software: 'Safari'},
    timingSource: 'requestAnimationFrame', intervalsMs, ...frameStats(intervalsMs),
    elapsedMs: intervalsMs.length * ms, frameSteps: intervalsMs.map((_,i) => Math.ceil(3600 * (i+1) / intervalsMs.length))
  }
}

test('use raw intervals and each preset budget, including the 3 cm boundary', () => {
  for (const quality of ['air','max']) {
    const report = fixture(quality, quality === 'air' ? 33.3 : 16.7)
    const result = checkDrive(report)
    assert.equal(result.status, 'PASS')
    assert.equal(result.maxTireGapM, .03)
    const slow = fixture(quality, 75)
    slow.reference = {fps: 1, p95ms: 100, p99ms: 100}
    assert.equal(checkDrive(slow).status, 'FAIL')
    slow.p95ms = 1
    assert.equal(checkDrive(slow).status, 'INCOMPLETE')
  }
})

test('catch skipped controls, bad contact, missed stops and dropped events', () => {
  const report = fixture()
  report.inputs.splice(3, 1)
  report.droppedEvents = 1
  report.poses.find(p => p.mode === 'drive').vehicle.gaps[2] = -.031
  for (const p of report.poses) if (p.speed === 0) p.speed = 9
  const result = checkDrive(report)
  assert.equal(result.status, 'FAIL')
  assert.equal(result.failures.length, 4)
  assert.equal(result.maxTireGapM, .031)
})

test('reject incomplete pose, contact, timing and device data', () => {
  for (const damage of [r => r.poses.splice(60, 1), r => r.poses[60].vehicle.gaps.pop(),
    r => r.frameSteps.pop(), r => r.intervalsMs[0] = null, r => delete r.notes.power, r => r.schema = 2]) {
    const report = fixture()
    damage(report)
    assert.equal(checkDrive(report).status, 'INCOMPLETE')
  }
})

test('smoke, software, headless, stress and synthetic checks cannot pass as hardware', () => {
  for (const change of [{synthetic: true}, {accelerated: true}, {actors: 2}, {smoke: true},
    {device: {renderer: 'ANGLE (Google, Vulkan SwiftShader)', userAgent: 'Macintosh'}},
    {device: {renderer: 'Apple GPU', userAgent: 'Macintosh HeadlessChrome'}}]) {
    const result = checkDrive({...fixture(), ...change})
    assert.equal(result.status, 'DIAGNOSTIC')
  }
})

test('only clear afternoons count toward reference grading, including earlier schema 1 reports', () => {
  const report = fixture()
  const conditions = query => recordingConditions(new URLSearchParams(query))
  const defaults = {weather:'clear', light:'afternoon', warnings:[]}
  for (const query of ['', 'weather=clear', 'weather=__proto__&light=moon']) {
    assert.deepEqual(conditions(query), defaults)
  }
  for (const data of [report, {...report,...defaults}, {...report,capabilities:{light:'afternoon'}}]) {
    const result = checkDrive(data)
    assert.equal(result.status,'PASS')
    assert.equal(result.weather,'clear')
    assert.equal(result.light,'afternoon')
  }
  assert.equal(checkDrive({...report,capabilities:{light:'noon'}}).status,'DIAGNOSTIC')
  for (const query of ['weather=fog','weather=rain','light=noon','weather=rain&light=noon','light=night','light=night&weather=rain','light=sunset','weather=fog&light=sunset']) {
    const {weather,light,warnings} = conditions(query)
    assert.ok(warnings.length)
    for (const data of [{weather,light,warnings}, {weather,light}, {settings:[{...report.settings[0],weather,light}]}]) {
      const result = checkDrive({...report,...data})
      assert.equal(result.status,'DIAGNOSTIC')
      assert.deepEqual(result.diagnostic,warnings)
      assert.equal(result.weather,weather)
      assert.equal(result.light,light)
    }
  }
  for (const data of [{weather:null}, {weather:['clear']}, {light:{toString:false}}, {weather:'storm'},
    {light:'afternoon',capabilities:{light:'noon'}}, {weather:'rain',settings:[{...report.settings[0],weather:'clear'}]}]) {
    assert.equal(checkDrive({...report,...data}).status,'INCOMPLETE')
  }
})

test('clock and forecast runs carry reproducible settings and never count as reference drives',()=>{
  const report=fixture()
  for (const [query,sky] of [
    ['weather=coast',{front:0,rate:1}],
    ['light=cycle&hour=18.5&rate=0',{hour:18.5,rate:0}],
    ['light=cycle&weather=coast&hour=5.5&front=66&rate=4',{hour:5.5,front:66,rate:4}],
    ['light=cycle&weather=coast&hour=31&front=720&rate=2',{hour:17,front:0,rate:1}]
  ]) {
    const data=recordingConditions(new URLSearchParams(query))
    assert.deepEqual(data.sky,sky)
    const checked=checkDrive({...report,...data})
    assert.equal(checked.status,'DIAGNOSTIC')
    assert.deepEqual(checked.diagnostic,data.warnings)
    assert.deepEqual(checked.sky,sky)
    for (const bad of [null,undefined,{...sky,hour:25},{...sky,rate:'1'},{...sky,front:-1}]) {
      assert.equal(checkDrive({...report,...data,sky:bad}).status,'INCOMPLETE')
    }
    assert.equal(checkDrive({...report,sky}).status,'INCOMPLETE')
  }
})

test('the CLI surfaces malformed files without treating them as failed benchmarks', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/check-drive.mjs', import.meta.url)),
    fileURLToPath(import.meta.url)], {encoding: 'utf8'})
  assert.equal(run.status, 2)
  assert.equal(JSON.parse(run.stdout).status, 'INCOMPLETE')
})

test('compare each key and reject unknown control fields in exported JSON',()=>{
  for(const change of [e=>e.keys=[e.keys.join(',')],e=>e.extra=true,e=>e.step=1]){
    const report=fixture()
    change(report.inputs[0])
    assert.equal(checkDrive(report).status,'FAIL')
  }
})

test('instrumented passes are diagnostic, including absent timers and incomplete measurements', () => {
  const report = fixture()
  const frames = report.frames + 1
  const cpuMs = { samples:frames, total:4*frames, mean:4, peak:5 }
  const scene = { renders:frames, frames, calls:frames*2, triangles:frames*8, cpuMs, gpuMs:null }
  const peak = { bufferBytes:24, textureBytes:16, targetTextureBytes:4, renderbufferBytes:0, totalBytes:44 }
  report.renderProfile = {
    frames, cpuMs, passes:{scene}, gpu:{supported:false, pending:0, discarded:0},
    memory:{peak, unknownAllocations:0, blockedHooks:[]}
  }
  const result = checkDrive(report)
  assert.equal(result.status, 'DIAGNOSTIC')
  assert.equal(result.profile.passes[0].gpuMs, null)
  assert.equal(result.profile.peakBytes, 44)
  assert.deepEqual(result.missing, [])

  report.renderProfile.gpu = {supported:true, pending:2, discarded:1, issued:6}
  scene.gpuMs = {samples:3, total:4.5, mean:1.5, peak:2}
  assert.equal(checkDrive(report).profile.samples, 3)
  scene.gpuMs.mean = 7
  assert.equal(checkDrive(report).profile, null)
  report.renderProfile = null
  assert.equal(checkDrive(report).status, 'DIAGNOSTIC')
  delete report.renderProfile
  report.warnings = ['Render profiling enabled']
  assert.equal(checkDrive(report).status, 'DIAGNOSTIC')
})

test('long sessions compare elapsed five-minute windows independently of the saved summaries', () => {
  const report = fixture()
  const steps = 1800 * 60
  const intervalsMs = [...Array(75000).fill(20), ...Array(12000).fill(25)]
  const poses = [report.poses[0]]
  for (let step = 30; step <= steps; step += 30) poses.push({...poses[0],step})
  Object.assign(report, {
    route:'live', seconds:1800, steps, poses, inputs:[{ step:0, keys:[] }],
    elapsedMs:1800000, sustained:{medianIntervalChangePct:-100}, intervalsMs,
    ...frameStats(intervalsMs), frameSteps:intervalsMs.map((_,i) => Math.ceil(steps * (i+1) / intervalsMs.length))
  })
  const result = checkDrive(report)
  assert.equal(result.status, 'DIAGNOSTIC')
  assert.deepEqual(result.missing, [])
  assert.equal(result.sustained.warmed.medianMs, 20)
  assert.equal(result.sustained.final.medianMs, 25)
  assert.equal(result.sustained.medianIntervalChangePct, 25)
  assert.ok(result.timing.some(t => t.includes('10%')))
  report.frameSteps.pop()
  assert.ok(checkDrive(report).missing.includes('incomplete callback data'))
})

test('unrecognized and malformed report data cannot throw or masquerade as reference captures', () => {
  const malformed = {toString:false, valueOf:1}
  const report = fixture()
  for (const field of ['route','quality','warnings','build','settings','poses','intervalsMs','device','inputs','notes']) {
    assert.notEqual(checkDrive({...report, [field]:malformed}).status, 'PASS', field)
  }
  for (const quality of [null, ['max'], '__proto__', 0, malformed]) {
    assert.equal(checkDrive({...report,quality}).status, 'INCOMPLETE')
  }
  assert.equal(checkDrive({...report, warnings:[malformed]}).status, 'INCOMPLETE')
  assert.equal(checkDrive({...report, renderProfile:{frames:2}, frames:malformed}).status, 'DIAGNOSTIC')
  assert.equal(checkDrive({...report, warnings:['<img src=x onerror=alert(1)>']}).status, 'DIAGNOSTIC')
})

test('the portable companion keeps both reference launches and all opt-in local diagnostics', async () => {
  const {macCheckPage} = await import('../tools/portable.mjs')
  const page = await macCheckPage('0123456789abcdef')
  const script = page.match(/<script>([\s\S]*?)<\/script>/)[1]
  assert.doesNotThrow(() => new Script(script))
  const links = [...page.matchAll(/href="\.\/Grand Theft Astra 6\.3\.html\?([^"]+)"/g)].map(m => m[1].replaceAll('&amp;', '&'))
  assert.equal(links.length, 36)
  assert.equal(new Set(links).size, links.length)
  for (const quality of ['max','air']) {
    const drive = 'replay=drive&reference&quality='+quality
    assert.ok(links.includes(drive))
    assert.ok(links.includes(drive+'&profile'))
    assert.ok(links.includes(drive+'&light=night'))
    assert.ok(links.includes(drive+'&light=sunset'))
    const slide = 'replay=slide&reference&quality='+quality
    assert.ok(links.includes(slide))
    assert.ok(links.includes(slide+'&weather=rain&light=night'))
    assert.ok(links.includes('replay=corner&reference&quality='+quality))
    assert.ok(links.includes('replay=wharf&reference&quality='+quality))
    assert.ok(links.includes('replay=wharf&reference&quality='+quality+'&weather=rain'))
    assert.ok(links.includes('replay=wharf&reference&quality='+quality+'&profile&loops=10'))
    for (const label of ['', '=cold', '=warm']) {
      assert.ok(links.includes('record&quality='+quality+'&startup'+label))
    }
    assert.ok(links.includes('record&long&quality='+quality))
    assert.ok(links.includes("measure=after-hours&quality="+quality))
    for (const route of ['hill','waterfront','downtown']) {
      assert.ok(links.includes('replay='+route+'&reference&quality='+quality))
    }
  }
  assert.doesNotMatch(page, /<script[^>]+src=|\.innerHTML\s*=|\.insertAdjacentHTML\s*\(/)
})

test('the offline companion separates mixed weather and light when opening several files', async () => {
  const {macCheckPage} = await import('../tools/portable.mjs')
  const report = fixture()
  const page = await macCheckPage(report.build)
  const output = []
  const node = tag => ({tag, dataset:{}, querySelector:node, append(){}, after(){}})
  const elements = {
    files:{}, air:node(), max:node(),
    reports:{replaceChildren(){}, scrollIntoView(){}, append:el=>output.push(el)},
    run:{content:{firstElementChild:{cloneNode:()=>node('article')}}}
  }
  const document = {
    getElementById:name=>elements[name], createElement:node, querySelector:()=>({content:report.build})
  }
  new Script(page.match(/<script>([\s\S]*?)<\/script>/)[1]).runInNewContext({document,URLSearchParams})
  elements.files.files = [{weather:'rain'}, {}, {light:'noon'}, {weather:'rain'},
    {light:'cycle',weather:'coast',sky:{hour:6,front:20,rate:4}},
    {light:'cycle',weather:'coast',sky:{hour:6,front:20,rate:0}}].map(fields=>({
    name:'run.json', text:async()=>JSON.stringify({...report,...fields})
  }))
  await elements.files.onchange({target:elements.files})
  assert.deepEqual(output.filter(el=>el.tag==='h3').map(el=>el.textContent),
    ['rain · afternoon','clear · afternoon','clear · noon',
     'coast · cycle · hour 6 · forecast 20s · 4×','coast · cycle · hour 6 · forecast 20s · held'])
  assert.deepEqual(output.filter(el=>el.tag==='article').map(el=>el.dataset.status),
    ['DIAGNOSTIC','DIAGNOSTIC','PASS','DIAGNOSTIC','DIAGNOSTIC','DIAGNOSTIC'])
})

test('corner diagnostics verify the exact controls, transitions and return uphill', () => {
  const report = fixture()
  const inputs = [], poses = [], keys = new Set(), corner = createCornerDrive()
  for (let step = 0; step < 5400; step++) {
    corner(step, keys, () => {})
    const held = [...keys].sort()
    if (inputs.at(-1)?.keys.join() !== held.join()) inputs.push({step, keys:held})
    if (step && (step+1)%6) continue
    const mode = step < 1890 ? 'walk' : step < 1990 ? 'enter' : step < 5094 ? 'drive' : step < 5208 ? 'exit' : 'walk'
    const position = step < 1890 ? [cornerSpawn.x, 50, cornerSpawn.z] : step < 3100 ?
      [0, 30, -55] : step < 5208 ? [-6, 50, 80] : [-11, 50, 86]
    poses.push({step:step+1, mode, position, speed:position[0] === -6 ? 0 : 9, visible:true,
      camera:{position,yaw:0}, vehicle:mode === 'walk' ? null : {id:0, gaps:[0,0,0,0]}})
  }
  const intervalsMs = Array(5400).fill(1000/60)
  Object.assign(report, { route:'corner', seconds:90, steps:5400, poses, inputs, intervalsMs,
    ...frameStats(intervalsMs), elapsedMs:90000, frameSteps:intervalsMs.map((_,i)=>i+1) })
  const result = checkDrive(report)
  assert.equal(result.status, 'DIAGNOSTIC')
  assert.deepEqual(result.activities, ['walk','enter','drive','exit','walk'])
  assert.deepEqual(result.missing, [])
  assert.deepEqual(result.failures, [])
  report.inputs.pop()
  report.poses = poses.filter(p => p.mode !== 'exit')
  for (const pose of report.poses) if (pose.mode === 'drive') pose.speed = 9
  const damaged = checkDrive(report)
  assert.ok(damaged.failures.includes('missing movement or door transition'))
  assert.ok(damaged.failures.includes('missing downhill turn or uphill stop'))
  assert.ok(damaged.failures.includes('skipped or changed drive controls'))
  assert.ok(damaged.missing.includes('missing regular pose samples'))
})

test('the checker distinguishes handling revisions without relaxing control checks', () => {
  const report = fixture()
  assert.equal(checkDrive(report).handlingRevision, 2)
  delete report.handlingRevision
  const legacy = checkDrive(report)
  assert.equal(legacy.handlingRevision, 1)
  assert.equal(legacy.status, 'DIAGNOSTIC')
  assert.match(legacy.diagnostic.join(), /handling revision/)
  report.handlingRevision = 3
  report.inputs.splice(3, 1)
  assert.ok(checkDrive(report).failures.includes('skipped or changed drive controls'))
})

test('legacy controls match the recorded key changes from e88287f, including smoke runs', () => {
  // SHA-256 of JSON.stringify(inputs) from the original scripts. The hill
  // digest also comes from a downloaded, untagged 3,600-step Air report.
  for (const [route, steps, digest] of [
    ['drive', 3600, '9f906513e397c5505ea3d0598e5e2f17a3748209b8d2d04b2b2e3479b1833533'],
    ['wharf', 7200, '36670ee49eef8b4631fcb7d4e96536be3d858124437b21b88e844586d16a6979'],
    ['corner', 5400, '8866a613c30697ef1a5516465184ef8d371a8ad6a2c05b6694e5c04476774182'],
    ['slide', 600, 'af8a1d21c66bf21a1b01e15ccf41512e603336334b910f172c96f27d43333ce3']
  ]) {
    const inputs = v1Inputs(route, steps)
    assert.equal(createHash('sha256').update(JSON.stringify(inputs)).digest('hex'), digest, route)
    assert.deepEqual(v1Inputs(route, 480), inputs.filter(row => row.step < 480))
  }
})

test('v1 controls are diagnostic only and neither revision accepts the other schedule', () => {
  const current = fixture()
  const legacy = {...current, inputs:v1Inputs('drive', current.steps)}
  delete legacy.handlingRevision
  for (const run of [legacy, {...legacy, handlingRevision:1}]) {
    const checked = checkDrive(run)
    assert.equal(checked.status, 'DIAGNOSTIC')
    assert.match(checked.diagnostic.join(), /Different handling revision/)
    assert.deepEqual(checked.failures, [])
    assert.deepEqual(checked.missing, [])
  }
  assert.equal(checkDrive(current).status, 'PASS')
  const issue = 'skipped or changed drive controls'
  const relabeled = checkDrive({...current, inputs:legacy.inputs})
  assert.equal(relabeled.status, 'FAIL')
  assert.deepEqual(relabeled.failures, [issue])
  assert.deepEqual(checkDrive({...legacy, inputs:current.inputs}).failures, [issue])

  for (const run of [current, legacy]) {
    for (const damage of [
      rows => rows.splice(10, 1), rows => rows[10].step++, rows => rows[10].keys = ['KeyW'],
      rows => rows[0].keys = ['KeyD,KeyW'], rows => rows[0].extra = true
    ]) {
      const inputs = structuredClone(run.inputs)
      damage(inputs)
      assert.deepEqual(checkDrive({...run, inputs}).failures, [issue])
    }
  }
})
