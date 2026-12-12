export const BUILD_ID = globalThis.document?.querySelector('meta[name="astra-build"]')?.content || 'development'

function activated(worker) {
  return new Promise((resolve, reject) => {
    function check() {
      if (worker.state === 'activated') resolve()
      else if (worker.state === 'redundant') reject(new Error('Offline installation failed'))
      else return
      worker.removeEventListener('statechange', check)
    }
    worker.addEventListener('statechange', check)
    check()
  })
}

function checkPack(worker) {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel()
    const timeout = setTimeout(() => finish(false), 30000)
    function finish(ready) {
      clearTimeout(timeout)
      port1.close()
      resolve(ready)
    }
    port1.onmessage = event => finish(event.data)
    worker.postMessage(BUILD_ID, [port2])
  })
}

async function install() {
  if (BUILD_ID === 'development') return 'development'
  // The downloadable copy embeds the entire playable pack and never fetches a worker.
  if (document.querySelector('meta[name="astra-portable"]')) return 'ready'
  if (!navigator.serviceWorker) return 'unsupported'
  const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
  const worker = registration.active || registration.installing || registration.waiting
  await activated(worker)
  return await checkPack(worker) ? 'ready' : 'failed'
}

// Offline storage is optional. Never hold up the first playable frame.
export async function registerOffline() {
  window.astraOffline = 'installing'
  window.astraOffline = await install().catch(() => 'failed')
  return window.astraOffline
}
