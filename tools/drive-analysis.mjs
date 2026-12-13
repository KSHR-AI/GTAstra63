import { createDrive, handlingRevision } from '../src/replay.js'
import { cornerSpawn, createCornerDrive } from '../src/corner-drive.js'
import { createWharfDrive } from '../src/wharf-drive.js'
import { createSlideDrive, measureSlide, releaseTurn, stopTurn } from '../src/slide-drive.js'
import { v1Inputs } from './handling-v1.mjs'
import { cameraPath, cameraTitles } from '../src/camera-path.js'
import { readProfile } from './profile-analysis.mjs'
import { frameStats, sustainedStats } from '../src/performance.js'
import { rates } from '../src/city-time.js'
import { coastDuration } from '../src/coastal-weather.js'

// Use independent budgets and recompute from raw samples. Do not trust the
// reference block or the rounded summary in an imported file.
export const profiles = {
  max: { width: 1920, height: 1080, fps: 60, p95ms: 20, p99ms: 33.3 },
  air: { width: 1280, height: 720, fps: 30, p95ms: 37, p99ms: 66.7 }
}

// The original exports had no revision field. Never infer the revision
// from the keys themselves or retry a failed comparison with another script.
const revisionOf = report => Object.hasOwn(report, 'handlingRevision') ? report.handlingRevision : 1

function expectedInputs(report) {
  const { route, steps } = report
  if (revisionOf(report) === 1) return v1Inputs(route, steps)
  const drive = { drive:createDrive, corner:createCornerDrive, wharf:createWharfDrive, slide:createSlideDrive }[route]()
  const keys = new Set(), changes = []
  for (let step = 0; step < steps; step++) {
    drive(step, keys, () => {})
    const held = [...keys].sort()
    if (changes.at(-1)?.keys.join() !== held.join()) changes.push({step, keys: held})
  }
  return changes
}

// Compare the JSON schema exactly in both the CLI and the offline checker.
// A comma inside one key string must never count as two simultaneous keys.
function matchInputs(actual,expected){
  return actual.length===expected.length && expected.every(({step,keys},i)=>{
    const entry=actual[i]
    return entry?.step===step && Object.keys(entry).length===2 &&
      Array.isArray(entry.keys) && keys.length===entry.keys.length &&
      keys.every((key,j)=>key===entry.keys[j])
  })
}

const finite = Number.isFinite
const array = (a, length) => Array.isArray(a) && a.length === length && a.every(finite)
const filled = value => typeof value === 'string' && value.length <= 1024 && value.trim().length > 0
const count = value => Number.isSafeInteger(value) && value >= 0
const optionalCount = n => n === null || count(n)
const time = n => finite(n) && n >= 0
const optionalTime = n => n === null || time(n)
const lapSteps = 120 * 60

