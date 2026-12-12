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
  assert.doesNotMatch(page, /<(script|link) [^>]*(src|href)=/)
  assert.throws(() => portablePage(name => files[name] + (name.endsWith('.css') ? ' ' : '')), /Inconsistent build/)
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

// Run the exact emitted worker against a small in-memory CacheStorage. No
// skipWaiting implementation, so an attempt to displace live tabs fails here.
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
    clients: { claim() {} },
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
  return { emit, request }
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
  globalThis.window = {}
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
  navigator.serviceWorker = { register: async () => ({ installing: worker }) }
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
