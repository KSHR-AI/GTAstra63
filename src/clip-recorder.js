// One second per requested chunk, roughly 38 MB for a full HD clip. Browsers
// may ignore bitrate hints or deliver much larger chunks after a stall.
const duration = 30_000, flushTimeout = 5_000, maxBytes = 64 * 1024 * 1024

export function canRecord(canvas) {
  return typeof MediaRecorder === 'function' && typeof canvas?.captureStream === 'function' &&
    typeof Blob === 'function'
}

// Hardware support can differ from isTypeSupported(), especially for a
// particular canvas size. Try both construction and starting before selecting
// a format. Leave the final choice entirely to the browser as a last resort.
function start(stream, sound) {
  const types = [
    'video/mp4;codecs=avc1.42E028'+(sound ? ',mp4a.40.2' : ''),
    'video/webm;codecs=vp9'+(sound ? ',opus' : ''),
    'video/webm;codecs=vp8'+(sound ? ',opus' : ''),
    'video/webm',
    // Some browsers default to VP9 + Opus in MP4, limiting playback.
    'video/mp4',
    ''
  ]
  for (const mimeType of types) {
    let recorder
    try {
      if (mimeType && MediaRecorder.isTypeSupported && !MediaRecorder.isTypeSupported(mimeType)) continue
      recorder = mimeType ? new MediaRecorder(stream, {mimeType,videoBitsPerSecond:10_000_000}) : new MediaRecorder(stream)
      recorder.start(1000)
      return {recorder, mimeType:recorder.mimeType || mimeType}
    } catch {
      try { if (recorder?.state === 'recording') recorder.stop() } catch {}
    }
  }
}

function stopTracks(tracks) {
  for (const track of tracks) {
    try { track.stop() } catch {}
  }
}

// Capture just the game's drawing buffer and optionally its own audio bus.
// The caller owns audioTrack throughout, including on a synchronous throw.
export function recordClip(canvas, audioTrack, onResult) {
  if (!canRecord(canvas)) throw Error('Clip recording is unavailable in this browser.')
  const stream = canvas.captureStream(30)
  const videos = stream.getVideoTracks()
  const video = videos[0]
  let hasAudio = false, active
  try {
    if (videos.length !== 1 || video.readyState === 'ended') throw Error('Game video is unavailable.')
    if (audioTrack?.kind === 'audio' && audioTrack.readyState !== 'ended') {
      try {
        stream.addTrack(audioTrack)
        hasAudio = true
      } catch {} // The supplied audio track may be unavailable.
    }
    active = start(stream,hasAudio)
    if (!active && hasAudio) {
      stream.removeTrack(audioTrack)
      hasAudio = false
      active = start(stream,false)
    }
    if (!active) throw Error('Could not start a game clip in this browser.')
  } catch (error) {
    stopTracks(videos)
    throw error
  }

  // MediaRecorder queues events as tasks. Install the handlers in the same
  // turn as start(), and keep accepting data until the final stop event.
  const {recorder} = active
  const page = globalThis.document
  const chunks = []
  let bytes = 0, mime = active.mimeType
  let stopping = false, finished = false, timer
  const lost = () => finish('Game capture was interrupted.')
  const hidden = () => { if (page.hidden) stop() }

  function finish(error = false) {
    if (finished) return
    finished = true
    clearTimeout(timer)
    recorder.ondataavailable = recorder.onerror = recorder.onstop = null
    video.removeEventListener?.('ended',lost)
    if (hasAudio) audioTrack.removeEventListener?.('ended',lost)
    canvas.removeEventListener?.('webglcontextlost',lost)
    page?.removeEventListener?.('visibilitychange',hidden)
    if (!stopping && recorder.state !== 'inactive') {
      try { recorder.stop() } catch {}
    }
    stopTracks(videos)
    const type = /^video\/(webm|mp4)\b/i.exec(mime)?.[1].toLowerCase()
    if (!error && !bytes) error = 'The clip was empty.'
    if (!error && !type) error = 'The clip format is unsupported.'
    let blob = null
    if (!error) {
      try { blob = new Blob(chunks,{type:mime}) }
      catch { error = 'Could not prepare the clip.' }
    }
    chunks.length = 0
    onResult({blob,extension:type || 'webm',hasAudio,error})
  }

  function stop() {
    if (finished || stopping) return
    stopping = true
    clearTimeout(timer)
    timer = setTimeout(() => finish('Clip finalization timed out.'),flushTimeout)
    try {
      if (recorder.state !== 'inactive') recorder.stop()
    } catch {
      finish('Could not finish the clip.')
    }
  }

  recorder.ondataavailable = ({data}) => {
    if (finished || !data?.size) return
    if (bytes + data.size > maxBytes) return finish('Clip exceeded the recording size limit.')
    mime = data.type || mime || recorder.mimeType
    chunks.push(data)
    bytes += data.size
  }
  recorder.onerror = () => finish('The video encoder stopped unexpectedly.')
  recorder.onstop = () => finish()
  video.addEventListener?.('ended',lost)
  if (hasAudio) audioTrack.addEventListener?.('ended',lost)
  canvas.addEventListener?.('webglcontextlost',lost)
  // Avoid a suspended tab delaying the real-time limit indefinitely.
  page?.addEventListener?.('visibilitychange',hidden)
  timer = setTimeout(stop,duration)
  return {stop}
}
