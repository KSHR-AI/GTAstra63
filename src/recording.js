import { Vector3, Quaternion } from 'three'
import { track, axle } from './car-model.js'
import { ground } from './world.js'
import { createCornerDrive } from './corner-drive.js'
import { createWharfDrive } from './wharf-drive.js'
import { createDrive, handlingRevision, drive, recording, recordingConditions, stress, corner, wharf, slideRoute } from './replay.js'
import { createSlideDrive, startTurn, stopTurn, measureSlide } from './slide-drive.js'
import { frameStats, sustainedStats, resourceStats } from './performance.js'
import { createPanel } from './recording-ui.js'
import { environment } from './recording-device.js'
import { referenceSettings } from './graphics.js'
import { tenTrips } from './startup.js'

export { drive, recording }
export const trafficSeed = 630
const wharfSeconds = 120
const tripSteps = wharfSeconds * 60

const controls = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyZ', 'KeyX', 'KeyE', 'Space', 'Aim', 'Fire',
  'KeyF', 'KeyR', 'KeyH', 'KeyG', 'KeyC', 'KeyT'
])
const round = value => Math.round(value * 1e5) / 1e5
const vector = v => v.toArray().map(round)
const point = new Vector3(), rotation = new Quaternion()

// Compare rig contact points to the same ground that walking and driving use.
// This samples idealized tire bottoms, independent of mesh tessellation.
function wheelGaps(vehicle, wheels) {
  return Array.from(wheels, (height, i) => {
    point.set(i % 2 ? track : -track, height, i < 2 ? -axle : axle)
    vehicle.obj.localToWorld(point)
    return round(point.y - ground(point.x, point.z))
  })
}

// Track only controls understood by the game. Held state is run-length encoded
// separately from short taps and pointer motion between simulation updates.
export function createTrace({ player, camera, cars, seconds, scripted, circuit=false, route=circuit?'corner':'drive', resetLoop }) {
  const inputs = [], poses = [], events = []
  const collisions = { count: 0, samples: [] }
  const createScript = {wharf:createWharfDrive,corner:createCornerDrive,slide:createSlideDrive,drive:createDrive}
  let play = scripted && createScript[route]()
  const cadence = !scripted && seconds > 90 ? 30 : 6
  const feet = ['foot-1', 'foot1'].map(name => player.getObjectByName(name)).filter(Boolean)
  const trace = {
    steps: 0, stepHz: 60, handlingRevision, inputs, events, poses, collisions, droppedEvents: 0,
    start: vector(player.position),
    ...(route==='wharf'?{vehicleCount:cars.length}:{}),
    vehicles: cars.map(({p, a, auto, variant}, id) => ({ id, position: vector(p), heading: a,
      auto: auto ?? 0, ...(route === 'wharf' ? {variant} : {}) }))
  }
  let lastKeys, lastMode, lastPad
  function event(data) {
    if (trace.steps >= seconds * 60) return
    if (events.length < 240000) events.push({ step: trace.steps, ...data })
    else trace.droppedEvents++
  }
  return {
    trace,
    get done() { return trace.steps >= seconds * 60 },
    get atReturn() { return !!resetLoop && trace.steps > 0 && trace.steps % tripSteps === 0 },
    input(code, down) {
      if (code === 'blur' || (!scripted && controls.has(code))) event({ code, down })
    },
    zoom(amount) { if (!scripted && amount) event({ zoom:amount }) },
    look(dx, dy) {
      if (!scripted && (dx || dy)) event({ dx, dy })
    },
    beforeStep(keys, interact, pad) {
      if (this.atReturn) {
        resetLoop()
        play = createWharfDrive()
        lastMode = lastKeys = undefined
      }
      if (play) play(resetLoop ? trace.steps % tripSteps : trace.steps, keys, interact)
      if (!scripted && (pad || lastPad)) {
        const state = pad && JSON.stringify(pad)
        if (lastPad !== state) event({ pad: pad ? {...pad} : null })
        lastPad = state
      }
      const held = Array.from(keys).filter(key => controls.has(key)).sort()
      const state = held.join()
      if (state !== lastKeys) inputs.push({ step: trace.steps, keys: held })
      lastKeys = state
    },
    collision(type) {
      collisions.count++
      if (collisions.samples.length < 512) collisions.samples.push({ step: trace.steps, type })
    },
    afterStep({ride, transfer, speed, yaw, pitch, steering, tram, scope, slide}) {
      const step = ++trace.steps
      const mode = tram?.riding ? 'cable' : transfer ? (transfer.enter ? 'enter' : 'exit') : ride ? 'drive' : 'walk'
      const flight=mode==='walk'&&player.userData.flight
      const footfall=mode==='walk'&&player.userData.footfall
      const sampledCollision = collisions.samples.at(-1)?.step === step - 1
      const inTurn=route==='slide' && step>=startTurn && step<=stopTurn
      if (step % cadence && mode === lastMode && !sampledCollision && !inTurn && !flight && !footfall) return
      lastMode = mode
      const vehicle = ride || transfer?.car
      const wheels = vehicle?.obj.userData.wheelHeights
      poses.push({
        ...(flight?{flight:{...flight}}:{}),
        ...(footfall?{footfall}:{}),
        ...(scope?.active ? {lookout:{bearing:scope.bearing,zoom:round(scope.zoom)}} : {}),
        ...(tram && !scripted ? {cable:{position:vector(tram.p),speed:round(tram.velocity),station:tram.stopped?tram.current:null,next:tram.next}} : {}),
        step, mode, position: vector(ride?.p || player.position), speed: round(speed),
        player: vector(player.getWorldPosition(point)),
        playerRotation: vector(player.getWorldQuaternion(rotation)), visible: player.visible,
        soles: mode === 'walk' ? feet.map(foot => {
          foot.localToWorld(point.set(0, -.086, -.054))
          return { position: vector(point), gap: round(point.y - ground(point.x, point.z)) }
        }) : null,
        vehicle: vehicle ? {
          ...(vehicle.damage?.length?{damage:vehicle.damage}:{}),
          id: cars.indexOf(vehicle), position: vector(vehicle.p), rotation: vector(vehicle.obj.quaternion),
          ...(slide && (inTurn || slide.lock || slide.slip) ? {slide:{
            lock:round(slide.lock), slip:round(slide.slip), yawRate:round(slide.yawRate), gripLoss:round(slide.gripLoss)
          }} : {}),
          steering: round(steering), wheelHeights: wheels && Array.from(wheels, round),
          gaps: wheels && wheelGaps(vehicle, wheels)
        } : null,
        camera: {
          position: vector(camera.position), rotation: vector(camera.quaternion),
          yaw: round(yaw), pitch: round(pitch), fov: camera.fov, aspect: camera.aspect,
          near: camera.near, far: camera.far
        }
      })
    }
  }
}

