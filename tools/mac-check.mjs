import {checkDrive,profiles} from './drive-analysis.mjs'
import {cameraTitles} from '../src/camera-path.js'

const $ = id => document.getElementById(id)
const box = $('reports')
const version = document.querySelector('meta[name=astra-build]').content
const format = (n, digits = 1) => Number.isFinite(n) ? n.toFixed(digits) : '—'
const labels = { PASS:'Within targets', FAIL:'Missed targets', INCOMPLETE:'Incomplete', DIAGNOSTIC:'Diagnostic only' }
const titles = { ...cameraTitles, drive:'Hill drive', corner:'Corner loop', wharf:'Wharf round trip', slide:'Handbrake turn',
  live:'Live recording', sustained:'Sustained play', profile:'Render passes',
  loops:'Wharf memory check · 10 loops', startup:'Startup and first input' }

for (const [name,p] of Object.entries(profiles)) {
  $(name).querySelector('span').textContent = p.width+' × '+p.height+' · '+p.fps+' fps target'
  $(name).querySelector('p').textContent = 'Frame intervals · p95 ≤ '+p.p95ms+' ms · p99 ≤ '+p.p99ms+' ms'
}

function text(tag, value) {
  const el = document.createElement(tag)
  el.textContent = value
  return el
}

function passTable(card, profile) {
  const table = document.createElement('table')
  table.className = 'passes'
  table.createCaption().textContent = 'Mean time per render pass'
  const header = table.createTHead().insertRow()
  for (const title of ['Pass', 'Renders', 'Calls/render', 'CPU ms', 'GPU ms', 'GPU samples']) header.append(text('th', title))
  const body = table.createTBody()
  for (const pass of profile.passes) {
    const row = body.insertRow()
    row.append(text('th', pass.name))
    for (const value of [pass.renders, format(pass.calls/pass.renders), format(pass.cpuMs, 2),
      format(pass.gpuMs, 2), pass.gpuSamples]) {
      row.append(text('td', value))
    }
  }
  const timers = profile.gpuSupported ?
    'GPU timers · '+profile.samples+' sampled, '+profile.pending+' pending, '+profile.discarded+' discarded.' :
    'GPU timers unavailable in this browser.'
  const memory = profile.partialStorage ? 'Some allocations could not be measured.' :
    'WebGL estimates exclude the default framebuffer and driver overhead.'
  card.append(table, text('small', timers+' '+memory))
}

function measurement(grid, label, value) {
  const entry = text('div', label)
  entry.append(text('strong', value))
  grid.append(entry)
}

const mib = bytes => Number.isFinite(bytes) ? format(bytes / 1048576, 2) : '—'
function transferSize(bytes) {
  if (!Number.isFinite(bytes)) return '—'
  if (bytes < 1024) return bytes+' B'
  return bytes < 1048576 ? format(bytes/1024)+' KiB' : mib(bytes)+' MiB'
}

function memorySamples(card, startup) {
  const { first, loops, final } = startup
  const samples = [first,...loops,final]

  if (loops.length === 10) {
    const a = loops[0].glBytes, b = loops[9].glBytes
    const grid = document.createElement('div')
    grid.className = 'stats'
    measurement(grid, 'Loop 1 (MiB)', mib(a))
    measurement(grid, 'Loop 10 (MiB)', mib(b))
    const delta = Number.isFinite(a) && Number.isFinite(b) ? b-a : null
    measurement(grid, 'Change (MiB)', (delta > 0 ? '+' : '')+mib(delta))
    measurement(grid, 'Run end (MiB)', mib(final.glBytes))
    card.append(text('h4', 'Current WebGL allocation estimates'), grid,
      text('small', 'Change compares the ends of loops 1 and 10. Both samples exclude driver overhead.'))
  }
  if (samples.some(s => s.glPartial)) card.append(text('small', 'Partial WebGL tracking. Some allocations are missing.'))

  const details = document.createElement('details')
  const scroll = document.createElement('div')
  scroll.className = 'samples'
  scroll.role = 'region'
  scroll.ariaLabel = 'Memory samples'
  scroll.tabIndex = 0
  const table = document.createElement('table')
  table.createCaption().textContent = 'Memory and renderer counts'
  const header = table.createTHead().insertRow()
  for (const name of ['Sample','GL MiB','Heap MiB','Geometries','Textures','Programs']) header.append(text('th', name))
  const body = table.createTBody()
  for (const sample of samples) {
    const row = body.insertRow()
    row.append(text('th', sample === first ? 'First draw' : sample === final ? 'Run end' : 'Loop '+sample.loop))
    for (const value of [mib(sample.glBytes),mib(sample.jsHeapBytes),sample.geometries,sample.textures,sample.programs]) {
      row.append(text('td',value ?? '—'))
    }
  }
  scroll.append(table)
  details.append(text('summary', 'Inspect memory samples'), scroll,
    text('small', 'The JavaScript heap includes the growing recording. A dash means the measurement was unavailable.'))
  card.append(details)
}