function validResources(resources) {
  if (resources === null) return true
  const { entries, zeroTransferEntries, largest } = resources ?? {}
  if (!count(entries) || !entries || !count(zeroTransferEntries) || zeroTransferEntries > entries ||
      !Array.isArray(largest) || largest.length !== Math.min(5, entries) ||
      largest.some(row => !filled(row?.file) || /[\\/?#]/.test(row.file))) return false
  const unseen = entries - largest.length
  const zeros = largest.filter(row => row.transferBytes === 0).length
  if (zeros > zeroTransferEntries || zeros + unseen < zeroTransferEntries) return false
  // Only the largest five requests are exported. A local file may have
  // no byte counts at all. Null is distinct from an observed zero.
  for (const key of ['transferBytes','encodedBytes','decodedBytes']) {
    const total = resources[key]
    if (!optionalCount(total) || !largest.every(row => optionalCount(row[key]))) return false
    if (largest.some(row => row[key] === null)) {
      if (total !== null) return false
    } else {
      const known = largest.reduce((sum,row) => sum + row[key], 0)
      if (!unseen ? total !== known : total !== null && total < known) return false
    }
  }
  return true
}

function validStartup(report, loops) {
  const data = report.startup
  if (data?.schema !== 1 || data.live !== (report.route === 'live') || typeof data.hidden !== 'boolean' ||
      !['unspecified','cold','warm'].includes(data.cache) || !Array.isArray(data.loops) ||
      data.loops.length !== loops) return false
  const { timeOrigin, started, navigation, resources, readyMs, firstDrawMs, firstFrameMs,
    inputOpportunityMs, firstInputMs, first, final } = data
  if (!optionalTime(timeOrigin) || timeOrigin > 8.64e15 ||
      started !== (timeOrigin === null ? null : new Date(timeOrigin).toISOString()) ||
      !navigation || !optionalTime(navigation.workerStartMs) || !optionalTime(navigation.responseEndMs) ||
      ![navigation.type,navigation.protocol].every(s => s === null || filled(s)) ||
      !validResources(resources)) return false
  // An input can precede the first display opportunity. Scripted controls
  // and a hidden tab are never evidence of a visible, interactive frame.
  if (!time(final?.elapsedMs) || !optionalTime(readyMs) || !time(firstDrawMs) || first?.elapsedMs !== firstDrawMs ||
      readyMs > firstDrawMs || !optionalTime(firstFrameMs) ||
      (firstFrameMs === null ? resources !== null : firstFrameMs < firstDrawMs || firstFrameMs > final.elapsedMs) ||
      inputOpportunityMs !== (data.live && !data.hidden && readyMs !== null ? firstFrameMs : null) ||
      !optionalTime(firstInputMs) || (firstInputMs !== null &&
        (!data.live || firstInputMs < readyMs || firstInputMs > final.elapsedMs)) ||
      (Object.hasOwn(report, 'firstInputMs') && report.firstInputMs !== firstInputMs)) return false

  let elapsed = 0, peak = 0
  const counters = ['jsHeapBytes','geometries','textures','programs','glBytes','peakGlBytes']
  for (const [index,sample] of [first,...data.loops,final].entries()) {
    if (!time(sample?.elapsedMs) || sample.elapsedMs < elapsed ||
        !counters.every(key => optionalCount(sample[key]))) return false
    if (index > 0 && index <= loops && (sample.loop !== index || sample.elapsedMs === elapsed ||
        sample.elapsedMs < firstFrameMs)) return false
    const { glBytes, peakGlBytes, glPartial } = sample
    if (glPartial === null ? glBytes !== null || peakGlBytes !== null : typeof glPartial !== 'boolean') return false
    if (peakGlBytes !== null) {
      if (peakGlBytes < peak || peakGlBytes < glBytes) return false
      peak = peakGlBytes
    }
    elapsed = sample.elapsedMs
  }
  return true
}

const routeWarnings = ['Coupe failed to start', 'Wharf stop missed', 'Pier not reached',
  'Input event limit reached', 'Return uphill missed', 'Parking or exit missed', 'Collision during circuit',
  'Wagon transfer missed', 'Collision during round trip']

// The scripted walks face their direction of travel. Check the world-space
// forward axis, not the camera, and allow isolated turns between samples.
function walksBackwards(poses) {
  let streak = 0
  for (let i = 1; i < poses.length; i++) {
    const a = poses[i-1], b = poses[i]
    if (a.mode !== 'walk' || b.mode !== 'walk' || b.step-a.step !== 6 || !array(b.playerRotation,4)) {
      streak = 0
      continue
    }
    const [x,y,z,w] = b.playerRotation
    const dx = b.position[0]-a.position[0], dz = b.position[2]-a.position[2]
    const forward = -2*(x*z+w*y)*dx + (2*(x*x+y*y)-1)*dz
    const distance = Math.hypot(dx,dz)
    streak = distance > .1 && forward < -.8*distance ? streak+1 : 0
    if (streak >= 3) return true
  }
  return false
}

function checkRoute(report, result) {
  const { failures, missing } = result
  const { inputs, poses, steps, smoke, route } = report
  const live = route === 'live', corner = route === 'corner', wharf = route === 'wharf'
  const slide = route==='slide'
  const expected = !live && expectedInputs(report)
  if (!Array.isArray(inputs) || !inputs.length) missing.push('missing controls')
  else if (live) {
    if (inputs[0]?.step !== 0 || inputs.some((p,i) => !count(p?.step) || p.step >= steps ||
        (i && p.step <= inputs[i-1].step) || !Array.isArray(p.keys) || !p.keys.every(filled))) {
      missing.push('malformed live controls')
    }
  } else if (!matchInputs(inputs, expected)) {
    failures.push('skipped or changed drive controls')
  }
  if (!Array.isArray(poses) || poses[0]?.step !== 1 || poses.at(-1)?.step !== steps ||
      poses.some((p, i) => !Number.isInteger(p?.step) || (i && p.step <= poses[i-1].step) ||
        !array(p.position, 3) || !array(p.camera?.position, 3) || !finite(p.camera.yaw) || !finite(p.speed) ||
        !['walk','enter','drive','exit','cable'].includes(p.mode))) {
    missing.push('incomplete pose data')
    return null
  }
  const samples = new Set(poses.map(p => p.step))
  const cadence = live && steps > 3600 ? 30 : 6
  for (let step = cadence; step <= steps; step += cadence) {
    if (!samples.has(step)) { missing.push('missing regular pose samples'); break }
  }
  if (live) {
    result.activities = [...new Set(poses.map(p => p.mode))]
    return null
  }
  if (walksBackwards(poses)) failures.push('player faces away from travel on foot')
  const changes = poses.filter((p, i) => p.mode !== poses[i-1]?.mode)
  const modes = changes.map(p => p.mode)
  const required = smoke || slide ? (corner ? 'walk' : 'walk enter drive') :
    wharf ? 'walk enter drive exit walk enter drive exit walk' : 'walk enter drive exit walk'
  if (modes.join(' ') !== required) failures.push('missing movement or door transition')
  const driving = poses.filter(p => p.mode === 'drive')
  if (slide) {
    const metrics=measureSlide(poses)
    const entry=driving.find(p=>p.step===releaseTurn)
    const exit=driving.find(p=>p.step===stopTurn)
    if (!metrics) missing.push('missing or invalid tire slip samples')
    else {
      Object.assign(result,metrics)
      if (metrics.peakSlipDeg<25 || entry.vehicle.slide.slip<.4 || entry.vehicle.slide.lock!==1)
        failures.push('missing right handbrake turn')
      if (metrics.recoveryMs===null) failures.push('grip did not return')
    }
    if (!exit || exit.position[0]<20 || Math.abs(exit.position[2])>6 || exit.speed<15)
      failures.push('missed Chestnut Street')
    if (!smoke && Math.abs(poses.at(-1).speed)>1) failures.push('coupe failed to stop')
  } else if (wharf && !smoke) {
    checkHill(driving.filter(p => p.vehicle?.id === 0), poses, failures, true)
    checkWharf(report, result, expected, changes)
  } else if (corner) {
    result.activities = modes.slice(0, 8)
    if (!poses.some(p => p.mode === 'walk' && p.speed > 0)) failures.push('missing sidewalk approach')
    if (smoke) return null
    checkCorner(driving, poses, failures)
  } else checkHill(driving, poses, failures, smoke)

  const occupied = poses.filter(p => p.mode !== 'walk')
  if (occupied.some(p => ((!wharf || smoke) && p.vehicle?.id !== 0) || p.visible !== true)) {
    failures.push('wrong car or hidden driver')
  }
  if (!occupied.length || occupied.some(p => !array(p.vehicle?.gaps, 4))) {
    missing.push('missing tire contact data')
    return null
  }
  let maxGap = 0
  for (const p of occupied) for (const gap of p.vehicle.gaps) maxGap = Math.max(maxGap, Math.abs(gap))
  if (maxGap > .03) failures.push('absolute tire gap over 3 cm')
  return maxGap
}

function checkFootfalls(trips, result) {
  // Reports from earlier builds have regular pose samples only.
  if (trips.every(trip => !trip.length)) return
  const valid = ({mode,footfall:f}) => mode === 'walk' && (f?.side === -1 || f?.side === 1) &&
    finite(f.x) && finite(f.y) && finite(f.z)
  if (!trips.every(trip => trip.every(valid))) {
    result.missing.push('invalid foot contact data')
    return
  }
  const first = trips[0]
  for (const trip of trips.slice(1)) {
    if (trip.length !== first.length || trip.some(({step,footfall:f},index) => {
      const {step:tick,footfall:base} = first[index]
      return step !== tick || f.side !== base.side || Math.hypot(f.x-base.x,f.y-base.y,f.z-base.z) > .001
    })) {
      result.failures.push('foot contacts differ between Wharf trips')
      return
    }
  }
  result.footfallsPerLoop = first.length
}

function checkLoops(report, result) {
  // Validate the global clocks before partitioning. A reordered or stray
  // entry must not disappear when each trip is put back on its local clock.
  for (const [key, first] of [['inputs',0],['poses',1]]) {
    const rows = report[key]
    if (!Array.isArray(rows) || rows.some((row,i) => !count(row?.step) || row.step < first ||
        row.step >= report.steps + first || i && row.step <= rows[i-1].step)) {
      result.missing.push('invalid global ' + key + ' sequence')
      return null
    }
  }
  let maxGap = 0
  const transfers = [], contacts = []
  for (let i=0; i<report.loopCount; i++) {
    const offset = i * lapSteps
    const local = (rows,first) => rows.filter(row => row.step >= offset+first && row.step < offset+first+lapSteps)
      .map(row => ({...row,step:row.step-offset}))
    const lap = { failures:[], missing:[] }
    const poses = local(report.poses,1)
    contacts.push(poses.filter(p => Object.hasOwn(p,'footfall')))
    const gap = checkRoute({...report, steps:lapSteps, inputs:local(report.inputs,0), poses}, lap)
    for (const key of ['failures','missing']) {
      for (const issue of lap[key]) result[key].push('Loop ' + (i+1) + ' ' + issue)
    }
    if (lap.transfers) for (const t of lap.transfers) transfers.push({...t, step:t.step+offset})
    maxGap = gap === null || maxGap === null ? null : Math.max(gap,maxGap)
  }
  checkFootfalls(contacts, result)
  if (transfers.length === 4 * report.loopCount) result.transfers = transfers
  return maxGap
}

function checkWharf({ poses, vehicles, vehicleCount, actors, start }, result, expected, changes) {
  const { failures, missing } = result
  const wagon = actors === 2 ? 113 : 59
  const near = (v,x,z,r) => array(v,3) && Math.hypot(v[0]-x,v[2]-z) <= r
  const parked = (id,variant,x,z) => {
    const car = vehicles[id]
    return car?.id === id && car.variant === variant && car.auto === 0 && near(car.position,x,z,.1)
  }
  // Keep recordings from before the extra curb spaces and roadster readable.
  if (![1,2].includes(actors) || !Array.isArray(vehicles) || ![wagon+1,wagon+19,wagon+20,wagon+24].includes(vehicles.length) ||
      (vehicleCount!==undefined && vehicleCount!==vehicles.length) ||
      (vehicles.length>=wagon+20 && !parked(wagon+19,3,6.55,84)) ||
      (vehicles.length===wagon+24 && !parked(wagon+20,3,126.55,39.5)) ||
      !parked(0,0,1.1,71.7) || !parked(wagon,2,-6.6,-279)) missing.push('incorrect wharf vehicle roster')
  if (!near(start,-1.6,74,.1) || !near(poses[0].position,-1.6,74,.2)) failures.push('incorrect Russian Hill start')

  // Inputs are zero-based. The first transfer pose follows the interaction tick.
  const presses = expected.filter(cue => cue.keys.includes('KeyE')).map(cue => cue.step)
  const transfers = changes.filter(p => p.mode === 'enter' || p.mode === 'exit')
  if (transfers.length !== 4 || transfers.some((p,i) => p.step !== presses[i]+1 ||
      p.vehicle?.id !== (i < 2 ? 0 : wagon) || p.mode !== (i%2 ? 'exit' : 'enter'))) {
    failures.push('missed or mistimed vehicle transfer')
  } else {
    result.transfers = transfers.map(p => ({ step:p.step, mode:p.mode, vehicle:p.vehicle.id }))
  }
  if (poses.some(p => p.mode === 'walk' ? p.vehicle !== null :
      p.vehicle?.id !== (p.step <= presses[2] ? 0 : wagon))) failures.push('wrong vehicle during round trip')
  if (poses.some(p => p.mode === 'drive' && !near(p.vehicle?.position,p.position[0],p.position[2],.01))) {
    missing.push('inconsistent vehicle positions')
  }
  const driving = poses.filter(p => p.mode === 'drive')
  const stop = (p,id) => p.vehicle?.id === id && Math.abs(p.speed) < 1
  const coupeStop = driving.filter(p => p.vehicle?.id === 0).at(-1)
  if (!coupeStop || !stop(coupeStop,0) || !near(coupeStop.position,.19,-278.57,2)) failures.push('missed coupe parking spot')
  const pier = poses.find(p => p.mode === 'walk' && p.step > presses[1] && p.position[2] < -340)
  if (!pier || !poses.some(p => p.step > pier.step && p.step <= presses[2] && p.mode === 'walk' &&
      p.speed > 0 && near(p.position,-6.6,-279,6))) failures.push('missing walk from pier to wagon')
  const climb = driving.filter(p => p.vehicle?.id === wagon)
  if (!climb.length || !near(climb[0].position,-6.6,-279,1) ||
      !climb.some(p => p.speed > 5 && Math.abs(p.position[2]) < 30) ||
      !stop(climb.at(-1),wagon) || !near(climb.at(-1).position,-6.56,79.36,2)) {
    failures.push('missing wagon climb or uphill stop')
  }
  const end = poses.at(-1)
  if (!poses.some(p => p.step > presses[3] && p.mode === 'walk' && p.speed > 0) ||
      end.mode !== 'walk' || Math.abs(end.speed) > .1 || !near(end.position,-1.6,74,.5)) {
    failures.push('missing final walk back to the start')
  }
}

function checkCorner(driving, poses, failures) {
  const start = poses[0].position
  if (Math.hypot(start[0]-cornerSpawn.x, start[2]-cornerSpawn.z) > 1) failures.push('incorrect sidewalk start')
  const descent = driving.find(p => p.position[2] < -54)
  const parked = p => Math.hypot(p.position[0]+6.4, p.position[2]-80.5) <= 2
  if (!descent || !driving.some(p => p.speed > 5) ||
      !driving.some(p => p.step > descent.step && parked(p) && Math.abs(p.speed) < 1)) {
    failures.push('missing downhill turn or uphill stop')
  }
  if (!poses.some(p => p.mode === 'exit' && parked(p))) failures.push('missed parking spot')
  if (!poses.some(p => p.mode === 'walk' && p.step > 5100 && p.speed > 0 && p.position[0] < -8)) {
    failures.push('missing final walk')
  }
}

function checkHill(driving, poses, failures, smoke) {
  if (!poses.some(p => p.mode === 'walk' && p.step <= 30 && p.speed > 0) ||
      !driving.some(p => p.position[2] > 80 && p.speed < -1) ||
      !driving.some(p => p.position[2] < 70 && p.speed > 5) ||
      !driving.some(p => finite(p.vehicle?.steering) && p.vehicle.steering < -.1) ||
      !driving.some(p => finite(p.vehicle?.steering) && p.vehicle.steering > .1)) {
    failures.push('missing approach, reverse, steering or crest')
  }
  if (!smoke) {
    if (!driving.some(p => p.position[2] < -270 && Math.abs(p.speed) < 1)) failures.push('missed wharf stop')
    if (poses.at(-1).position[2] > -340 || !poses.some(p => p.position[2] < -340 && p.camera.yaw > 3) ||
        Math.abs(poses.at(-1).camera.yaw) > .2) failures.push('missed pier or camera turn')
  }
}

// A camera path follows elapsed time. Derive the expected sample frames from
// the raw intervals and check the horizontal route without importing the city.
function checkCamera(report, result, seconds) {
  const { route, frames, cameraSamples, intervalsMs, settings, quality, width, height } = report
  const { missing, diagnostic } = result
  if (report.type !== 'camera' || report.seconds !== seconds || typeof report.smoke !== 'boolean' ||
      report.accelerated !== false || 'steps' in report || 'frameSteps' in report || 'inputs' in report ||
      'renderProfile' in report || !Array.isArray(cameraSamples) || !cameraSamples.length) {
    missing.push('invalid camera report')
    return
  }
  if (!Array.isArray(settings) || settings[0]?.frame !== 0 || settings.at(-1)?.quality !== quality ||
      settings.at(-1).width !== width || settings.at(-1).height !== height ||
      settings.some((s,i) => !count(s?.frame) || s.frame > frames || (i && s.frame <= settings[i-1].frame) ||
        !['air','max'].includes(s.quality) || !count(s.width) || !s.width || !count(s.height) || !s.height ||
        !array(s.viewport,2) || s.viewport.some(n => n <= 0) || typeof s.fixedBuffer !== 'boolean')) {
    missing.push('invalid camera settings')
    return
  }
  if (!settings[0].fixedBuffer) diagnostic.push('window-sized camera view')
  if (settings.length > 1) diagnostic.push('camera settings changed')
  const end = seconds * 1000
  let elapsed = 0, lastSecond, index = 0
  for (let frame = 0; frame <= frames; frame++) {
    if (frame) elapsed += intervalsMs[frame-1]
    const second = Math.floor((elapsed + 1e-6) / 1000)
    if (frame < frames && second === lastSecond) continue
    lastSecond = second
    const sample = cameraSamples[index++]
    const expected = cameraPath(route, Math.min(1,elapsed/end), () => 0)
    const axes = route === 'waterfront' ? [0,1,2] : [0,2]
    if (sample?.frame !== frame || !array(sample.position,3) || !array(sample.target,3) ||
        !finite(sample.fov) || sample.fov <= 0 || sample.fov >= 180 || !finite(sample.aspect) || sample.aspect <= 0 ||
        axes.some(k => Math.abs(sample.position[k]-expected.position[k]) > 1e-5 ||
          Math.abs(sample.target[k]-expected.target[k]) > 1e-5)) {
      missing.push('camera sample or route mismatch')
      return
    }
  }
  if (index !== cameraSamples.length || elapsed < end-1e-6 || elapsed-intervalsMs.at(-1) >= end+1e-6) {
    missing.push('camera duration or sample count mismatch')
    return
  }
  result.camera = { samples:index, elapsedMs:elapsed, fixedBuffer:settings[0].fixedBuffer }
}

// Early schema 1 reports predate weather and may store only capabilities.light.
// Reject inconsistent metadata instead of choosing the most favorable value.
function condition(report, field, allowed) {
  const settings = Array.isArray(report.settings) ? report.settings : []
  let value
  function read(source) {
    if (source == null || !Object.hasOwn(source,field)) return true
    const next = source[field]
    if (!allowed.includes(next) || (value !== undefined && next !== value)) return false
    value = next
    return true
  }
  if (!read(report) || !read(report.capabilities) || !settings.every(read)) return null
  return value ?? allowed[0]
}

// Compare dynamic runs only when they start at the same point on each
// timeline. A fixed reference run must not carry a moving sky under the hood.
function timeline(sky,light,weather) {
  const city=light==='cycle', coast=weather==='coast'
  if (!city && !coast) return sky===undefined ? undefined : null
  if (!sky || !rates.includes(sky.rate)) return null
  const valid = (value,limit) => Number.isFinite(value) && value>=0 && value<limit
  if (city ? !valid(sky.hour,24) : sky.hour!==undefined) return null
  if (coast ? !valid(sky.front,coastDuration) : sky.front!==undefined) return null
  return {rate:sky.rate,...(city ? {hour:sky.hour} : {}),...(coast ? {front:sky.front} : {})}
}

export function checkDrive(report) {
  const missing = [], diagnostic = [], failures = [], timing = []
  const result = { missing, diagnostic, failures, timing }
  const camera = typeof report?.route === 'string' && Object.hasOwn(cameraTitles, report.route)
  if (report?.schema !== 1 || (!camera && (!['drive','corner','wharf','slide','live'].includes(report.route) ||
      report.type === 'camera' || Object.hasOwn(report,'cameraSamples'))) ||
      typeof report.quality !== 'string' || !Object.hasOwn(profiles, report.quality)) {
    missing.push('expected a schema 1 Air or Max drive, corner, wharf, slide, camera or live report')
    return { ...result, status: 'INCOMPLETE' }
  }
  const { quality, device, notes, settings, intervalsMs, frameSteps, frames, steps, build } = report
  const target = profiles[quality]
  const { route } = report
  const long = route === 'live' && report.seconds === 1800
  const requestedLoops = Object.hasOwn(report,'loopCount')
  const repeating = requestedLoops && route === 'wharf' && report.loopCount === 10 &&
    report.smoke === false && typeof report.accelerated === 'boolean'
  const startup = requestedLoops || Object.hasOwn(report,'startup') ||
    (Array.isArray(report.warnings) && report.warnings.includes('Startup diagnostics enabled'))
  const durations = { drive:60, corner:90, slide:10, wharf:repeating ? 1200 : 120, live:long ? 1800 : 60 }
  const durationSec = report.smoke === true ? 8 : camera ? 180 : durations[route]
  result.quality = quality
  result.build = filled(build) ? build : null
  result.route = route
  if (!camera) {
    result.handlingRevision = revisionOf(report)
    if (result.handlingRevision !== handlingRevision) {
      diagnostic.push('Different handling revision. Check with the matching game build.')
    }
  }
  result.kind = long ? 'sustained' : route
  result.weather = condition(report, 'weather', ['clear','fog','rain','coast'])
  result.light = condition(report, 'light', ['afternoon','noon','sunset','night','cycle'])
  if (!result.weather) missing.push('invalid or inconsistent weather')
  else if (result.weather !== 'clear') diagnostic.push('Non-reference weather')
  if (!result.light) missing.push('invalid or inconsistent lighting')
  else if (result.light !== 'afternoon') diagnostic.push('Non-reference lighting')
  const sky = timeline(report.sky,result.light,result.weather)
  if (sky===null) missing.push('invalid or inconsistent sky settings')
  else if (sky) result.sky=sky
  if (camera) diagnostic.push('scripted camera comparison')
  if (route === 'corner') diagnostic.push('corner loop')
  if (route === 'wharf') diagnostic.push('wharf round trip')
  if (route === 'slide') diagnostic.push('handbrake turn')
  if (route === 'live') diagnostic.push('live controls')
  if (startup) {
    diagnostic.push('Startup diagnostics enabled')
    if (!long && !camera) result.kind = 'startup'
    if (camera || !validStartup(report,repeating ? 10 : 0)) missing.push('invalid or missing startup measurements')
    else result.startup = report.startup
  }
  const profiled = Object.hasOwn(report, 'renderProfile') ||
    (Array.isArray(report.warnings) && report.warnings.includes('Render profiling enabled'))
  if (profiled && !camera) {
    result.kind = 'profile'
    diagnostic.push('render profiling enabled')
    result.profile = readProfile(report.renderProfile, frames)
    if (!result.profile) missing.push('incomplete render profile')
  }
  if (requestedLoops && !repeating) missing.push('invalid wharf loop configuration')
  if (repeating) {
    result.kind = 'loops'
    result.loopCount = report.loopCount
    diagnostic.push('ten wharf round trips')
  }
  if (!camera) {
    if (report.stepHz !== 60 || steps !== durationSec * 60 || report.seconds !== durationSec) {
      missing.push('incomplete simulation')
    } else {
      if (!count(report.droppedEvents)) missing.push('missing event count')
      else if (report.droppedEvents) failures.push('dropped input events')
      if (!count(report.collisions?.count)) missing.push('missing collision count')
      else if (route !== 'live' && report.collisions.count) failures.push('blocked vehicle movement')
      result.maxTireGapM = repeating ? checkLoops(report, result) : checkRoute(report, result)
    }
  }
  if (report.smoke !== false || report.accelerated !== false) diagnostic.push('smoke or stepped run')
  if (report.actors !== 1 || report.trafficSeed !== 630) diagnostic.push('non-reference traffic')
  if (report.width !== target.width || report.height !== target.height) diagnostic.push('non-reference buffer')
  if (!camera && (!Array.isArray(settings) || settings.length !== 1 || settings[0]?.quality !== quality ||
      settings[0].width !== report.width || settings[0].height !== report.height)) missing.push('unstable or missing settings')
  if (!Array.isArray(report.warnings) || report.warnings.length > 32 || !report.warnings.every(filled)) {
    missing.push('missing or invalid warning list')
  }
  else for (const warning of report.warnings) {
    if (warning === 'Render profiling enabled') continue
    if (routeWarnings.includes(warning)) {
      failures.push(warning)
    } else if (!diagnostic.includes(warning)) diagnostic.push(warning)
  }
  if (!filled(build) || !/^[a-f0-9]{16}$/i.test(build)) diagnostic.push('unverified production build')
  if (!filled(device?.renderer) || !filled(device?.userAgent)) missing.push('missing device details')
  else {
    if (!/Macintosh/i.test(device.userAgent)) diagnostic.push('non-Mac browser')
    if (/swiftshader|llvmpipe|softpipe|software|headless|lavapipe|virtualbox|vmware/i.test(device.renderer + ' ' + device.userAgent)) {
      diagnostic.push('software, virtual or headless renderer')
    }
  }
  if (report.synthetic || device?.synthetic || (typeof notes?.notes === 'string' && /synthetic|simulated|mock run/i.test(notes.notes))) {
    diagnostic.push('synthetic run')
  }
  const deviceNotes = ['machine','display','power','software'].every(field => filled(notes?.[field]))
  if (deviceNotes && (!/M5/i.test(notes.machine) || !new RegExp(quality, 'i').test(notes.machine) ||
      !/\d+\s*GB/i.test(notes.machine))) diagnostic.push('check Mac model, profile and RAM')

  if (report.timingSource !== 'requestAnimationFrame' || !Number.isSafeInteger(frames) || frames < 1 || frames > 1000000 ||
      !array(intervalsMs, frames) || intervalsMs.some(ms => ms < 0) ||
      (!camera && (!array(frameSteps, frames) || frameSteps.at(-1) !== steps ||
        frameSteps.some((s,i) => !Number.isInteger(s) || s < 1 || s < frameSteps[i-1])))) {
    missing.push('incomplete callback data')
  } else {
    const duration = intervalsMs.reduce((sum, ms) => sum + ms, 0)
    if (camera) checkCamera(report, result, durationSec)
    if (repeating && steps === lapSteps * report.loopCount) {
      // The first accelerated draw at step 300 has no preceding interval.
      // Both clocks must include the actual render of every completed trip.
      if (report.accelerated && (frames !== steps / 300 - 1 || frameSteps.some((s,i) => s !== (i+2)*300))) {
        missing.push('invalid stepped wharf draw cadence')
      }
      for (let end=lapSteps; end<=steps; end+=lapSteps) {
        if (!frameSteps.includes(end)) { missing.push('missing wharf return frame'); break }
      }
    }
    if (!finite(report.elapsedMs) || Math.abs(duration - report.elapsedMs) > frames * .000006) missing.push('elapsed time mismatch')
    if (duration < durationSec * 1000 - 1000) diagnostic.push('short wall time')
    if (long) {
      // Derive both disjoint windows from the same raw intervals as the summary.
      result.sustained = sustainedStats(intervalsMs)
      if (!result.sustained) missing.push('missing sustained sampling windows')
      else if (Math.abs(result.sustained.medianIntervalChangePct) > 10) timing.push('median interval changed by over 10%')
    }
    const stats = result.callbacks = frameStats(intervalsMs)
    // The exporter rounds raw intervals to five decimal places.
    for (const key of ['medianMs','p95ms','p99ms','worstMs']) {
      if (!finite(report[key]) || Math.abs(report[key] - stats[key]) > .000006) missing.push(key + ' mismatch')
    }
    if (camera && (report.medianFps !== stats.medianFps || report.stallsOver100ms !== stats.stallsOver100ms)) {
      missing.push('camera callback summary mismatch')
    }
    if (!finite(stats.medianFps) || !finite(duration)) missing.push('invalid interval data')
    if (Math.round(stats.medianFps) < target.fps) timing.push('median below target')
    for (const key of ['p95ms','p99ms']) if (stats[key] > target[key]) timing.push(key + ' over budget')
    if (stats.stallsOver100ms > 1) timing.push('repeated stalls over 100 ms')
  }
  // Notes are optional for camera comparisons, required for grading a drive.
  const invalidCamera = camera && missing.length > 0
  if (!deviceNotes) missing.push('missing Mac test notes')
  result.status = invalidCamera || !result.weather || !result.light || sky===null ? 'INCOMPLETE' :
    diagnostic.length ? 'DIAGNOSTIC' : missing.length ? 'INCOMPLETE' :
    failures.length || timing.length ? 'FAIL' : 'PASS'
  return result
}
