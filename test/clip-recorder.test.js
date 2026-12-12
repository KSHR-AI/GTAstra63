import {test} from 'node:test'
import assert from 'node:assert/strict'
import {getEventListeners} from 'node:events'
import {canRecord,recordClip} from '../src/clip-recorder.js'

function fixture(t, options = {}) {
  const attempts = [], results = [], captures = [], timers = new Map()
  const track = kind => Object.assign(new EventTarget(), {
    kind, readyState:'live', stops:0,
    stop(){ this.stops++; this.readyState = 'ended' }
  })
  const video = track('video'), audio = track('audio')
  const stream = {
    getVideoTracks:() => [video],
    addTrack(track){ this.audio = track },
    removeTrack(track){ if (this.audio === track) this.audio = null }
  }
  const page = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    captureStream(fps){ captures.push(fps); return stream }
  })
  class Recorder {
    static isTypeSupported = options.supported
    constructor(input, settings) {
      this.mimeType = settings?.mimeType ?? ''
      this.track = input.audio
      this.state = 'inactive'
      this.stops = 0
      attempts.push(this)
      if (options.reject?.(this)) throw Error('constructor')
    }
    start(ms) {
      if (options.rejectStart?.(this)) throw Error('start')
      this.state = 'recording'
      this.slice = ms
    }
    data(content, type = this.mimeType) {
      this.ondataavailable?.({data:new Blob([content],{type})})
    }
    stop() {
      this.stops++
      if (options.rejectStop) throw Error('stop')
      this.state = 'inactive'
    }
  }
  const globals = {
    document:page, MediaRecorder:Recorder,
    setTimeout(fn,ms){ timers.set(fn,ms); return fn },
    clearTimeout(id){ timers.delete(id) }
  }
  for (const [key,value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true,writable:true})
    t.after(() => original ? Object.defineProperty(globalThis,key,original) : delete globalThis[key])
  }
  function fire(ms) {
    const [[fn,delay]] = timers
    assert.equal(timers.size,1)
    assert.equal(delay,ms)
    timers.delete(fn)
    fn()
  }
  function cleaned() {
    assert.equal(video.stops,1)
    assert.equal(audio.stops,0)
    assert.equal(timers.size,0)
    for (const [target,type] of [[video,'ended'],[audio,'ended'],[canvas,'webglcontextlost'],[page,'visibilitychange']])
      assert.equal(getEventListeners(target,type).length,0)
  }
  const start = (track = audio) => recordClip(canvas,track,result => results.push(result))
  return {canvas,video,audio,attempts,results,captures,page,fire,start,cleaned}
}

test('recording support checks never start a stream',t => {
  const {canvas,captures,start} = fixture(t)
  assert.equal(canRecord(canvas),true)
  assert.equal(canRecord({}),false)
  globalThis.MediaRecorder = undefined
  assert.equal(canRecord(canvas),false)
  assert.throws(start,/unavailable/)
  assert.deepEqual(captures,[])
})

test('captures only the game and its audio, preserving the encoder tail on repeated stop',async t => {
  const {start,attempts,results,captures,video,audio,cleaned} = fixture(t)
  const clip = start(), [rec] = attempts
  assert.deepEqual(captures,[30])
  assert.equal(rec.track,audio)
  assert.match(rec.mimeType,/^video\/mp4;codecs=avc1.*mp4a/)
  assert.equal(rec.slice,1000)
  rec.data('')
  rec.data('first')
  clip.stop()
  clip.stop()
  assert.equal(rec.stops,1)
  assert.equal(results.length,0)
  assert.equal(video.stops,0)
  rec.data('last')
  const end = rec.onstop
  end()
  end()
  clip.stop()
  assert.equal(results.length,1)
  const [{blob,extension,hasAudio,error}] = results
  assert.equal(extension,'mp4')
  assert.equal(hasAudio,true)
  assert.equal(error,false)
  assert.equal(await blob.text(),'firstlast')
  cleaned()
})

