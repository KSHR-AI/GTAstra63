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

// Let the browser wait for all tabs on the old build to close before cleanup.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim()
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)))
  })())
})

// The browser can evict cache entries between visits. Recheck the entire
// pack on startup so a missing lazy chunk is repaired even before first use.
self.addEventListener('message', event => {
  if (event.data !== pack.version || !event.ports[0]) return
  const reply = ready => event.ports[0].postMessage(ready)
  event.waitUntil(fillCache().then(() => reply(true), () => reply(false)))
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
  } else if (!urls.has(key) || key === page) return

  event.respondWith(caches.match(key, { cacheName, ignoreVary: true })
    .catch(() => undefined)
    .then(response => response || fetch(request)))
})
