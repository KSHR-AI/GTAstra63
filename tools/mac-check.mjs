import {checkDrive,profiles} from './drive-analysis.mjs'
import {cameraTitles} from '../src/camera-path.js'

const $ = id => document.getElementById(id)
const box = $('reports')
const version = document.querySelector('meta[name=astra-build]').content
const format = (n, digits = 1) => Number.isFinite(n) ? n.toFixed(digits) : '—'
const labels = { PASS:'Within targets', FAIL:'Missed targets', INCOMPLETE:'Incomplete', DIAGNOSTIC:'Diagnostic only' }
const titles = { ...cameraTitles, drive:'Hill drive', corner:'Corner loop', wharf:'Wharf round trip',
  live:'Live recording', sustained:'Sustained play', profile:'Render passes' }

for (const [name,p] of Object.entries(profiles)) {
  $(name).querySelector('span').textContent = p.width+' × '+p.height
  $(name).querySelector('p').textContent = p.fps+' callbacks/s · p95 ≤ '+p.p95ms+' ms · p99 ≤ '+p.p99ms+' ms'
}

function text(tag, value) {
  const el = document.createElement(tag)
  el.textContent = value
  return el
}

function passTable(card, profile) {
  const table = document.createElement('table')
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

function summarize(file, data) {
  const result = checkDrive(data)
  const { callbacks, quality, failures, diagnostic, missing, timing, profile, sustained, activities } = result
  const mismatch = quality && result.build !== version
  const status = mismatch && result.status !== 'INCOMPLETE' ? 'DIAGNOSTIC' : result.status
  const card = $('run').content.firstElementChild.cloneNode(true)
  card.dataset.status = status
  card.querySelector('b').textContent = labels[status]
  const title = quality ? titles[result.kind]+' · '+quality.toUpperCase()+(data.smoke === true ? ' · Smoke' : '') : 'Unknown report'
  card.querySelector('h3').textContent = title
  const buffer = Number.isSafeInteger(data?.width) && Number.isSafeInteger(data?.height) ?
    data.width+' × '+data.height : null
  if (result.weather && result.light) card.dataset.conditions = result.weather+' · '+result.light
  const device = [buffer, data?.notes?.machine, data?.notes?.display, data?.notes?.power, data?.notes?.software]
  card.querySelector('small').textContent = [card.dataset.conditions,file.name,...device].filter(s => typeof s === 'string').map(s=>s.slice(0,256)).join(' · ')

  const stepped = data?.accelerated === true
  const functional = stepped || data?.smoke === true
  const messages = [...failures,...missing,...diagnostic,...(functional ? [] : timing)]
  if (mismatch) messages.unshift('Report from a different game version')
  card.querySelector('p').textContent = messages.length ? messages.join(' · ') :
    'Drive completed within the profile’s callback and tire contact targets.'
  if (activities) card.querySelector('p').after(text('small', 'Observed movement · '+
    activities.join(result.route === 'live' ? ', ' : ' → ')))
  if (result.transfers) {
    const times = result.transfers.map(t => format((t.step-1)/60)+' s')
    card.querySelector('p').after(text('small', 'Door actions · Coupe in '+times[0]+', out '+times[1]+
      ' · Wagon #'+result.transfers[2].vehicle+' in '+times[2]+', out '+times[3]))
  }

  function stat(label, value) {
    const entry = text('div', label)
    entry.append(text('strong', value))
    card.querySelector('.stats').append(entry)
  }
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
    passTable(card, profile)
  }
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