// Only the analysis module's validated startup block is eligible for display.
function startupDetails(card, startup) {
  const section = document.createElement('section')
  section.className = 'measurements'
  const timing = document.createElement('div')
  timing.className = 'stats'
  measurement(timing, 'Controls ready (ms)', format(startup.readyMs))
  measurement(timing, 'First draw (ms)', format(startup.firstDrawMs))
  measurement(timing, 'Next callback (ms)', format(startup.firstFrameMs))
  if (startup.live) {
    measurement(timing, 'Input opportunity (ms)', format(startup.inputOpportunityMs))
    measurement(timing, 'First input (ms)', format(startup.firstInputMs))
  }
  const cache = startup.cache === 'unspecified' ? 'cache unspecified' : startup.cache+' cache (declared)'
  section.append(text('h4', 'Startup · '+cache), timing,
    text('small', 'Times start at navigation. The callback follows the first draw. Display timing is unmeasured.'+
      (startup.live ? ' First input includes reaction time.' : '')))
  if (startup.hidden) section.append(text('small', 'The tab was hidden during startup.'))
  const requests = startup.resources
  if (requests) {
    const sizes = document.createElement('div')
    sizes.className = 'stats'
    measurement(sizes, 'Transfer estimate', transferSize(requests.transferBytes))
    measurement(sizes, 'Encoded bodies', transferSize(requests.encodedBytes))
    measurement(sizes, 'Decoded bodies', transferSize(requests.decodedBytes))
    section.append(text('h4', 'Same-origin requests through the first callback'), sizes,
      text('small', requests.entries+(requests.entries === 1 ? ' entry' : ' entries')+' · '+requests.zeroTransferEntries+' with zero transfer. '+
        'Worker requests may be absent. Zero bytes cannot confirm a warm cache.'))
  }
  if (requests?.transferBytes == null) section.append(text('small', 'Transfer estimate unavailable. Local files omit network sizes.'))
  memorySamples(section,startup)
  card.append(section)
}

