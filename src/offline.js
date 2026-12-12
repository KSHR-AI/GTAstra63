export const BUILD_ID = globalThis.document?.querySelector('meta[name="astra-build"]')?.content || 'development'

let registration, applying = false
let display, revision = 0

function status(value) {
  window.astraOffline = value
  display?.(value)
  return value
}

function activated(worker) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(false), 30000)
    function finish(success) {
      clearTimeout(timeout)
      worker.removeEventListener('statechange', check)
      if (success) resolve()
      else reject(new Error('Offline installation failed'))
    }
    function check() {
      if (worker.state === 'activated') finish(true)
      else if (worker.state === 'redundant') finish(false)
    }
    worker.addEventListener('statechange', check)
    check()
  })
}

function ask(worker, message) {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel()
    const timeout = setTimeout(() => finish(false), 30000)
    function finish(reply) {
      clearTimeout(timeout)
      port1.close()
      resolve(reply)
    }
    port1.onmessage = event => finish(event.data)
    try { worker.postMessage(message, [port2]) } catch { finish(false) }
  })
}

const candidate = () => registration?.waiting || registration?.active

// A worker can see a successful write that another context cannot read.
// Confirm the same scoped pack from the page, without opening or repairing it.
async function readable(worker, repair) {
  const result = await ask(worker, { verify: BUILD_ID, repair })
  if (result?.version !== BUILD_ID || !Array.isArray(result.urls) ||
      !result.urls.includes(new URL('index.html', registration.scope).href)) return false
  const cacheName = 'astra-6.3:' + registration.scope + ':' + BUILD_ID
  const responses = await Promise.all(result.urls.map(url => caches.match(url, { cacheName, ignoreVary: true })))
  return responses.every(response => response?.status === 200 && response.body)
}

async function verify(repair) {
  const id = ++revision
  const worker = registration.active
  if (!repair) status('checking')
  const ready = worker && worker === navigator.serviceWorker.controller &&
    await readable(worker, repair).catch(() => false)
  if (id !== revision) return window.astraOffline
  if (!ready || worker !== registration.active || worker !== navigator.serviceWorker.controller) return status('failed')
  if (repair) worker.postMessage({ confirmed: BUILD_ID })
  return status('ready')
}

export function refreshOffline() {
  if (registration && window.astraOffline !== 'installing') return verify(false)
}

// Another tab may have activated the update already. Its controllerchange
// should refresh our menu without interrupting this player's game.
async function refreshAvailability() {
  const target = candidate()
  const version = target && await ask(target, 'astra-version')
  if (target !== candidate()) return
  const available = typeof version === 'string' && version !== BUILD_ID
  if (available === window.astraUpdateAvailable) return
  window.astraUpdateAvailable = available
  window.dispatchEvent(new CustomEvent('astra-update', { detail: available }))
}

function watchUpdates(reg) {
  function watchInstall() {
    reg.installing?.addEventListener('statechange', refreshAvailability)
    refreshAvailability()
  }
  function check() {
    if (!document.hidden && navigator.onLine !== false && !reg.installing && !reg.waiting) {
      reg.update().catch(() => {}) // A failed network check leaves the active pack intact.
    }
  }
  reg.addEventListener('updatefound', watchInstall)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    refreshOffline()
    refreshAvailability()
  })
  watchInstall()
  if (reg.active) check()
  function refresh() {
    if (!document.hidden) refreshOffline()
    check()
  }
  window.addEventListener('offline', refreshOffline)
  window.addEventListener('online', refresh)
  window.addEventListener('focus', refresh)
  window.addEventListener('pageshow', event => { if (event.persisted) refreshOffline() })
  window.setInterval(refresh, 5 * 60 * 1000)
}

// Called only after this tab's player has confirmed a restart.
export async function applyUpdate() {
  const target = candidate()
  if (!target || !window.astraUpdateAvailable || applying) return false
  applying = true
  try {
    if (!await ask(target, { applyUpdateFrom: BUILD_ID })) return false
    await activated(target)
    if (navigator.serviceWorker.controller !== target) return false
    window.location.reload()
    return true
  } catch {
    return false
  } finally {
    applying = false
  }
}

// Offline storage is optional. Never hold up the first playable frame.
export async function registerOffline(onStatus) {
  display = onStatus
  window.astraUpdateAvailable = false
  if (BUILD_ID === 'development') return status('development')
  // The downloadable copy embeds the entire playable pack and never fetches a worker.
  if (document.querySelector('meta[name="astra-portable"]')) return status('ready')
  status('installing')
  try {
    if (!navigator.serviceWorker) return status('unsupported')
    registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    const worker = registration.active || registration.installing || registration.waiting
    watchUpdates(registration)
    await activated(worker)
    return await verify(true)
  } catch {
    return status('failed')
  }
}