export function createRecorder({ renderer, camera, scene, cars, player, build, capabilities, settings: controlsUsed, profile, startup, resetLoop }) {
  if (!recording) return null
  const params = new URLSearchParams(location.search)
  const { weather, light, sky, warnings } = recordingConditions(params)
  const smoke = params.has('smoke'), accelerated = drive && params.has('step')
  const route = wharf ? 'wharf' : corner ? 'corner' : slideRoute ? 'slide' : drive ? 'drive' : 'live'
  const durations = { wharf:wharfSeconds, corner:90, slide:10, drive:60, live:params.has('long') ? 1800 : 60 }
  const loopCount = tenTrips(params) ? 10 : undefined
  const seconds = smoke ? 8 : durations[route] * (loopCount ?? 1)
  const session = createTrace({ player, camera, cars, seconds, scripted:drive, route,
    resetLoop:loopCount ? resetLoop : undefined })
  session.seconds = seconds
  session.loopCount = loopCount
  const panel = createPanel(route, seconds, loopCount)
  const gl = renderer.getContext()
  const settings = [], intervals = [], frameSteps = []
  const device = environment(gl)
  const memory = { peakJsHeapBytes: null, peakGeometries: 0, peakTextures: 0 }
  const draws = { peakCalls: 0, peakTriangles: 0, samples: [] }
  const started = new Date().toISOString()
  let hidden = document.hidden, lostContext = false
  const visibility = () => { hidden ||= document.hidden }
  const lost = () => { lostContext = true }
  document.addEventListener('visibilitychange', visibility)
  renderer.domElement.addEventListener('webglcontextlost', lost)
  let previous, firstRenderMs, firstInputMs, worstStep, worst = 0, previousSecond
  const input = session.input
  session.input = (code, down) => {
    if (!drive && controls.has(code) && down) firstInputMs ??= performance.now()
    input(code, down)
  }
  session.frame = now => {
    const { steps } = session.trace
    if (session.atReturn) startup.loop(steps / tripSteps)
    if (previous === undefined) firstRenderMs = performance.now()
    else {
      const interval = now - previous
      intervals.push(interval)
      frameSteps.push(steps)
      if (interval > worst) { worst = interval; worstStep = steps }
    }
    previous = now
    const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight
    const quality = scene.userData.graphics.name, last = settings.at(-1)
    if (last?.width !== width || last.height !== height || last.quality !== quality ||
        last.viewport[0] !== innerWidth || last.viewport[1] !== innerHeight) {
      settings.push({ step: steps, quality, width, height, weather, light, viewport: [innerWidth, innerHeight],
        fixedBuffer: drive && params.has('reference'),
        shadowSize: scene.userData.graphics.shadowSize, detailRadius: scene.userData.graphics.detailRadius })
    }
    memory.peakGeometries = Math.max(memory.peakGeometries, renderer.info.memory.geometries)
    memory.peakTextures = Math.max(memory.peakTextures, renderer.info.memory.textures)
    const {calls, triangles} = renderer.info.render ?? {}
    if (calls !== undefined) {
      draws.peakCalls = Math.max(draws.peakCalls, calls)
      draws.peakTriangles = Math.max(draws.peakTriangles, triangles)
    }
    const second = Math.floor(steps / 60)
    if (second !== previousSecond) {
      if (calls !== undefined) draws.samples.push({ step: steps, calls, triangles })
      panel.progress(second)
      previousSecond = second
      const heap = performance.memory?.usedJSHeapSize
      if (heap) memory.peakJsHeapBytes = Math.max(memory.peakJsHeapBytes || 0, heap)
    }
    if (!session.done) return
    document.removeEventListener('visibilitychange', visibility)
    renderer.domElement.removeEventListener('webglcontextlost', lost)
    const { poses } = session.trace
    const reference = referenceSettings(quality)
    if (profile) warnings.push('Render profiling enabled')
    if (startup) warnings.push('Startup diagnostics enabled')
    if (drive && params.get('camera') === 'driver') warnings.push('Driver camera')
    if (drive && params.get('camera') === 'first') warnings.push('First-person camera')
    if (hidden) warnings.push('Tab hidden')
    if (lostContext) warnings.push('WebGL context lost')
    if (settings.length > 1) warnings.push('Profile, resolution or window size changed')
    if (width !== reference.width || height !== reference.height) warnings.push('Non-reference resolution')
    if (session.trace.droppedEvents) warnings.push('Input event limit reached')
    if (drive && !(corner && smoke) && !poses.some(p => p.mode === 'drive' && p.vehicle.id === 0 && p.speed > 5)) {
      warnings.push('Coupe failed to start')
    }
    if (wharf && !smoke) {
      const wagon = stress ? 113 : 59
      const stopped = (pose,id) => pose.mode === 'drive' && pose.vehicle.id === id && Math.abs(pose.speed) < 1
      if (!poses.some(p => stopped(p,0) && p.position[2] < -270)) warnings.push('Wharf stop missed')
      if (!poses.some(p => p.mode === 'walk' && p.position[2] < -340)) warnings.push('Pier not reached')
      if (!poses.some(p => p.mode === 'drive' && p.vehicle.id === wagon && p.speed > 5)) {
        warnings.push('Wagon transfer missed')
      }
      if (!poses.some(p => stopped(p,wagon) && Math.hypot(p.position[0]+6.56,p.position[2]-79.36) < 2)) warnings.push('Return uphill missed')
      const end = poses.at(-1)
      if (!poses.some(p => p.mode === 'exit' && p.vehicle.id === wagon) ||
          end.mode !== 'walk' || Math.hypot(end.position[0]+1.6,end.position[2]-74) > .5) {
        warnings.push('Parking or exit missed')
      }
      if (session.trace.collisions.count) warnings.push('Collision during round trip')
    } else if (corner && !smoke) {
      const turn = poses.find(p => p.mode === 'drive' && p.position[2] < -54)
      const returned = turn && poses.some(p => p.step > turn.step && p.mode === 'drive' && p.position[2] > 65)
      const exit = poses.find(p => p.mode === 'exit' && p.vehicle.id === 0)
      if (!returned) warnings.push('Return uphill missed')
      if (!exit || Math.hypot(exit.position[0]+6.4,exit.position[2]-80.5)>2 || poses.at(-1).mode!=='walk') {
        warnings.push('Parking or exit missed')
      }
      if (session.trace.collisions.count) warnings.push('Collision during circuit')
    } else if (slideRoute) {
      const turn=measureSlide(poses)
      if (!turn || turn.peakSlipDeg<25 || turn.recoveryMs==null) warnings.push('Turn or recovery missed')
      if (session.trace.collisions.count) warnings.push('Collision during turn')
    } else if (drive && !smoke) {
      if (!poses.some(p => p.mode === 'drive' && p.position[2] < -270 && Math.abs(p.speed) < 1)) {
        warnings.push('Wharf stop missed')
      }
      if (poses.at(-1).position[2] > -340) warnings.push('Pier not reached')
    }
    const report = {
      schema: 1, build, started, route, seconds, smoke, accelerated, warnings,
      ...(loopCount ? {loopCount} : {}),
      ...(startup ? {startup:startup.finish(firstInputMs)} : {}),
      ...(profile ? {renderProfile:profile.finish()} : {}),
      actors: stress ? 2 : 1, trafficSeed, quality, width, height, weather, light, sky, settings, reference,
      device, capabilities, controlsUsed, memory, draws, offline: window.astraOffline, resources: resourceStats(),
      firstRenderMs, firstInputMs: firstInputMs ?? null,
      timingSource: 'requestAnimationFrame', worstStep, ...frameStats(intervals),
      elapsedMs: intervals.reduce((sum, ms) => sum + ms, 0),
      sustained: seconds === 1800 ? sustainedStats(intervals) : null,
      intervalsMs: intervals.map(round), frameSteps, ...session.trace
    }
    window.astraReport = report
    panel.finish(report)
  }
  return session
}
