import { createDrive } from '../src/replay.js'
import { cornerSpawn, createCornerDrive } from '../src/corner-drive.js'
import { readProfile } from './profile-analysis.mjs'
import { frameStats, sustainedStats } from '../src/performance.js'

// Use independent budgets and recompute from raw samples. Do not trust the
// reference block or the rounded summary in an imported file.
export const profiles = {
  max: { width: 1920, height: 1080, fps: 60, p95ms: 20, p99ms: 33.3 },
  air: { width: 1280, height: 720, fps: 30, p95ms: 37, p99ms: 66.7 }
}

function expectedInputs(steps, drive) {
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
const routeWarnings = ['Coupe failed to start', 'Wharf stop missed', 'Pier not reached',
  'Input event limit reached', 'Return uphill missed', 'Parking or exit missed', 'Collision during circuit']

function checkRoute(report, result) {
  const { failures, missing } = result
  const { inputs, poses, steps, smoke, route } = report
  const live = route === 'live', corner = route === 'corner'
  if (!Array.isArray(inputs) || !inputs.length) missing.push('missing controls')
  else if (live) {
    if (inputs[0]?.step !== 0 || inputs.some((p,i) => !count(p?.step) || p.step >= steps ||
        (i && p.step <= inputs[i-1].step) || !Array.isArray(p.keys) || !p.keys.every(filled))) {
      missing.push('malformed live controls')
    }
  } else if (!matchInputs(inputs, expectedInputs(steps, corner ? createCornerDrive() : createDrive()))) {
    failures.push('skipped or changed drive controls')
  }
  if (!count(report.droppedEvents)) missing.push('missing event count')
  else if (report.droppedEvents) failures.push('dropped input events')
  if (!count(report.collisions?.count)) missing.push('missing collision count')
  else if (!live && report.collisions.count) failures.push('blocked vehicle movement')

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
  const modes = poses.filter((p, i) => p.mode !== poses[i-1]?.mode).map(p => p.mode)
  const required = smoke ? (corner ? 'walk' : 'walk enter drive') : 'walk enter drive exit walk'
  if (modes.join(' ') !== required) failures.push('missing movement or door transition')
  const driving = poses.filter(p => p.mode === 'drive')
  if (corner) {
    result.activities = modes.slice(0, 8)
    if (!poses.some(p => p.mode === 'walk' && p.speed > 0)) failures.push('missing sidewalk approach')
    if (smoke) return null
    checkCorner(driving, poses, failures)
  } else checkHill(driving, poses, failures, smoke)

  const occupied = poses.filter(p => p.mode !== 'walk')
  if (occupied.some(p => p.vehicle?.id !== 0 || p.visible !== true)) failures.push('wrong car or hidden driver')
  if (!occupied.length || occupied.some(p => !array(p.vehicle?.gaps, 4))) {
    missing.push('missing tire contact data')
    return null
  }
  let maxGap = 0
  for (const p of occupied) for (const gap of p.vehicle.gaps) maxGap = Math.max(maxGap, Math.abs(gap))
  if (maxGap > .03) failures.push('absolute tire gap over 3 cm')
  return maxGap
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

export function checkDrive(report) {
  const missing = [], diagnostic = [], failures = [], timing = []
  const result = { missing, diagnostic, failures, timing }
  if (report?.schema !== 1 || !['drive','corner','live'].includes(report.route) ||
      typeof report.quality !== 'string' || !Object.hasOwn(profiles, report.quality)) {
    missing.push('expected a schema 1 Air or Max drive, corner or live report')
    return { ...result, status: 'INCOMPLETE' }
  }
  const { quality, device, notes, settings, intervalsMs, frameSteps, frames, steps, build } = report
  const target = profiles[quality]
  const { route } = report
  const long = route === 'live' && report.seconds === 1800
  const durationSec = report.smoke === true ? 8 : long ? 1800 : route === 'corner' ? 90 : 60
  result.quality = quality
  result.build = filled(build) ? build : null
  result.route = route
  result.kind = long ? 'sustained' : route
  if (route === 'corner') diagnostic.push('corner loop')
  if (route === 'live') diagnostic.push('live controls')
  const profiled = Object.hasOwn(report, 'renderProfile') ||
    (Array.isArray(report.warnings) && report.warnings.includes('Render profiling enabled'))
  if (profiled) {
    result.kind = 'profile'
    diagnostic.push('render profiling enabled')
    result.profile = readProfile(report.renderProfile, frames)
    if (!result.profile) missing.push('incomplete render profile')
  }
  if (report.stepHz !== 60 || steps !== durationSec * 60 || report.seconds !== durationSec) {
    missing.push('incomplete simulation')
  } else result.maxTireGapM = checkRoute(report, result)
  if (report.smoke !== false || report.accelerated !== false) diagnostic.push('smoke or stepped run')
  if (report.actors !== 1 || report.trafficSeed !== 630) diagnostic.push('non-reference traffic')
  if (report.width !== target.width || report.height !== target.height) diagnostic.push('non-reference buffer')
  if (!Array.isArray(settings) || settings.length !== 1 || settings[0]?.quality !== quality ||
      settings[0].width !== report.width || settings[0].height !== report.height) missing.push('unstable or missing settings')
  if (!Array.isArray(report.warnings) || report.warnings.length > 32 || !report.warnings.every(filled)) {
    missing.push('missing or invalid warning list')
  }
  else for (const warning of report.warnings) {
    if (warning === 'Render profiling enabled') continue
    if (routeWarnings.includes(warning)) {
      failures.push(warning)
    } else diagnostic.push(warning)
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
  if (!['machine','display','power','software'].every(field => filled(notes?.[field]))) missing.push('missing Mac test notes')
  else if (!/M5/i.test(notes.machine) || !new RegExp(quality, 'i').test(notes.machine) ||
           !/\d+\s*GB/i.test(notes.machine)) diagnostic.push('check Mac model, profile and RAM')

  if (report.timingSource !== 'requestAnimationFrame' || !Number.isSafeInteger(frames) || frames < 1 || frames > 1000000 ||
      !array(intervalsMs, frames) || intervalsMs.some(ms => ms < 0) || !array(frameSteps, frames) ||
      frameSteps.at(-1) !== steps || frameSteps.some((s,i) => !Number.isInteger(s) || s < 1 || s < frameSteps[i-1])) {
    missing.push('incomplete callback data')
  } else {
    const duration = intervalsMs.reduce((sum, ms) => sum + ms, 0)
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
    if (!finite(stats.medianFps) || !finite(duration)) missing.push('invalid interval data')
    if (Math.round(stats.medianFps) < target.fps) timing.push('median below target')
    for (const key of ['p95ms','p99ms']) if (stats[key] > target[key]) timing.push(key + ' over budget')
    if (stats.stallsOver100ms > 1) timing.push('repeated stalls over 100 ms')
  }
  result.status = diagnostic.length ? 'DIAGNOSTIC' : missing.length ? 'INCOMPLETE' :
    failures.length || timing.length ? 'FAIL' : 'PASS'
  return result
}