// Aggregate free-roam reports never enter the reference grader.
function afterHoursCard(data) {
  const card = $('run').content.firstElementChild.cloneNode(true)
  const names = {other:'Other play',fare:'Fare',tide:'Tide pursuit',pulse:'Pulse equipped',night:'Night preset',coast:'Coast weather'}
  const {build,quality,width,height,callbacks,activities,stopped} = data
  const positive = x => Number.isSafeInteger(x) && x > 0
  function valid(s) {
    return positive(s?.intervals) && s.intervals <= 262144 &&
      [s.activeMs,s.medianMs,s.p95ms,s.p99ms,s.worstMs].every(x => Number.isFinite(x) && x >= 0) &&
      s.medianMs <= s.p95ms && s.p95ms <= s.p99ms && s.p99ms <= s.worstMs && s.worstMs <= s.activeMs &&
      Number.isSafeInteger(s.over100ms) && s.over100ms >= 0 && s.over100ms <= s.intervals
  }
  if (data.classification !== 'Diagnostic only' || typeof build !== 'string' || !/^[a-f0-9]{16}$/.test(build) ||
      !['air','max'].includes(quality) || !positive(width) || !positive(height) ||
      !['manual','resize','profile change','context loss','limit'].includes(stopped) || !valid(callbacks) ||
      !activities || !Object.keys(activities).length || Object.entries(activities).some(([k,s]) =>
        !Object.hasOwn(names,k) || !valid(s) || s.intervals > callbacks.intervals || s.activeMs > callbacks.activeMs)) {
    card.dataset.status = 'INCOMPLETE'
    card.querySelector('b').textContent = 'Invalid After Hours report'
    return card
  }
  card.dataset.status = 'DIAGNOSTIC'
  card.dataset.conditions = 'After Hours · Live free roam'
  card.querySelector('b').textContent = labels.DIAGNOSTIC
  card.querySelector('h3').textContent = 'After Hours · '+quality.toUpperCase()
  card.querySelector('small').textContent = width+' × '+height+' · Build '+build+
    (build === version ? '' : ' (different version)')+' · Stopped ('+stopped+')'
  card.querySelector('p').textContent = 'Callback gaps during focused play. Activity rows can overlap. Other play excludes fares, Tide and Pulse. Check display timing separately.'
  const table = document.createElement('table')
  const header = table.createTHead().insertRow()
  for (const label of ['Activity','Seconds','Gaps','Median ms','p95 ms','p99 ms','Worst ms','>100 ms']) header.append(text('th', label))
  const body = table.createTBody()
  function row(name,s) {
    const tr = body.insertRow()
    tr.append(text('th',name))
    for (const value of [format(s.activeMs/1000,2),s.intervals,format(s.medianMs),format(s.p95ms),
      format(s.p99ms),format(s.worstMs),s.over100ms]) tr.append(text('td',value))
  }
  row('All play',callbacks)
  for (const [key,s] of Object.entries(activities)) row(names[key],s)
  const scroll = document.createElement('div')
  scroll.className = 'samples'
  scroll.tabIndex = 0
  scroll.append(table)
  card.append(scroll)
  return card
}

