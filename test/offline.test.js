import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { build } from 'vite'
import config from '../vite.config.js'
import { BUILD_ID } from '../src/offline.js'
import { portablePage } from '../tools/portable.mjs'

test('portable release embeds the actual game and rejects mixed builds', async () => {
  const { output } = await build({ ...config, configFile: false, logLevel: 'silent',
    build: { ...config.build, write: false } })
  const files = Object.fromEntries(output.map(file => [file.fileName, file.code ?? file.source]))
  const page = portablePage(name => files[name])
  assert.match(page, /name="astra-portable"/)
  assert.match(page, /connect-src 'none'/)
  assert.match(page, /three\.js authors/)
  assert.match(page, /<script type="module">/)
  const linked = page.match(/<(?:script|link)\b[^>]*\b(?:src|href)=[^>]*>/gi)
  assert.equal(linked?.length, 1)
  assert.match(linked[0], /^<link rel="icon" href="data:image\/svg\+xml,%3Csvg [^"]*%3C\/svg%3E">$/)
  const songs=[...files['index.html'].matchAll(/<audio [^>]*src="\.\/(assets\/[\w-]+\.mp3)"/g)]
  assert.equal(songs.length,4)
  const playlist=files['index.html'].match(/<template id="radioTracks">([\s\S]*?)<\/template>/)[1]
  assert.equal(playlist.match(/<audio /g).length,3)
  assert.match(songs[0][1],/last-ferry-/)
  const data=[...page.matchAll(/<audio [^>]*src="data:audio\/mpeg;base64,([^"]+)"/g)]
  assert.equal(data.length,songs.length)
  for(const [i,[,name]] of songs.entries()){
    assert.ok(Buffer.from(data[i][1],'base64').equals(Buffer.from(files[name])))
  }
  for(const ext of ['.css','.mp3']){
    assert.throws(() => portablePage(name => name.endsWith(ext)?'corrupt':files[name]), /Inconsistent build/)
  }
})

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'astra-offline-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, 'index.html'), '<html><head></head><body><script type="module" src="/main.js"></script></body></html>')
  await writeFile(join(root, 'main.js'), "import './style.css'; window.onload = () => import('./lazy.js')")
  await writeFile(join(root, 'style.css'), 'body { color: gold }')
  return async text => {
    await writeFile(join(root, 'lazy.js'), `console.log('${text}')`)
    const { output } = await build({ ...config, root, configFile: false, logLevel: 'silent', build: { write: false } })
    return Object.fromEntries(output.map(file => [file.fileName, file.code ?? file.source]))
  }
}

test('portable release refuses to leave a lazy chunk online', async t => {
  const files = await (await fixture(t))('standalone')
  assert.throws(() => portablePage(name => files[name]), /Unpacked assets/)
})

// Run the exact emitted worker against a small in-memory CacheStorage.
function startWorker(files, scope, storage) {
  const listeners = {}
  const caches = {
    keys: async () => [...storage.keys()],
    delete: async name => storage.delete(name),
    match: async (url, { cacheName }) => storage.get(cacheName)?.get(url),
    async open(name) {
      if (!storage.has(name)) storage.set(name, new Map())
      const entries = storage.get(name)
      return {
        keys: async () => [...entries.keys()].map(url => ({ url })),
        async addAll(requests) {
          const batch = requests.map(({ url, integrity }) => {
            assert.ok(url.startsWith(scope))
            const file = files[url.slice(scope.length)]
            assert.equal(integrity, 'sha256-' + createHash('sha256').update(file).digest('base64'))
            return [url, file]
          })
          for (const [url, file] of batch) entries.set(url, file)
        },
      }
    },
  }
  const self = {
    registration: { scope },
    clients: { windows: [], async claim() {}, async matchAll() { return this.windows } },
    addEventListener: (type, listener) => { listeners[type] = listener },
  }
  runInNewContext(files['sw.js'], { self, caches, URL, Request, fetch: () => 'network' })
  function emit(type, event = {}) {
    let result
    const capture = promise => { result = promise }
    listeners[type]({ ...event, waitUntil: capture, respondWith: capture })
    return result
  }
  function request(path, mode = 'cors', method = 'GET') {
    return emit('fetch', { request: { url: new URL(path, scope).href, mode, method, headers: new Headers() } })
  }
  async function message(data, source) {
    let result
    await emit('message', { data, source, ports: [{ postMessage: value => { result = value } }] })
    return result
  }
  return { emit, request, message, self }
}

