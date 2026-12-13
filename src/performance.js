// Browser callback intervals only. Do not infer hardware presentation or GPU time.
export function frameStats(intervals) {
  const sorted = intervals.slice().sort((a, b) => a - b)
  const frames = sorted.length
  const percentile = q => sorted[Math.ceil(q * frames) - 1] ?? null
  const medianMs = percentile(.5)
  return {
    frames, medianMs, medianFps: medianMs ? 1000 / medianMs : null,
    p95ms: percentile(.95), p99ms: percentile(.99), worstMs: percentile(1),
    stallsOver100ms: sorted.filter(ms => ms > 100).length
  }
}

// Compare equal windows in elapsed time even if the simulation falls behind.
// Skip minute one and require disjoint five-minute windows.
export function sustainedStats(intervals) {
  const duration = intervals.reduce((sum, ms) => sum + ms, 0)
  if (duration < 660000) return null
  let end = 0
  const first = [], last = []
  for (const ms of intervals) {
    end += ms
    if (end > 60000 && end <= 360000) first.push(ms)
    if (end > duration - 300000) last.push(ms)
  }
  const warmed = frameStats(first), final = frameStats(last)
  if (!warmed.medianMs || !final.medianMs) return null
  return { warmed, final, medianIntervalChangePct: 100 * (final.medianMs / warmed.medianMs - 1) }
}

export function resourceStats() {
  const resources = []
  const entries = ['navigation', 'resource'].flatMap(type => performance.getEntriesByType(type))
  for (const entry of entries) {
    // Firefox can name a file navigation "document" instead of providing a URL.
    let url
    try { url = new URL(entry.name) } catch { continue }
    if (url.origin !== location.origin || !['http:', 'https:', 'file:'].includes(url.protocol)) continue
    resources.push({
      file: url.protocol === 'file:' ? 'local file' : url.pathname.split('/').pop() || 'index.html',
      transferBytes: entry.transferSize, encodedBytes: entry.encodedBodySize, decodedBytes: entry.decodedBodySize
    })
  }
  return {
    entries: resources.length,
    transferBytes: resources.reduce((sum, entry) => sum + (entry.transferBytes || 0), 0),
    largest: resources.sort((a, b) => b.transferBytes - a.transferBytes).slice(0, 5)
  }
}
