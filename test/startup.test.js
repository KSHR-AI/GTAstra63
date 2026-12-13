import test from 'node:test'
import assert from 'node:assert/strict'
import { createStartup } from '../src/startup.js'
import { resourceStats } from '../src/performance.js'

// Explicit clock and callback boundaries exercise the recorder without
// presenting a browser benchmark or relying on any particular machine.
function environment(t) {
  const callbacks = []
  let now = 0
  const document = Object.assign(new EventTarget(), {hidden:false})
  const entries = { navigation:[], resource:[] }
  const performance = {
    timeOrigin:Date.UTC(2026,0,2), now:()=>now,
    getEntriesByType:key=>entries[key], memory:{usedJSHeapSize:1500}
  }
  const location = {origin:'https://game.test'}
  const globals = {performance, document, location, requestAnimationFrame:fn=>callbacks.push(fn)}
  for (const [name,value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>old ? Object.defineProperty(globalThis,name,old) : delete globalThis[name])
  }
  return {
    entries, performance, document, location, callbacks,
    at(ms){ now=ms },
    next(ms){ now=ms; callbacks.shift()(ms-5) }
  }
}

const query = search => new URLSearchParams(search)
const request = (path,transferSize,encodedBodySize,decodedBodySize,responseEnd=30) => ({
  name:'https://game.test/'+path,transferSize,encodedBodySize,decodedBodySize,responseEnd
})

test('the sampler does nothing outside opt-in recordings or ten full wharf trips', () => {
  // No browser globals or renderer required on these branches.
  for (const search of ['record','record&profile','replay=wharf','replay=hill&startup','startup',
    'replay=drive&loops=10','replay=wharf&loops=10&smoke','replay=wharf&loops=11',
    'record&long&loops=10','tour&startup&replay=wharf']) {
    assert.equal(createStartup(query(search),{live:search.startsWith('record')}),null,search)
  }
})

test('cold recording observes the next callback independently from handler setup, draw and actual input', t => {
  const env = environment(t)
  const sampler = createStartup(query('record&startup=cold'),{live:true})
  env.at(60)
  sampler.ready()
  env.at(91)
  sampler.ready()
  sampler.drawn()
  sampler.drawn()
  assert.equal(env.callbacks.length,1)
  env.entries.navigation.push({...request('?record&startup=cold',1200,900,2000),
    type:'navigate',workerStart:0,nextHopProtocol:'h2'})
  env.entries.resource.push(request('assets/game.js?private=token',3300,3000,9000),
    request('site.css',0,150,700),
    request('late.bin',4000,3700,6000,118),
    {...request('x',100,200,300),name:'https://elsewhere.test/private'},
    {name:'invalid',responseEnd:40})
  env.next(115)
  env.entries.resource.length = 0
  env.at(8100)
  const report = sampler.finish(237)
  assert.equal(report.started,'2026-01-02T00:00:00.000Z')
  assert.equal(report.timeOrigin,env.performance.timeOrigin)
  assert.equal(report.cache,'cold')
  assert.equal(report.readyMs,60)
  assert.equal(report.firstDrawMs,91)
  assert.equal(report.firstFrameMs,115)
  assert.equal(report.inputOpportunityMs,115)
  assert.equal(report.firstInputMs,237)
  assert.equal(report.hidden,false)
  assert.deepEqual(report.navigation,{type:'navigate',workerStartMs:0,responseEndMs:30,protocol:'h2'})
  assert.deepEqual(report.resources,{
    entries:3,zeroTransferEntries:1,transferBytes:4500,encodedBytes:4050,decodedBytes:11700,
    largest:[
      {file:'game.js',transferBytes:3300,encodedBytes:3000,decodedBytes:9000},
      {file:'index.html',transferBytes:1200,encodedBytes:900,decodedBytes:2000},
      {file:'site.css',transferBytes:0,encodedBytes:150,decodedBytes:700}
    ]
  })
  assert.equal(report.first.elapsedMs,91)
  assert.equal(report.final.elapsedMs,8100)
  assert.equal(report.final.glBytes,null)
  assert.deepEqual(JSON.parse(JSON.stringify(report)),report)
  assert.equal(sampler.finish(),report)
})

test('warm label is explicit, cached size and worker timing do not imply player input', t => {
  const env = environment(t)
  env.entries.navigation.push({...request('',0,550,1000),type:'reload',workerStart:6})
  const sampler = createStartup(query('replay=drive&startup=warm'),{live:false})
  sampler.ready()
  sampler.drawn()
  env.next(100)
  const report = sampler.finish(99)
  assert.equal(report.cache,'warm')
  assert.equal(report.firstFrameMs,100)
  assert.equal(report.firstInputMs,null)
  assert.equal(report.inputOpportunityMs,null)
  assert.equal(report.navigation.workerStartMs,6)
  assert.equal(report.resources.transferBytes,0)
  assert.equal(report.resources.encodedBytes,550)
  assert.equal(report.resources.zeroTransferEntries,1)
})

