export const BUILD_ID = globalThis.document?.querySelector('meta[name="astra-build"]')?.content || 'development'

let registration, applying = false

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
  navigator.serviceWorker.addEventListener('controllerchange', refreshAvailability)
  watchInstall()
  if (reg.active) check()
  window.addEventListener('online', check)
  window.addEventListener('focus', check)
  window.setInterval(check, 5 * 60 * 1000)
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

async function install() {
  if (BUILD_ID === 'development') return 'development'
  // The downloadable copy embeds the entire playable pack and never fetches a worker.
  if (document.querySelector('meta[name="astra-portable"]')) return 'ready'
  if (!navigator.serviceWorker) return 'unsupported'
  registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
  const worker = registration.active || registration.installing || registration.waiting
  watchUpdates(registration)
  await activated(worker)
  return await ask(worker, BUILD_ID) ? 'ready' : 'failed'
}

// Offline storage is optional. Never hold up the first playable frame.
export async function registerOffline() {
  window.astraUpdateAvailable = false
  window.astraOffline = 'installing'
  window.astraOffline = await install().catch(() => 'failed')
  return window.astraOffline
}
