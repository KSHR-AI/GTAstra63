// The build prepends the pack version and the integrity of each generated file.
const scope = self.registration.scope
const prefix = 'astra-6.3:' + scope + ':'
const cacheName = prefix + pack.version
const page = new URL('index.html', scope).href
const requests = Object.entries(pack.files).map(([path, integrity]) =>
  new Request(new URL(path, scope), { cache: 'no-cache', integrity }))
const urls = new Set(requests.map(request => request.url))

async function fillCache() {
  const cache = await caches.open(cacheName)
  const stored = new Set((await cache.keys()).map(request => request.url))
  const missing = requests.filter(request => !stored.has(request.url))
  // addAll commits atomically. An interrupted transfer or a mismatched file
  // fails installation and leaves the active version serving its own pack.
  if (missing.length) await cache.addAll(missing)
}

self.addEventListener('install', event => event.waitUntil(fillCache()))

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim().then(() => cleanUp()))
})

async function olderPacks() {
  return (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName)
}

// A confirmed restart in one tab can leave other tabs running older scripts.
// Keep their lazy chunks until a launch with no other controlled windows.
async function cleanUp(current) {
  const older = await olderPacks()
  if (!older.length || self.registration.installing || self.registration.waiting) return
  const windows = await self.clients.matchAll({ type: 'window' })
  if (windows.some(client => client.id !== current?.id)) return
  await Promise.all(older.map(name => caches.delete(name)))
}

async function previousAsset(key) {
  for (const name of await olderPacks()) {
    const response = await caches.match(key, { cacheName: name, ignoreVary: true })
    if (response) return response
  }
}

// Check the entire pack at startup and again before an explicit switch. If
// storage was evicted and the download fails, leave the current worker active.
self.addEventListener('message', event => {
  if (!event.ports[0]) return
  const reply = value => event.ports[0].postMessage(value)
  if (event.data === 'astra-version') return reply(pack.version)
  const from = event.data?.applyUpdateFrom
  if (from && from !== pack.version) {
    event.waitUntil(fillCache().then(() => self.skipWaiting()).then(() => reply(true), () => reply(false)))
  } else if (event.data === pack.version) {
    event.waitUntil(fillCache().then(() => {
      reply(true)
      return cleanUp(event.source)
    }, () => reply(false)))
  } else reply(false)
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || request.headers.has('range')) return
  let key = request.url
  if (request.mode === 'navigate') {
    const url = new URL(request.url)
    url.search = ''
    url.hash = ''
    if (url.href !== scope && url.href !== page) return
    key = page
  } else if (key === page) return

  const current = urls.has(key)
  if (!current && !(key.startsWith(scope + 'assets/') && /-[\w-]{8}\.\w+$/.test(key))) return
  const lookup = current ? caches.match(key, { cacheName, ignoreVary: true }) : previousAsset(key)
  event.respondWith(lookup
    .catch(() => undefined)
    .then(response => response || fetch(request)))
})
