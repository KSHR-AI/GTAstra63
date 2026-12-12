// Opt-in camera paths for comparing the same views across revisions.
// Timings reflect browser animation frames, not input latency or GPU timestamps.
import { chooseLight } from './daylight.js'
import { chooseWeather } from './weather.js'
import { startHour,readRate } from './city-time.js'
import { startFront } from './coastal-weather.js'
import { frameStats } from './performance.js'
import { referenceSettings } from './graphics.js'
import { environment } from './recording-device.js'
import { createPanel } from './recording-ui.js'
import { cameraPath, cameraTitles } from './camera-path.js'

const params=new URLSearchParams(globalThis.location?.search)
const route=params.get('replay')
export const replay=Object.hasOwn(cameraTitles,route)?route:null
export const corner=route==='corner' && !params.has('tour')
export const wharf=route==='wharf' && !params.has('tour')
export const slideRoute=route==='slide' && !params.has('tour')
export const drive=corner || wharf || slideRoute || (route==='drive' && !params.has('tour'))
export const recording=drive || (!replay && !params.has('tour') && params.has('record'))
export const stress=(replay || recording) && params.get('stress')==='2'

// Recordings ignore saved free-roam preferences. Include warnings so older
// schema 1 checkers also treat these runs as diagnostic.
export function recordingConditions(query) {
  const weather = chooseWeather(query.get('weather'))
  const light = chooseLight(query.get('light'))
  const warnings = []
  if (weather !== 'clear') warnings.push('Non-reference weather')
  if (light !== 'afternoon') warnings.push('Non-reference lighting')
  const conditions={ weather, light, warnings }
  if(light==='cycle'||weather==='coast'){
    conditions.sky={rate:readRate(query.get('rate'))??1}
    if(light==='cycle')conditions.sky.hour=startHour(query)
    if(weather==='coast')conditions.sky.front=startFront(query)
  }
  return conditions
}

// Revision 2 retimes pedals for signed grades and braking distance.
// All graphics presets share the same simulation and 60 Hz inputs.
export const handlingRevision=2

// The drive operates on the same key set and interaction handler as free roam.
// Cues are zero-based at 60 Hz, including the one-tick entry and exit presses.
const cues = [
  [0, 'KeyW', 'KeyD'], [20, 'KeyW'], [29], [30, 'KeyE'], [31],
  // Back up, steer into the lane and climb to the crest.
  [162, 'KeyS'], [231, 'KeyS', 'KeyA'], [238, 'KeyS'], [254, 'KeyS', 'KeyD'],
  [261, 'KeyS'], [278, 'Space'], [342, 'KeyW'], [458, 'Space'],
  // Alternate power and coast through the cross streets, then brake at the wharf.
  ...[610,802,1021,1228,1440,1656,1866,2079].flatMap((lift,i)=>[[522+210*i,'KeyW'],[lift]]),
  [2196, 'KeyW'], [2297, 'Space'], [2430, 'KeyE'], [2431],
  // Head onto the pier. Look back uphill, then turn to the water.
  [2550, 'KeyW', 'ShiftLeft'], [2994, 'KeyW'], [3130],
  [3138, 'KeyX'], [3224], [3330, 'KeyZ'], [3416]
]
export function createDrive() {
  let index = 0
  return (step, keys, interact) => {
    while (index + 1 < cues.length && step >= cues[index + 1][0]) index++
    const cue = cues[index]
    keys.clear() // Also restores the correct state if the window lost focus.
    for (let i = 1; i < cue.length; i++) keys.add(cue[i])
    if (keys.has('KeyE') && step === cue[0]) interact()
  }
}

// Camera comparisons keep the view clear during the run. Capture only real
// callback intervals. A hidden tab can skip seconds without creating samples.
function startCamera(start, { gl, build, trafficSeed }) {
  const smoke = params.has('smoke')
  const seconds = smoke ? 8 : 180
  const fixedBuffer = params.has('reference')
  const started = new Date().toISOString()
  const device = gl ? environment(gl) : null
  const settings = [], intervalsMs = [], cameraSamples = []
  const { weather, light, sky, warnings: initialWarnings } = recordingConditions(params)
  const warnings = new Set(initialWarnings)
  function visibility() { if (globalThis.document?.hidden) warnings.add('Tab hidden') }
  function resized() { warnings.add('Profile, resolution or window size changed') }
  function lost() { warnings.add('WebGL context lost') }
  visibility()
  globalThis.document?.addEventListener('visibilitychange', visibility)
  window.addEventListener?.('resize', resized)
  gl?.canvas.addEventListener('webglcontextlost', lost)
  let previous, lastSecond

  return (now, camera, ground, { quality, width, height }) => {
    const elapsedMs = now - start
    const t = Math.min(1, elapsedMs / (seconds*1000))
    const { position, target } = cameraPath(route, t, ground)
    camera.position.set(...position)
    camera.lookAt(...target)
    if (previous !== undefined) intervalsMs.push(now - previous)
    previous = now

    const frame = intervalsMs.length
    const last = settings.at(-1)
    const w = window.innerWidth ?? width, h = window.innerHeight ?? height
    if (!last || last.quality !== quality || last.width !== width || last.height !== height ||
        last.viewport[0] !== w || last.viewport[1] !== h) {
      if (last) resized()
      settings.push({ frame, quality, width, height, weather, light, viewport:[w,h], fixedBuffer })
    }
    const second = Math.floor((elapsedMs + 1e-6) / 1000)
    if (second !== lastSecond || t === 1) {
      cameraSamples.push({ frame, position:camera.position.toArray(), target, fov:camera.fov, aspect:camera.aspect })
      lastSecond = second
    }
    if (t < 1) return

    globalThis.document?.removeEventListener('visibilitychange', visibility)
    window.removeEventListener?.('resize', resized)
    gl?.canvas.removeEventListener('webglcontextlost', lost)
    const reference = referenceSettings(quality)
    if (width !== reference.width || height !== reference.height) warnings.add('Non-reference resolution')
    const summary = frameStats(intervalsMs)
    const report = {
      schema:1, type:'camera', route, started, seconds, smoke, accelerated:false,
      actors:stress ? 2 : 1, trafficSeed, build, quality, width, height, weather, light, sky, reference,
      device, settings, warnings:[...warnings], offline:window.astraOffline,
      timingSource:'requestAnimationFrame', elapsedMs, intervalsMs, cameraSamples, ...summary
    }
    window.astraReport = report
    console.table({ route, seconds, quality, width, height, weather, light, ...summary })
    if (globalThis.document) createPanel(route, seconds).finish(report)
  }
}

let cameraRun
export function replayView(now, camera, ground, stats) {
  if (!replay || window.astraReport) return
  cameraRun ??= startCamera(now, stats)
  cameraRun(now, camera, ground, stats)
}