function summarize(file, data) {
  if (data?.schema === 'astra.after-hours.callbacks.v1') return afterHoursCard(data)
  const result = checkDrive(data)
  const { callbacks, quality, failures, diagnostic, missing, timing, profile, sustained, activities } = result
  const mismatch = quality && result.build !== version
  const diagnosticOnly = mismatch || data?.startup !== undefined || data?.loopCount === 10 || result.route === 'slide'
  const status = diagnosticOnly && result.status !== 'INCOMPLETE' ? 'DIAGNOSTIC' : result.status
  const card = $('run').content.firstElementChild.cloneNode(true)
  card.dataset.status = status
  card.querySelector('b').textContent = labels[status]
  let name = titles[result.kind]
  if (result.kind === 'startup' && result.route !== 'live') name = titles[result.route]+' · Startup'
  if (result.kind === 'profile' && result.route === 'slide') name = titles.slide+' · '+name
  const title = quality ? name+' · '+quality.toUpperCase()+(data.smoke === true ? ' · Smoke' : '') : 'Unknown report'
  card.querySelector('h3').textContent = title
  const buffer = Number.isSafeInteger(data?.width) && Number.isSafeInteger(data?.height) ?
    data.width+' × '+data.height : null
  if (result.weather && result.light) {
    const parts=[result.weather,result.light], sky=result.sky
    if (sky) {
      if (sky.hour!==undefined) parts.push('hour '+sky.hour)
      if (sky.front!==undefined) parts.push('forecast '+sky.front+'s')
      parts.push(sky.rate===0?'held':sky.rate+'×')
    }
    card.dataset.conditions=parts.join(' · ')
  }
  const device = [buffer, data?.notes?.machine, data?.notes?.display, data?.notes?.power, data?.notes?.software]
  card.querySelector('small').textContent = [card.dataset.conditions,file.name,...device].filter(s => typeof s === 'string').map(s=>s.slice(0,256)).join(' · ')

  const stepped = data?.accelerated === true
  const functional = stepped || data?.smoke === true
  const messages = [...failures,...missing,...diagnostic,...(functional ? [] : timing)]
  if (mismatch) messages.unshift('Report from a different game version')
  card.querySelector('p').textContent = messages.length ? messages.join(' · ') : status === 'PASS' ?
    'Drive completed within the profile’s callback and tire contact targets.' : labels[status]
  if (activities) card.querySelector('p').after(text('small', 'Observed movement · '+
    activities.join(result.route === 'live' ? ', ' : ' → ')))
  if (result.transfers?.length === 4) {
    const times = result.transfers.map(t => format((t.step-1)/60)+' s')
    card.querySelector('p').after(text('small', 'Door actions · Coupe in '+times[0]+', out '+times[1]+
      ' · Wagon #'+result.transfers[2].vehicle+' in '+times[2]+', out '+times[3]))
  }

  const grid = card.querySelector('.stats')
  const stat = (label,value) => measurement(grid,label,value)
  if (Number.isFinite(result.peakSlipDeg)) stat('Peak lateral slip', format(result.peakSlipDeg)+'°')
  if (Number.isFinite(result.recoveryMs)) stat('Grip recovery after release', format(result.recoveryMs, 0)+' ms')
  if (callbacks && !functional && status !== 'INCOMPLETE') {
    stat('Median callbacks/s', format(callbacks.medianFps))
    stat('p95 (ms)', format(callbacks.p95ms))
    stat('p99 (ms)', format(callbacks.p99ms))
    stat('Over 100 ms', callbacks.stallsOver100ms)
  } else if (stepped) {
    stat('Simulation steps', format(data.steps, 0))
    stat('Blocked moves', format(data.collisions?.count, 0))
  }
  if (result.camera) {
    stat('Path duration (s)', format(result.camera.elapsedMs / 1000))
    stat('Camera samples', result.camera.samples)
  }
  if (Number.isFinite(result.maxTireGapM)) stat('Max tire gap (mm)', format(result.maxTireGapM*1000))
  if (result.footfallsPerLoop) stat('Matching footfalls per trip', result.footfallsPerLoop)
  if (sustained && !stepped) {
    const change = sustained.medianIntervalChangePct
    stat('Minutes 2–6 (ms)', format(sustained.warmed.medianMs))
    stat('Final 5 min (ms)', format(sustained.final.medianMs))
    stat('Interval change', (change > 0 ? '+' : '') + format(change)+'%')
    card.append(text('small', 'Five-minute medians from the raw intervals. A positive change means slower callbacks.'))
  }
  if (profile) {
    stat('Draw CPU ms/frame', format(profile.cpuMs, 2))
    stat('Peak GL est. (MiB)', format(profile.peakBytes / 1048576))
  }
  if (result.startup) startupDetails(card,result.startup)
  if (profile) passTable(card, profile)
  return card
}

$('files').onchange = async event => {
  const files = Array.from(event.target.files)
  if (!files.length) return
  event.target.disabled = true
  box.replaceChildren()
  const groups = new Map()
  for (const file of files) {
    try {
      // 30-minute traces can include 240,000 controller events alongside poses.
      if (file.size > 64*1024*1024) throw Error('Oversized file')
      const card = summarize(file, JSON.parse(await file.text()))
      const key = card.dataset.conditions || 'Unknown conditions'
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(card)
    } catch {
      box.append(text('p', 'Cannot read '+file.name+'. Select a game JSON file under 64 MB.'))
    }
  }
  if (groups.size > 1) box.append(text('p', 'Compare only runs with matching weather and lighting.'))
  for (const [conditions,cards] of groups) {
    if (groups.size > 1) box.append(text('h3', conditions))
    for (const card of cards) box.append(card)
  }
  event.target.value = ''
  event.target.disabled = false
  box.scrollIntoView({block:'nearest'})
}
