import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { referenceSettings } from '../src/graphics.js'
import { checkDrive } from '../tools/drive-analysis.mjs'

// Exercise the recorder with explicit callback timestamps. No benchmark is run.
function harness(t) {
  const window = Object.assign(new EventTarget(), { innerWidth:1440, innerHeight:900 })
  const globals = {
    window, location:{}, devicePixelRatio:2, screen:{width:1440,height:900},
    navigator:{userAgent:'test harness'}, isSecureContext:true
  }
  for (const [name, value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, {configurable:true, value})
    t.after(() => prior ? Object.defineProperty(globalThis,name,prior) : delete globalThis[name])
  }
  t.mock.method(console, 'table', () => {})
  const gl = { canvas:new EventTarget(), getExtension:()=>null, getParameter:()=>'test renderer', getContextAttributes:()=>({}) }
  return async (route, quality, extra='') => {
    window.astraReport = undefined
    location.search = '?replay='+route+'&quality='+quality+'&reference'+extra
    const {replayView} = await import('../src/replay.js'+location.search)
    const {width,height} = referenceSettings(quality)
    const camera = new PerspectiveCamera(50,16/9)
    const stats = {quality, width, height, gl, build:'0123456789abcdef', trafficSeed:630}
    return { gl, frame:now => replayView(now,camera,()=>1,stats) }
  }
}

test('each camera comparison records both reference buffers without gameplay inputs', async t => {
  const run = harness(t)
  for (const [route,start,end] of [['hill',80,-280],['downtown',215,-195],['waterfront',-358,-358]]) {
    for (const quality of ['max','air']) {
      const {frame} = await run(route, quality)
      for (let i=0;i<=1800;i++) frame(123.45+i*100)
      const report = JSON.parse(JSON.stringify(window.astraReport))
      assert.equal(report.type,'camera')
      assert.equal(report.weather,'clear')
      assert.equal(report.light,'afternoon')
      assert.equal(report.frames,1800)
      assert.equal(report.seconds,180)
      assert.equal(report.cameraSamples.length,181)
      assert.equal(report.cameraSamples[0].position[2],start)
      assert.equal(report.cameraSamples.at(-1).position[2],end)
      assert.equal(report.settings[0].fixedBuffer,true)
      assert.equal(report.width,referenceSettings(quality).width)
      for(const field of ['gl','steps','frameSteps','inputs','poses']) assert.ok(!(field in report))
      const checked = checkDrive(report)
      assert.equal(checked.kind,route)
      assert.equal(checked.status,'DIAGNOSTIC')
      assert.deepEqual(checked.missing,['missing Mac test notes'])
      assert.deepEqual(checked.camera,{samples:181,elapsedMs:180000,fixedBuffer:true})
      if (route === 'waterfront') {
        assert.equal(report.cameraSamples[90].target[2], -378)
        assert.equal(report.cameraSamples[0].target[0], -20)
        assert.equal(report.cameraSamples.at(-1).target[0], 20)
      }
    }
  }
})

test('camera validation rejects mixed report types, missing samples, wrong paths and altered timing', async t => {
  const {frame} = await harness(t)('hill','max','&smoke&stress=2&weather=fog&light=noon')
  for (const time of [22,47,1122,8100]) frame(time)
  const report = window.astraReport
  assert.deepEqual(report.intervalsMs, [25,1075,6978])
  assert.deepEqual(report.cameraSamples.map(sample=>sample.frame), [0,2,3])
  assert.equal(report.actors,2)
  assert.equal(report.weather,'fog')
  assert.equal(report.light,'noon')
  assert.deepEqual(report.warnings,['Non-reference weather','Non-reference lighting'])
  assert.equal(checkDrive(report).status,'DIAGNOSTIC')
  for (const damage of [
    r=>r.seconds=180, r=>r.route='downtown', r=>r.route='drive', r=>r.type='live',
    r=>r.inputs=[], r=>r.cameraSamples.pop(), r=>r.cameraSamples[1].position[0]=30,
    r=>r.cameraSamples[1]=null, r=>r.settings[0].viewport=null, r=>r.intervalsMs[0]=null,
    r=>r.elapsedMs=8000, r=>r.p95ms=1, r=>r.medianFps=600, r=>r.stallsOver100ms=0,
    r=>r.device.renderer={toString:false}, r=>r.weather='clear', r=>r.settings[0].light='afternoon'
  ]) {
    const copy = structuredClone(report)
    damage(copy)
    assert.equal(checkDrive(copy).status,'INCOMPLETE', String(damage))
  }
})

test('smoke replay reports tab, viewport and context interruptions and exports entered notes', async t => {
  const {frame,gl} = await harness(t)('waterfront','air','&smoke')
  const elements = {}, input = {name:'machine', value:'test device'}
  const dialog = Object.assign(new EventTarget(), {
    querySelector:id => elements[id] ??= {append(){}}, querySelectorAll:() => [input],
    setAttribute(){}, showModal() { this.open=true }
  })
  const doc = globalThis.document = Object.assign(new EventTarget(), {
    body:{append(){}}, createElement:name => name === 'dialog' ? dialog : {style:{}, remove(){}, click(){}}
  })
  t.after(() => { delete globalThis.document })
  let download
  t.mock.method(URL, 'createObjectURL', blob => { download=blob; return 'blob:test' })
  t.mock.method(globalThis,'setTimeout',()=>0)
  frame(0)
  doc.hidden=true
  doc.dispatchEvent(new Event('visibilitychange'))
  doc.hidden=false
  gl.canvas.dispatchEvent(new Event('webglcontextlost'))
  window.innerWidth=900
  window.dispatchEvent(new Event('resize'))
  assert.ok(!dialog.open)
  frame(8100)
  assert.ok(dialog.open)
  assert.equal(elements.h2.textContent,'Waterfront pan · 8 s')
  assert.equal(download,undefined)
  input.oninput()
  elements.button.onclick()
  const report = JSON.parse(await download.text())
  assert.equal(report.notes.machine,input.value)
  assert.deepEqual(report.warnings,['Tab hidden','WebGL context lost','Profile, resolution or window size changed'])
  assert.equal(report.settings.length,2)
  assert.equal(checkDrive(report).status,'DIAGNOSTIC')
})
