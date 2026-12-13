const pack = {"version":"d4e3ddb5219cae8d","files":{"assets/after-hours-D6FZuUA4.mp3":"sha256-xMJl7N9W0QPMZLCipAVNoTHYNjH8LPstaLkKBUpWPz0=","assets/glass-D9PAZr5J.mp3":"sha256-a9J23RD9WWog/7cPTaHmmeuJG+Hacl4cHx1FBetNlnQ=","assets/headlands-CcJ-42L_.mp3":"sha256-/gxI+85QYDbFy80jcUmrOp1OaWzJuM8+dqXH8AU2Xe8=","assets/index-DYOXxnaB.js":"sha256-h8sjblkCH3A60OPoOpMDb0lXoRXpO17ab+Rwtzm/6UA=","assets/index-Dii2kOsH.css":"sha256-ZEVHRNkF7Vk0x8zEL4PEDw02ZsR1H0DhPtWNxreoiv4=","assets/last-ferry-J7cknlnY.mp3":"sha256-pBO8W9z/rxdKsPRbKJIq9DhsPb7GmMo7rsmwmS/bG/o=","index.html":"sha256-RUpp/m0LI2GF545JXuMJUQWdpyRyyI3eEsyCvwgPVRI="}}
// The build prepends the pack version and the integrity of each generated file.
const scope = self.registration.scope
const prefix = 'astra-6.3:' + scope + ':'
const cacheName = prefix + pack.version
const page = new URL('index.html', scope).href
const requests = Object.entries(pack.files).map(([path, integrity]) =>
  new Request(new URL(path, scope), { cache: 'no-cache', integrity }))
const urls = new Set(requests.map(request => request.url))

const cached = key => caches.match(key, { cacheName, ignoreVary: true })

// Use the fetch handler's exact lookup. Some stores acknowledge writes or
// enumerate keys even when the responses can't be retrieved.
async function verifyCache() {
  await Promise.all(requests.map(async ({ url }) => {
    const response = await cached(url)
    if (response?.status !== 200 || !response.body) throw Error('Offline response unavailable')
    // Unlike the hashed assets, the page URL is shared across builds.
    if (url === page && !(await response.text()).includes(`name="astra-build" content="${pack.version}"`)) {
      throw Error('Offline page version mismatch')
    }
  }))
}

async function fillCache() {
  const cache = await caches.open(cacheName)
  const stored = new Set((await cache.keys()).map(request => request.url))
  const missing = requests.filter(request => !stored.has(request.url))
  // addAll commits atomically. An interrupted transfer or a mismatched file
  // fails installation and leaves the active version serving its own pack.
  if (missing.length) await cache.addAll(missing)
  await verifyCache()
}

self.addEventListener('install', event => event.waitUntil(fillCache()))

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim().then(() => cleanUp()))
})

async function olderPacks() {
  return (await caches.keys()).filter(name => name.startsWith(prefix) &&
    name !== cacheName && /^[a-f0-9]{16}$/.test(name.slice(prefix.length)))
}

// A confirmed restart in one tab can leave other tabs running older scripts.
// Keep their lazy chunks until a launch with no other controlled windows.
async function cleanUp(current) {
  const older = await olderPacks()
  if (!older.length || self.registration.installing || self.registration.waiting) return
  const windows = await self.clients.matchAll({ type: 'window' })
  if (windows.some(client => client.id !== current?.id)) return
  // Never discard a previous pack after a delayed confirmation or eviction.
  try { await verifyCache() } catch { return }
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
  // New clients confirm a successful launch from both sides before retiring old assets.
  if (event.data?.confirmed === pack.version) {
    event.waitUntil(cleanUp(event.source))
    return
  }
  if (!event.ports[0]) return
  const reply = value => event.ports[0].postMessage(value)
  if (event.data === 'astra-version') return reply(pack.version)
  const from = event.data?.applyUpdateFrom
  if (from && from !== pack.version) {
    event.waitUntil(fillCache().then(() => self.skipWaiting()).then(() => reply(true), () => reply(false)))
  } else if (event.data === pack.version || event.data?.verify === pack.version) {
    const legacy = event.data === pack.version
    const repair = legacy || event.data.repair
    const check = repair ? fillCache() : verifyCache()
    event.waitUntil(check.then(() => {
      reply(legacy ? true : { version: pack.version, urls: [...urls] })
      if (legacy) return cleanUp(event.source)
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
  const lookup = current ? cached(key) : previousAsset(key)
  event.respondWith(lookup
    .catch(() => undefined)
    .then(response => response || fetch(request)))
})