test('offline build caches lazy imports and serves only game navigations and exact assets', async t => {
  assert.equal(BUILD_ID, 'development')
  const compile = await fixture(t)
  const files = await compile('original')
  assert.deepEqual(await compile('original'), files)
  const html = files['index.html']
  assert.match(html, /src="\.\/assets\//)
  assert.match(html, /href="\.\/assets\//)
  const version = html.match(/name="astra-build" content="([a-f0-9]{16})"/)[1]
  const lazy = Object.keys(files).find(path => path.startsWith('assets/lazy-'))
  assert.ok(lazy)

  for (const scope of ['https://example.org/', 'https://example.org/arcade/astra/']) {
    const storage = new Map()
    const { emit, request } = startWorker(files, scope, storage)
    await emit('install')
    await emit('activate')
    for (const path of ['', '?quality=air', 'index.html?view=wharf']) {
      assert.equal(await request(path, 'navigate'), html)
    }
    for (const path of Object.keys(files).filter(path => path.startsWith('assets/'))) {
      assert.equal(await request(path), files[path])
    }
    for (const path of ['@vite/client', 'src/game.js', 'sw.js', lazy + '?t=123', 'https://elsewhere.org/' + lazy]) {
      assert.equal(request(path), undefined)
    }
    assert.equal(request('other/', 'navigate'), undefined)
    assert.equal(request(lazy, 'cors', 'POST'), undefined)

    const cache = [...storage.values()][0]
    cache.delete(scope + lazy)
    assert.equal(await request(lazy), 'network')
    let ready
    await emit('message', { data: version, ports: [{ postMessage: value => { ready = value } }] })
    assert.equal(ready, true)
    assert.equal(await request(lazy), files[lazy])
  }
})

test('a broken update leaves the original playable and activation cleans up only its own scope', async t => {
  const compile = await fixture(t)
  const first = await compile('original')
  const second = await compile('updated')
  const storage = new Map([['unrelated', new Map()]])
  const scope = 'https://example.org/'
  const original = startWorker(first, scope, storage)
  await original.emit('install')
  await original.emit('activate')
  await startWorker(first, scope + 'nested/', storage).emit('install')

  const upgrade = startWorker(second, scope, storage)
  const html = second['index.html']
  second['index.html'] = first['index.html']
  await assert.rejects(upgrade.emit('install'), { code: 'ERR_ASSERTION' })
  second['index.html'] = html
  assert.equal(await original.request('', 'navigate'), first['index.html'])
  await upgrade.emit('install')
  assert.equal(await original.request('', 'navigate'), first['index.html'])
  await upgrade.emit('activate')
  assert.equal(await upgrade.request('', 'navigate'), html)
  assert.equal(storage.size, 3)
  assert.ok(storage.has('unrelated'))
  assert.ok([...storage.keys()].some(name => name.includes(scope + 'nested/')))
})

test('offline status waits for activation and a confirmed pack, and installation errors stay optional', async t => {
  globalThis.navigator ??= {}
  globalThis.window = new EventTarget()
  window.setInterval = () => {}
  globalThis.document = { querySelector: selector => selector.includes('astra-build') ? { content: 'test-version' } : null }
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
    delete navigator.serviceWorker
  })
  const { registerOffline } = await import('../src/offline.js?status')
  assert.equal(await registerOffline(), 'unsupported')
  const worker = new EventTarget()
  worker.state = 'installing'
  navigator.serviceWorker = new EventTarget()
  navigator.serviceWorker.register = async () => Object.assign(new EventTarget(), { installing: worker })
  worker.postMessage = (version, [port]) => {
    port.postMessage(version === 'test-version')
    port.close()
  }
  const pending = registerOffline()
  assert.equal(window.astraOffline, 'installing')
  await new Promise(resolve => setImmediate(resolve))
  worker.state = 'activated'
  worker.dispatchEvent(new Event('statechange'))
  assert.equal(await pending, 'ready')
  assert.equal(window.astraOffline, 'ready')
  worker.state = 'redundant'
  assert.equal(await registerOffline(), 'failed')
  navigator.serviceWorker.register = async () => { throw new Error('storage blocked') }
  assert.equal(await registerOffline(), 'failed')
  document.querySelector = selector => selector.includes('astra-portable') ? { content: '1' } : null
  assert.equal(await registerOffline(), 'ready')
})

