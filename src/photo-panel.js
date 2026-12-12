import './photo-panel.css'

export function photoPanel(canvas, { close, reset, cycle, orbit, move, zoom, redraw, setDepth }) {
  const panel = document.createElement('dialog')
  panel.id = 'photo-panel'
  panel.setAttribute('aria-labelledby', 'photo-title')
  panel.setAttribute('aria-describedby', 'photo-help')
  panel.innerHTML = `
    <div class="photo-surface" tabindex="-1" autofocus>
      <div class="photo-thirds" hidden></div>
    </div>
    <div id="photo-help" hidden>Drag or use arrow keys to orbit. Shift-drag or use WASD to pan.
      Scroll or use plus and minus to zoom. C cycles camera angles. R resets the camera. Space saves a PNG. Escape exits.</div>
    <div class="photo-meter">
      <span id="photo-title">Photo mode</span>
      <span title="35 mm equivalent focal length"><b id="photo-focal"></b> mm</span>
      <span title="Distance to subject"><b id="photo-distance"></b> m</span>
    </div>
    <button id="photo-exit" type="button" aria-keyshortcuts="Escape">Exit<kbd aria-hidden="true">Esc</kbd></button>
    <output id="photo-limit"></output>
    <div class="photo-dock">
      <output id="photo-result" aria-live="polite"></output>
      <div class="photo-controls">
        <div class="photo-hints" aria-hidden="true">
          <span title="Or use arrow keys"><kbd>Drag</kbd>Orbit</span>
          <span title="Or Shift-drag"><kbd>WASD</kbd>Pan</span>
          <span title="Or use + and −"><kbd>Scroll</kbd>Zoom</span>
        </div>
        <div class="photo-compact" aria-hidden="true">
          Drag to orbit · <span>WASD to pan · Scroll to zoom</span><span>Pan or pinch with two fingers</span>
        </div>
        <button id="photo-shot" type="button" aria-keyshortcuts="C" aria-label="Cycle camera angles" title="Cycle camera angles">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 7V3h4m8 0h4v4m0 6v4h-4m-8 0H2v-4"/><circle cx="10" cy="10" r="3.4"/></svg>
          <span aria-live="polite">Angle</span><kbd aria-hidden="true">C</kbd>
        </button>
        <button id="photo-depth" type="button" aria-pressed="true" title="Soften the background" aria-label="Depth of field">
          <svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9.5"/><path d="m11 1.5 5.5 9.5m2.7-4.75-5.5 9.5m5.5 0h-11M11 20.5 5.5 11m-2.7 4.75 5.5-9.5m-5.5 0h11"/></svg><span>Depth</span>
        </button>
        <button id="photo-grid" type="button" aria-pressed="false" title="Show or hide the rule of thirds grid">
          <svg viewBox="0 0 18 18" aria-hidden="true"><path d="M6 1v16m6-16v16M1 6h16M1 12h16"/></svg>Grid
        </button>
        <button id="photo-reset" type="button" aria-keyshortcuts="R">Reset<kbd aria-hidden="true">R</kbd></button>
        <button id="photo-save" type="button" aria-keyshortcuts="Space">
          <svg viewBox="0 0 22 18" aria-hidden="true"><path d="M3 4h3l2-3h6l2 3h3q2 0 2 2v9q0 2-2 2H3q-2 0-2-2V6q0-2 2-2Z"/><circle cx="11" cy="10" r="4"/></svg>
          Save PNG<kbd aria-hidden="true">Space</kbd>
        </button>
      </div>
    </div>`
  document.body.append(panel)
  const find = selector => panel.querySelector(selector)
  const surface = find('.photo-surface'), thirds = find('.photo-thirds')
  const focal = find('#photo-focal'), distance = find('#photo-distance')
  const grid = find('#photo-grid'), limit = find('#photo-limit')
  const shot = find('#photo-shot'), angle = find('#photo-shot span')
  const save = find('#photo-save'), result = find('#photo-result')
  const pointers = new Map()
  let frame, clearTimer, pending

  function update(next) {
    frame = next
    const mm = String(Math.round(frame.focalLength)), metres = (frame.focus ?? frame.distance).toFixed(1)
    const name = frame.shot ?? 'Angle'
    if (angle.textContent !== name) {
      angle.textContent = name
      shot.setAttribute('aria-label', 'Cycle camera angles' + (frame.shot ? ', current angle ' + frame.shot : ''))
    }
    if (focal.textContent !== mm) focal.textContent = mm
    if (distance.textContent !== metres) distance.textContent = metres
    const message = frame.blocked ? 'Camera near an obstacle' : ''
    if (limit.textContent !== message) limit.textContent = message
  }

  function show(next) {
    update(next)
    if (panel.open) return
    document.body.classList.add('photographing')
    panel.showModal()
  }

  function hide() {
    pointers.clear()
    pending = null
    save.removeAttribute('aria-busy')
    surface.classList.remove('dragging')
    announce('')
    panel.close()
    document.body.classList.remove('photographing')
  }

  function announce(message) {
    clearTimeout(clearTimer)
    result.textContent = message
    if (message) clearTimer = setTimeout(() => { result.textContent = '' }, 5500)
  }

  function capture() {
    if (!panel.open || pending) return
    const request = pending = {}
    save.setAttribute('aria-busy', 'true')
    announce('Preparing photo…')
    function finish(blob) {
      // A requested download may finish after the player has resumed the game.
      // Avoid changing the controls of a later photo session in that case.
      const current = pending === request
      if (current) {
        pending = null
        save.removeAttribute('aria-busy')
      }
      try {
        if (!blob?.size) throw Error('Empty photo')
        const link = document.createElement('a')
        const url = URL.createObjectURL(blob)
        setTimeout(() => URL.revokeObjectURL(url), 30000)
        link.href = url
        link.download = 'Astra-San-Francisco-' + new Date().toISOString().replace(/[:.]/g, '-') + '.png'
        link.textContent = 'Download again'
        if (current) {
          announce('PNG ready')
          result.append(link)
        }
        link.click()
      } catch {
        if (current) announce('Could not save photo. Try again.')
      }
    }
    // WebGL can discard the drawing buffer at the next composite. Request the
    // PNG in the same task as redraw, directly from the game canvas.
    try {
      if (redraw() === false) return finish(null)
      canvas.toBlob(finish, 'image/png')
    } catch { finish(null) }
  }

  const depth = find('#photo-depth')
  let wide = true
  depth.onclick = () => {
    wide = !wide
    depth.setAttribute('aria-pressed', String(wide))
    setDepth(wide)
  }
  grid.onclick = () => {
    thirds.hidden = !thirds.hidden
    grid.setAttribute('aria-pressed', String(!thirds.hidden))
  }
  find('#photo-exit').onclick = () => close()
  find('#photo-reset').onclick = () => reset()
  shot.onclick = () => cycle()
  save.onclick = capture
  panel.oncancel = event => {
    event.preventDefault()
    close()
  }
  // Mouse clicks on a tool should leave Space assigned to the shutter.
  panel.onmousedown = event => {
    if (event.target.closest('button')) event.preventDefault()
  }
  panel.oncontextmenu = event => event.preventDefault()
  panel.addEventListener('wheel', event => {
    event.preventDefault()
    const unit = event.deltaMode === 1 ? 1/3 : event.deltaMode === 2 ? 1 : 1/100
    zoom(Math.max(-3, Math.min(3, -event.deltaY * unit)))
  }, { passive:false })

  surface.onpointerdown = event => {
    if (pointers.size >= 2) return
    surface.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, { x:event.clientX, y:event.clientY, pan:event.shiftKey || event.button !== 0 })
    surface.classList.add('dragging')
  }
  surface.onpointermove = event => {
    const point = pointers.get(event.pointerId)
    if (!point) return
    const dx = event.clientX - point.x, dy = point.y - event.clientY
    const other = pointers.size === 2 && [...pointers.values()].find(p => p !== point)
    if (other) {
      const before = Math.hypot(point.x - other.x, point.y - other.y)
      const after = Math.hypot(event.clientX - other.x, event.clientY - other.y)
      if (before > 5 && after > 5) zoom(Math.log(after / before) / .14)
    }
    point.x = event.clientX
    point.y = event.clientY
    if (other || point.pan || event.shiftKey) {
      // With two fingers the centre moves by half of each finger's delta.
      const scale = (frame.width ?? frame.distance * 36 / frame.focalLength) / surface.clientWidth / pointers.size
      move(dx * scale, dy * scale)
    } else {
      // At long focal lengths a small rotation covers more of the image.
      const scale = 3.5 / Math.min(900, surface.clientWidth) * Math.min(1, 40 / frame.focalLength)
      orbit(dx * scale, dy * scale)
    }
  }
  surface.onpointerup = surface.onpointercancel = surface.onlostpointercapture = event => {
    pointers.delete(event.pointerId)
    if (!pointers.size) surface.classList.remove('dragging')
  }
  return { show, update, hide, capture }
}
