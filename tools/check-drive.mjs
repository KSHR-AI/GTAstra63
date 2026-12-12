import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { createDrive } from '../src/replay.js'
import { frameStats } from '../src/performance.js'

// Use independent budgets and recompute from raw samples. Do not trust the
// reference block or the rounded summary in an imported file.
const profiles = {
  max: { width: 1920, height: 1080, fps: 60, p95ms: 20, p99ms: 33.3 },
  air: { width: 1280, height: 720, fps: 30, p95ms: 37, p99ms: 66.7 }
}

function expectedInputs(steps) {
  const drive = createDrive(), keys = new Set(), changes = []
  for (let step = 0; step < steps; step++) {
    drive(step, keys, () => {})
    const held = [...keys].sort()
    if (changes.at(-1)?.keys.join() !== held.join()) changes.push({step, keys: held})
  }
  return changes
}

const finite = Number.isFinite
const array = (a, length) => Array.isArray(a) && a.length === length && a.every(finite)
const filled = value => typeof value === 'string' && value.trim().length > 0

function checkRoute(report, failures, missing) {
  const { inputs, poses, steps, smoke } = report
  if (!Array.isArray(inputs) || !inputs.length) missing.push('missing controls')
  else if (!isDeepStrictEqual(inputs, expectedInputs(steps))) failures.push('skipped or changed drive controls')
  if (!Number.isInteger(report.droppedEvents)) missing.push('missing event count')
  else if (report.droppedEvents !== 0) failures.push('dropped input events')
  if (!Number.isInteger(report.collisions?.count)) missing.push('missing collision count')
  else if (report.collisions.count !== 0) failures.push('blocked vehicle movement')

  if (!Array.isArray(poses) || poses[0]?.step !== 1 || poses.at(-1)?.step !== steps ||
      poses.some((p, i) => !Number.isInteger(p?.step) || (i && p.step <= poses[i-1].step) ||
        !array(p.position, 3) || !array(p.camera?.position, 3) || !finite(p.camera.yaw) || !finite(p.speed))) {
    missing.push('incomplete pose data')
    return null
  }
  const samples = new Set(poses.map(p => p.step))
  for (let step = 6; step <= steps; step += 6) {
    if (!samples.has(step)) { missing.push('missing regular pose samples'); break }
  }
  const modes = poses.filter((p, i) => p.mode !== poses[i-1]?.mode).map(p => p.mode)
  const required = smoke ? 'walk enter drive' : 'walk enter drive exit walk'
  if (modes.join(' ') !== required) failures.push('missing movement or door transition')
  const driving = poses.filter(p => p.mode === 'drive')
  if (!poses.some(p => p.mode === 'walk' && p.step <= 30 && p.speed > 0) ||
      !driving.some(p => p.position[2] > 80 && p.speed < -1) ||
      !driving.some(p => p.position[2] < 70 && p.speed > 5) ||
      !driving.some(p => p.vehicle?.steering < -.1) || !driving.some(p => p.vehicle?.steering > .1)) {
    failures.push('missing approach, reverse, steering or crest')
  }
  if (!smoke) {
    if (!driving.some(p => p.position[2] < -270 && Math.abs(p.speed) < 1)) failures.push('missed wharf stop')
    if (poses.at(-1).position[2] > -340 || !poses.some(p => p.position[2] < -340 && p.camera.yaw > 3) ||
        Math.abs(poses.at(-1).camera.yaw) > .2) failures.push('missed pier or camera turn')
  }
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

export function checkDrive(report) {
  const missing = [], diagnostic = [], failures = [], timing = []
  const result = { missing, diagnostic, failures, timing }
  if (report?.schema !== 1 || report.route !== 'drive' || !Object.hasOwn(profiles, report.quality)) {
    missing.push('expected a schema 1 Air or Max drive')
    return { ...result, status: 'INCOMPLETE' }
  }
  const { quality, device, notes, settings, intervalsMs, frameSteps, frames, steps, build } = report
  const target = profiles[quality]
  result.quality = quality
  result.build = build
  if (report.stepHz !== 60 || steps !== (report.smoke ? 480 : 3600) || report.seconds !== steps / 60) {
    missing.push('incomplete simulation')
  } else result.maxTireGapM = checkRoute(report, failures, missing)
  if (report.smoke !== false || report.accelerated !== false) diagnostic.push('smoke or stepped run')
  if (report.actors !== 1 || report.trafficSeed !== 630) diagnostic.push('non-reference traffic')
  if (report.width !== target.width || report.height !== target.height) diagnostic.push('non-reference buffer')
  if (!Array.isArray(settings) || settings.length !== 1 || settings[0]?.quality !== quality ||
      settings[0].width !== report.width || settings[0].height !== report.height) missing.push('unstable or missing settings')
  if (!Array.isArray(report.warnings)) missing.push('missing warning list')
  else for (const warning of report.warnings) {
    if (['Coupe failed to start', 'Wharf stop missed', 'Pier not reached', 'Input event limit reached'].includes(warning)) {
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
  if (report.synthetic || device?.synthetic || /synthetic|simulated|mock run/i.test(notes?.notes)) {
    diagnostic.push('synthetic run')
  }
  if (!['machine','display','power','software'].every(field => filled(notes?.[field]))) missing.push('missing Mac test notes')
  else if (!/M5/i.test(notes.machine) || !new RegExp(quality, 'i').test(notes.machine) ||
           !/\d+\s*GB/i.test(notes.machine)) diagnostic.push('check Mac model, profile and RAM')

  if (report.timingSource !== 'requestAnimationFrame' || !Number.isInteger(frames) || frames < 1 ||
      !array(intervalsMs, frames) || intervalsMs.some(ms => ms < 0) || !array(frameSteps, frames) ||
      frameSteps.at(-1) !== steps || frameSteps.some((s,i) => !Number.isInteger(s) || s < 1 || s < frameSteps[i-1])) {
    missing.push('incomplete callback data')
  } else {
    const duration = intervalsMs.reduce((sum, ms) => sum + ms, 0)
    if (!finite(report.elapsedMs) || Math.abs(duration - report.elapsedMs) > frames * .000006) missing.push('elapsed time mismatch')
    if (duration < 59000) diagnostic.push('short wall time')
    const stats = result.callbacks = frameStats(intervalsMs)
    // The exporter rounds raw intervals to five decimal places.
    for (const key of ['medianMs','p95ms','p99ms','worstMs']) {
      if (!finite(report[key]) || Math.abs(report[key] - stats[key]) > .000006) missing.push(key + ' mismatch')
    }
    if (Math.round(stats.medianFps) < target.fps) timing.push('median below target')
    for (const key of ['p95ms','p99ms']) if (stats[key] > target[key]) timing.push(key + ' over budget')
    if (stats.stallsOver100ms > 1) timing.push('repeated stalls over 100 ms')
  }
  result.status = diagnostic.length ? 'DIAGNOSTIC' : missing.length ? 'INCOMPLETE' :
    failures.length || timing.length ? 'FAIL' : 'PASS'
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const paths = process.argv.slice(2)
  if (!paths.length) {
    console.error('Usage: node tools/check-drive.mjs report.json [report.json ...]')
    process.exitCode = 2
  }
  for (const file of paths) {
    let result
    try { result = checkDrive(JSON.parse(readFileSync(file, 'utf8'))) }
    catch (error) { result = { status: 'INCOMPLETE', error: error.message } }
    console.log(JSON.stringify({ file, ...result }))
    const code = result.status === 'PASS' ? 0 : result.status === 'FAIL' ? 1 : 2
    process.exitCode = Math.max(process.exitCode ?? 0, code)
  }
}