test('confirmed activation rechecks the waiting pack and retains lazy chunks for other tabs', async t => {
  const compile = await fixture(t)
  const first = await compile('original')
  const second = await compile('updated')
  const storage = new Map()
  const scope = 'https://example.org/'
  const original = startWorker(first, scope, storage)
  await original.emit('install')
  await original.emit('activate')
  const previous = await original.message('astra-version')
  const next = startWorker(second, scope, storage)
  let activations = 0
  next.self.skipWaiting = async () => { activations++ }
  await next.emit('install')
  const current = await next.message('astra-version')
  assert.notEqual(previous, current)
  assert.equal(activations, 0)

  const page = second['index.html']
  const waitingCache = [...storage.values()][1]
  waitingCache.delete(scope + 'index.html')
  second['index.html'] = 'interrupted'
  assert.equal(await next.message({ applyUpdateFrom: previous }), false)
  assert.equal(activations, 0)
  assert.equal(await original.request('', 'navigate'), first['index.html'])
  second['index.html'] = page
  assert.equal(await next.message({ applyUpdateFrom: previous }), true)
  assert.equal(activations, 1)

  const client = { id: 'restarted' }
  next.self.clients.windows = [client, { id: 'still-playing' }]
  await next.emit('activate')
  assert.equal(await next.message(current, client), true)
  assert.equal(await next.request('?quality=air', 'navigate'), page)
  const lazy = Object.keys(first).find(path => path.startsWith('assets/lazy-'))
  assert.ok(!second[lazy])
  assert.equal(await next.request(lazy), first[lazy])
  next.self.clients.windows = [client]
  await next.message(current, client)
  assert.equal(storage.size, 1)
})

test('background updates are offered after install and reload only on successful confirmation', { timeout: 3000 }, async t => {
  globalThis.navigator ??= {}
  globalThis.window = new EventTarget()
  window.setInterval = () => {}
  globalThis.document = { querySelector: selector => selector.includes('astra-build') ? { content: 'old' } : null }
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
    delete navigator.serviceWorker
  })
  const { registerOffline, applyUpdate } = await import('../src/offline.js?updates')
  let checks = 0, reloads = 0, complete = false
  window.location = { reload: () => { reloads++ } }
  navigator.serviceWorker = new EventTarget()
  const reg = new EventTarget()
  navigator.serviceWorker.register = async () => reg
  reg.update = async () => { checks++; throw new Error('offline') }
  function worker(version, state) {
    const result = new EventTarget()
    result.state = state
    result.postMessage = (query, [port]) => {
      const answer = query === 'astra-version' ? version : query?.applyUpdateFrom ? complete : version === query
      port.postMessage(answer)
      port.close()
    }
    return result
  }
  const active = reg.active = navigator.serviceWorker.controller = worker('old', 'activated')
  assert.equal(await registerOffline(), 'ready')
  window.dispatchEvent(new Event('focus'))
  assert.equal(checks, 2)
  assert.equal(await applyUpdate(), false)

  const next = reg.installing = worker('new', 'installing')
  reg.dispatchEvent(new Event('updatefound'))
  assert.equal(window.astraUpdateAvailable, false)
  const offered = new Promise(resolve => window.addEventListener('astra-update', e => resolve(e.detail), { once: true }))
  reg.installing = null
  reg.waiting = next
  next.state = 'installed'
  next.dispatchEvent(new Event('statechange'))
  assert.equal(await offered, true)
  assert.equal(await applyUpdate(), false)
  assert.equal(navigator.serviceWorker.controller, active)
  assert.equal(reloads, 0)

  // A different tab confirms first. This tab must remain live.
  complete = true
  reg.waiting = null
  next.state = 'activated'
  reg.active = navigator.serviceWorker.controller = next
  navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(window.astraUpdateAvailable, true)
  assert.equal(reloads, 0)
  assert.equal(await applyUpdate(), true)
  assert.equal(reloads, 1)

  // Simulate a further update. Confirmation must wait for this exact worker
  // to take control, even if the acknowledgement arrives first.
  const newest = reg.waiting = worker('newest', 'installed')
  const restart = applyUpdate()
  assert.equal(await applyUpdate(), false)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(reloads, 1)
  reg.waiting = null
  reg.active = navigator.serviceWorker.controller = newest
  newest.state = 'activated'
  newest.dispatchEvent(new Event('statechange'))
  assert.equal(await restart, true)
  assert.equal(reloads, 2)
})

test('the optional drive checker embeds its analysis and opens the adjacent game file',async()=>{
  const {macCheckPage}=await import('../tools/portable.mjs')
  const checker=await macCheckPage('0123456789abcdef')
  assert.ok(checker.includes('Build 0123456789abcdef'))
  for(const name of ['air','max']){
    assert.ok(checker.includes('Grand Theft Astra 6.3.html?replay=drive&amp;reference&amp;quality='+name))
  }
  assert.doesNotMatch(checker,/__SCRIPT__|__BUILD__|<script[^>]+src=/)
  await assert.rejects(macCheckPage('invalid'),/release ID/)
})
