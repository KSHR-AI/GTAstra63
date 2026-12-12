const max = { name: 'max', width: 1920, shadowSize: 2048, detailRadius: 50, detailShadows: true }
// Keep the nearest bay windows in full detail from the Russian Hill starting point.
const air = { name: 'air', width: 1280, shadowSize: 1024, detailRadius: 44, detailShadows: false }
const preferenceKey = 'astra.graphics'

export function referenceSettings(quality) {
  return quality === 'air'
    ? { width: 1280, height: 720, fps: 30, p95ms: 37, p99ms: 66.7 }
    : { width: 1920, height: 1080, fps: 60, p95ms: 20, p99ms: 33.3 }
}

export function selectGraphics(requested, saved, capture) {
  if (requested === 'air') return air
  if (requested === 'max') return max
  // A saved preference should never silently change a reference replay or video.
  return !capture && saved === 'air' ? air : max
}

export function pixelRatio(profile, width, height, dpr, replay) {
  if (replay && profile === max) return 1
  const limit = Math.min(replay ? 1 : dpr, 1.5, profile.width / width)
  return profile === air ? Math.min(limit, 800 / height) : limit
}

export function setupGraphics(scene, camera, renderer, params, replay) {
  const button = document.querySelector('#graphics')
  const capture = replay || params.has('tour')
  const fixed = replay && params.has('reference')
  let saved
  try { saved = localStorage.getItem(preferenceKey) } catch { /* Storage can be disabled. */ }

  function resize() {
    // Preserve the physical drawing buffer for a repeatable Mac comparison.
    // CSS fits the 16:9 result in a Retina tab of any size without stretching it.
    if (fixed) {
      const {width,height} = referenceSettings(scene.userData.graphics.name)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(1)
      renderer.setSize(width,height,false)
      Object.assign(renderer.domElement.style, {
        position:'fixed',inset:'0',margin:'auto',
        width:'min(100vw, 177.77778vh)',height:'min(56.25vw, 100vh)'
      })
      return
    }
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    const ratio = pixelRatio(scene.userData.graphics, innerWidth, innerHeight, devicePixelRatio, replay)
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth, innerHeight)
  }
  function apply(profile) {
    scene.userData.graphics = profile
    button.querySelector('b').textContent = profile === air ? 'Air' : 'Max'
    button.title = profile === air ? 'Switch to Max for sharper graphics' : 'Switch to Air for lower GPU use'
    resize()
  }
  apply(selectGraphics(params.get('quality'), saved, capture))
  window.addEventListener('resize', resize)
  // Keep a mouse click on the HUD from capturing the next jump or brake key.
  button.addEventListener('mousedown', event => {
    event.stopPropagation()
    event.preventDefault()
  })
  button.addEventListener('click', () => {
    const next = scene.userData.graphics === air ? max : air
    apply(next)
    try { localStorage.setItem(preferenceKey, next.name) } catch { /* Keep the session choice. */ }
    if (params.has('quality')) {
      const url = new URL(location.href)
      url.searchParams.set('quality', next.name)
      history.replaceState(history.state, '', url)
    }
  })
  return button
}
