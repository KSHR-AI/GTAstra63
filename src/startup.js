// The *Ms fields use performance.timeOrigin as their zero. started is the ISO
// date of that origin. A null value means the observation was unavailable.
const time = n => Number.isFinite(n) && n >= 0 ? n : null
const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null

function sample(renderer, profile, elapsedMs) {
  const info = renderer?.info
  let heap, snapshot
  // Restricted contexts can hide browser-specific performance counters.
  try { heap = performance.memory?.usedJSHeapSize } catch {}
  try { snapshot = profile?.snapshot() } catch {}
  const storage = snapshot?.memory
  return {
    elapsedMs, jsHeapBytes:count(heap) || null,
    geometries:count(info?.memory?.geometries), textures:count(info?.memory?.textures),
    programs:count(info?.programs?.length),
    // These are observed GL allocation requests. Peak is cumulative from
    // profile setup, so compare current allocations at matching loop ends.
    glBytes:count(storage?.current?.totalBytes), peakGlBytes:count(storage?.peak?.totalBytes),
    glPartial:storage ? !!(snapshot.contextLost || storage.unknownAllocations ||
      storage.blockedHooks?.length || storage.implicitMultisampling) : null
  }
}

function entries(type) {
  try { return performance.getEntriesByType(type) ?? [] } catch { return [] }
}

// Only include completed page requests through the first post-draw callback.
// Resource Timing may omit worker fetches. A zero transfer is not evidence
// of a warm cache. Encoded body size omits headers and can include cached data.
function resources(navigation, cutoff) {
  const rows = []
  for (const entry of [navigation, ...entries('resource')]) {
    if (!time(entry?.responseEnd) || entry.responseEnd > cutoff) continue
    let url
    try { url = new URL(entry.name) } catch { continue }
    if (url.origin !== location.origin || !['http:', 'https:', 'file:'].includes(url.protocol)) continue
    const local = url.protocol === 'file:'
    rows.push({
      file:local ? 'local file' : url.pathname.split('/').pop() || 'index.html',
      transferBytes:local ? null : count(entry.transferSize),
      encodedBytes:local ? null : count(entry.encodedBodySize), decodedBytes:count(entry.decodedBodySize)
    })
  }
  if (!rows.length) return null
  function sum(key) {
    if (rows.some(row => row[key] === null)) return null
    return rows.reduce((total,row) => total + row[key], 0)
  }
  return {
    entries:rows.length,
    transferBytes:sum('transferBytes'), encodedBytes:sum('encodedBytes'), decodedBytes:sum('decodedBytes'),
    zeroTransferEntries:rows.filter(row => row.transferBytes === 0).length,
    largest:rows.sort((a,b) => (b.encodedBytes ?? b.transferBytes) - (a.encodedBytes ?? a.transferBytes)).slice(0,5)
  }
}

export function tenTrips(params) {
  return params.get('replay') === 'wharf' && params.get('loops') === '10' &&
    !params.has('smoke') && !params.has('tour')
}

/**
 * Opt in with &startup[=cold|warm] on a recording. Cache labels are declared
 * by the tester. Call ready() after installing controls and drawn() after
 * rendering. For &replay=wharf&loops=10, call loop(1)..loop(10) after drawing
 * each return and before restoring the starting scene.
 *
 * finish(firstInputMs) returns the startup block for local JSON export. first
 * and final are memory samples, as is each entry of loops with a 1-based loop
 * number. Each sample has elapsedMs, jsHeapBytes (includes the growing trace),
 * Three.js counts (geometries, textures, programs), glBytes, peakGlBytes and
 * glPartial. A missing profiler leaves the GL fields null.
 */
export function createStartup(params, { renderer, profile, live }) {
  const route = params.get('replay')
  const repeating = tenTrips(params)
  if ((!params.has('startup') && !repeating) || params.has('tour') ||
      !(live || ['drive','corner','wharf'].includes(route))) return null

  const label = params.get('startup')
  const timeOrigin = time(performance.timeOrigin)
  const loops = []
  let readyMs = null, firstDrawMs = null, firstFrameMs = null, inputOpportunityMs = null
  let first = null, requests = null, report
  let hidden = document.hidden
  function visibility() { hidden ||= document.hidden }
  document.addEventListener('visibilitychange', visibility)

  function ready() { readyMs ??= performance.now() }
  function drawn() {
    if (firstDrawMs !== null || report) return
    firstDrawMs = performance.now()
    first = sample(renderer, profile, firstDrawMs)
    requestAnimationFrame(() => {
      if (report) return
      // Observe entry into the next frame, not its shared timeline timestamp.
      // This is a display opportunity, not a measured hardware presentation.
      firstFrameMs = performance.now()
      visibility()
      if (live && readyMs !== null && !hidden) inputOpportunityMs = firstFrameMs
      document.removeEventListener('visibilitychange', visibility)
      // Resource Timing entries can be cleared before a long run finishes.
      requests = resources(entries('navigation')[0], firstFrameMs)
    })
  }
  function loop(index) {
    if (!repeating || report || !first || index !== loops.length + 1 || index > 10) return
    loops.push({ loop:index, ...sample(renderer, profile, performance.now()) })
  }
  function finish(firstInputMs) {
    if (report) return report
    document.removeEventListener('visibilitychange', visibility)
    const final = sample(renderer, profile, performance.now())
    const nav = entries('navigation')[0]
    report = {
      schema:1, cache:label === 'cold' || label === 'warm' ? label : 'unspecified',
      timeOrigin, started:timeOrigin == null ? null : new Date(timeOrigin).toISOString(),
      live, readyMs, firstDrawMs, firstFrameMs, inputOpportunityMs,
      firstInputMs:live ? time(firstInputMs) : null, hidden,
      navigation:{
        type:nav?.type || null, workerStartMs:time(nav?.workerStart),
        responseEndMs:time(nav?.responseEnd), protocol:nav?.nextHopProtocol || null
      },
      resources:requests, first, loops, final
    }
    return report
  }
  return { ready, drawn, loop, finish }
}
