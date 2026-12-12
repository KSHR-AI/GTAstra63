const max = { name: 'max', width: 1920, shadowSize: 2048, detailRadius: 50, detailShadows: true }
// Keep the nearest bay windows in full detail from the Russian Hill starting point.
const air = { name: 'air', width: 1280, shadowSize: 1024, detailRadius: 44, detailShadows: false }
const preferenceKey = 'astra.graphics'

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
  let saved
  try { saved = localStorage.getItem(preferenceKey) } catch { /* Storage can be disabled. */ }

  function resize() {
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
