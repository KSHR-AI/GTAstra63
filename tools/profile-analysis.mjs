// Only display recognized pass names and internally consistent measurements.
// GPU timers run intermittently, so their sample count can be lower than renders.
const names = ['scene', 'mirror', 'reflections', 'water', 'pavement', 'glow', 'finish', 'other']
const count = n => Number.isSafeInteger(n) && n >= 0
const positive = n => count(n) && n > 0
const time = n => Number.isFinite(n) && n >= 0
function validStats(s, samples) {
  return positive(samples) && s?.samples === samples && time(s.total) && time(s.mean) &&
    time(s.peak) && s.peak <= s.total && s.peak + 1e-6 >= s.mean &&
    Math.abs(s.total / samples - s.mean) < 1e-6
}

export function readProfile(profile, intervals) {
  const { frames, cpuMs, passes, gpu, memory } = profile ?? {}
  if (!positive(intervals) || !positive(frames) || frames !== intervals + 1 || !validStats(cpuMs, frames) ||
      typeof gpu?.supported !== 'boolean' || !count(gpu.pending) || !count(gpu.discarded) ||
      !passes?.scene || !Object.keys(passes).every(name => names.includes(name))) return null

  const rows = []
  let samples = 0
  for (const name of names) {
    if (!Object.hasOwn(passes, name)) continue
    const p = passes[name]
    if (!positive(p?.frames) || p.frames > frames || !validStats(p.cpuMs, p.renders) ||
        p.renders < p.frames || !count(p.calls) || !count(p.triangles)) return null
    if (p.gpuMs !== null && (!gpu.supported || !validStats(p.gpuMs, p.gpuMs?.samples) ||
        p.gpuMs.samples > p.renders)) return null
    const gpuSamples = p.gpuMs?.samples ?? 0
    samples += gpuSamples
    rows.push({ name, renders: p.renders, calls: p.calls, cpuMs: p.cpuMs.mean,
      gpuMs: p.gpuMs?.mean ?? null, gpuSamples })
  }
  if (gpu.issued !== undefined && gpu.issued !== samples + gpu.pending + gpu.discarded) return null
  const peak = memory?.peak
  const parts = ['bufferBytes', 'textureBytes', 'targetTextureBytes', 'renderbufferBytes']
  if (!count(peak?.totalBytes) || !parts.every(k => count(peak[k])) ||
      parts.reduce((n, key) => n + peak[key], 0) !== peak.totalBytes ||
      !count(memory.unknownAllocations) || !Array.isArray(memory.blockedHooks)) return null
  return {
    frames, cpuMs: cpuMs.mean, passes: rows, peakBytes: peak.totalBytes,
    partialStorage: !!(memory.unknownAllocations || memory.blockedHooks.length || memory.implicitMultisampling),
    gpuSupported: gpu.supported, samples, discarded: gpu.discarded, pending: gpu.pending
  }
}