test('falls back from unavailable MP4 and a rejected VP9 start to VP8 with Opus',t => {
  const {start,attempts,results,cleaned} = fixture(t,{
    supported:type => !type.includes('avc1'), rejectStart:rec => rec.mimeType.includes('vp9')
  })
  const clip = start()
  assert.deepEqual(attempts.map(rec => rec.mimeType),['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus'])
  attempts[1].data('video')
  clip.stop()
  attempts[1].onstop()
  assert.equal(results[0].extension,'webm')
  assert.equal(results[0].hasAudio,true)
  cleaned()
})

test('bare MP4 remains available when AVC and the WebM encoders fail to construct',t => {
  const {start,attempts,results,cleaned,fire} = fixture(t,{reject:rec => rec.mimeType !== 'video/mp4'})
  start()
  assert.deepEqual(attempts.slice(1).map(rec => rec.mimeType),[
    'video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'
  ])
  const rec = attempts.at(-1)
  fire(30000)
  rec.data('full clip')
  rec.onstop()
  assert.equal(results[0].extension,'mp4')
  assert.equal(results[0].error,false)
  cleaned()
})

test('retries video only after audio constructor failures, taking the default format from the blob',t => {
  const {start,attempts,results,cleaned} = fixture(t,{supported:() => false,reject:rec => !!rec.track})
  const clip = start()
  assert.equal(attempts.length,2)
  const rec = attempts[1]
  assert.equal(rec.mimeType,'')
  rec.data('silent','video/mp4')
  clip.stop()
  rec.onstop()
  assert.equal(results[0].extension,'mp4')
  assert.equal(results[0].hasAudio,false)
  assert.equal(results[0].error,false)
  cleaned()
})

test('failure to start synchronously releases video and leaves audio to the caller',t => {
  const {start,results,cleaned} = fixture(t,{rejectStart:() => true})
  assert.throws(start,/Could not start/)
  assert.equal(results.length,0)
  cleaned()
})

test('30 seconds of wall time triggers a single flush, bounded even if the encoder hangs',t => {
  const {start,attempts,results,fire,cleaned} = fixture(t)
  const clip = start(null), [rec] = attempts
  assert.doesNotMatch(rec.mimeType,/mp4a|opus/)
  rec.data('partial')
  fire(30000)
  clip.stop()
  assert.equal(rec.stops,1)
  assert.equal(results.length,0)
  fire(5000)
  assert.match(results[0].error,/timed out/)
  assert.equal(results[0].blob,null)
  cleaned()
})

test('a hidden document stops the game clip before tab suspension',t => {
  const {start,attempts,results,page,cleaned,audio} = fixture(t)
  audio.readyState = 'ended'
  start()
  const [rec] = attempts
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(rec.stops,1)
  rec.data('early')
  rec.onstop()
  assert.equal(results[0].error,false)
  assert.equal(results[0].hasAudio,false)
  cleaned()
})

for (const [reason,interrupt] of Object.entries({
  'empty clip':(rec,clip) => { clip.stop(); rec.onstop() },
  'encoder error':rec => rec.onerror(),
  'stop exception':(rec,clip) => clip.stop(),
  'lost video':(rec,clip,f) => f.video.dispatchEvent(new Event('ended')),
  'lost audio':(rec,clip,f) => f.audio.dispatchEvent(new Event('ended')),
  'lost context':(rec,clip,f) => f.canvas.dispatchEvent(new Event('webglcontextlost')),
  'memory limit':rec => { rec.data('first'); rec.ondataavailable({data:{size:64*1024*1024}}) },
  'unknown format':(rec,clip) => { rec.data('clip','video/ogg'); clip.stop(); rec.onstop() }
})) test(reason+' reports one failure and releases capture',t => {
  const f = fixture(t,{rejectStop:reason==='stop exception'})
  const clip = f.start(), [rec] = f.attempts
  const lateStop = rec.onstop
  interrupt(rec,clip,f)
  clip.stop()
  lateStop()
  assert.equal(f.results.length,1)
  assert.ok(f.results[0].error)
  assert.equal(f.results[0].blob,null)
  f.cleaned()
})