test('a hidden startup or a report finished before the next callback cannot claim readiness', t => {
  const env = environment(t)
  const hidden = createStartup(query('record&startup'),{live:true})
  hidden.ready()
  hidden.drawn()
  env.document.hidden = true
  env.document.dispatchEvent(new Event('visibilitychange'))
  env.document.hidden = false
  env.next(500)
  const report = hidden.finish()
  assert.equal(report.hidden,true)
  assert.equal(report.firstInputMs,null)
  assert.equal(report.inputOpportunityMs,null)
  assert.equal(report.cache,'unspecified')
  const short = createStartup(query('record&startup'),{live:true})
  short.ready()
  short.drawn()
  const partial = short.finish()
  env.next(800)
  assert.equal(partial.firstFrameMs,null)
  assert.equal(partial.resources,null)
  assert.equal(partial.inputOpportunityMs,null)
})

test('ten rendered travel boundaries preserve current and peak estimates independently', t => {
  const env = environment(t)
  const memory = {geometries:30,textures:40}
  const renderer = {info:{memory,programs:[{},{}]}}
  const tracked = {current:{totalBytes:1000},peak:{totalBytes:5000},blockedHooks:[]}
  const profile = {snapshot:()=>({memory:tracked})}
  const sampler = createStartup(query('replay=wharf&loops=10&profile'),{renderer,profile,live:false})
  sampler.ready()
  sampler.loop(1)
  env.at(100)
  sampler.drawn()
  env.next(126)
  sampler.loop(2)
  for(let i=1;i<=11;i++) {
    env.at(i*120000)
    env.performance.memory.usedJSHeapSize = i*2000
    memory.textures++
    tracked.current.totalBytes += 50
    if (i===10) tracked.blockedHooks.push('test')
    sampler.loop(i)
    sampler.loop(i)
  }
  const data = sampler.finish()
  assert.deepEqual(data.first,{elapsedMs:100,jsHeapBytes:1500,geometries:30,textures:40,programs:2,
    glBytes:1000,peakGlBytes:5000,glPartial:false})
  assert.equal(data.loops.length,10)
  assert.deepEqual(data.loops.at(-1),{loop:10,elapsedMs:1200000,jsHeapBytes:20000,geometries:30,textures:50,
    programs:2,glBytes:1500,peakGlBytes:5000,glPartial:true})
  assert.equal(data.final.textures,51)
  assert.equal(data.loops[0].textures,41)
  assert.equal(data.loops[0].glBytes,1050)
  assert.equal(data.loops[0].glPartial,false)
  assert.equal(data.cache,'unspecified')
  assert.equal(data.firstInputMs,null)
})

test('partial runs never fill in missing loops or unavailable telemetry', t => {
  const env = environment(t)
  Object.defineProperty(env.performance,'memory',{get(){throw Error('restricted')}})
  env.performance.getEntriesByType = () => { throw Error('restricted') }
  const profile = {snapshot(){throw Error('context lost')}}
  const sampler = createStartup(query('replay=wharf&loops=10'),{profile,live:false})
  sampler.drawn()
  env.next(20)
  sampler.loop(1)
  const data = sampler.finish()
  assert.equal(data.loops.length,1)
  assert.equal(data.loops[0].jsHeapBytes,null)
  assert.equal(data.loops[0].glBytes,null)
  assert.equal(data.navigation.type,null)
  assert.equal(data.resources,null)
})

test('portable reports do not disclose local paths or claim network transfer', t => {
  const env = environment(t)
  env.location.origin='null'
  env.entries.navigation.push({name:'file:///Users/private/Documents/My%20Weekend%20Trip.html?probe=42#view',responseEnd:20,transferSize:0})
  const sampler = createStartup(query('record&startup=cold'),{live:true})
  sampler.ready()
  sampler.drawn()
  env.next(100)
  const report = sampler.finish()
  assert.equal(report.resources.transferBytes,null)
  assert.equal(report.resources.encodedBytes,null)
  const resources = resourceStats()
  assert.equal(resources.entries,1)
  assert.equal(resources.transferBytes,0)
  assert.equal(resources.largest[0].file,'local file')
  assert.equal(report.resources.largest[0].file,'local file')
  assert.doesNotMatch(JSON.stringify({report,resources}),/Users|private|Weekend|probe|#view/)
})

test('Firefox file navigation named "document" does not prevent resource reporting', t => {
  const {entries,location} = environment(t)
  location.origin = 'null'
  entries.navigation.push({name:'document',transferSize:0,encodedBodySize:0,decodedBodySize:0})
  assert.deepEqual(resourceStats(),{entries:0,transferBytes:0,largest:[]})

  entries.resource.push({name:'data:text/plain,private',transferSize:100},
    {name:'file:///private/My%20Weekend%20Trip.html?probe=42#view',transferSize:0,encodedBodySize:80,decodedBodySize:90})
  assert.deepEqual(resourceStats(),{
    entries:1,transferBytes:0,
    largest:[{file:'local file',transferBytes:0,encodedBytes:80,decodedBytes:90}]
  })
})

test('report resources retain public web filenames and sizes without URL details', t => {
  const {entries} = environment(t)
  entries.navigation.push(request('folder/?probe=42#view',100,90,240))
  entries.resource.push({name:'folder/private?probe=42#view'}, {name:'https://['},
    {name:'blob:https://game.test/private'}, request('folder/assets/game.js?probe=42',300,250,500),
    {...request('other.js',400,350,600),name:'https://elsewhere.test/other.js'})
  assert.deepEqual(resourceStats(),{
    entries:2,transferBytes:400,
    largest:[
      {file:'game.js',transferBytes:300,encodedBytes:250,decodedBytes:500},
      {file:'index.html',transferBytes:100,encodedBytes:90,decodedBytes:240}
    ]
  })
})
