import { cameraTitles } from './camera-path.js'
import {measureSlide} from './slide-drive.js'

const titles = { ...cameraTitles, live:'Live recording', corner:'Corner loop', wharf:'Wharf round trip', drive:'Hill drive', slide:'Handbrake turn' }

// All data stays in this tab until the player explicitly downloads a local file.
function download(report) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report)], {type: 'application/json'}))
  const weather = report.weather === 'clear' ? '' : '-'+report.weather
  const light = ['night','noon','sunset','cycle'].includes(report.light) ? '-'+report.light : ''
  const run = report.loopCount ? '-x'+report.loopCount : report.startup ? '-startup-'+report.startup.cache : ''
  const revision = report.handlingRevision ? '-v'+report.handlingRevision : ''
  link.download = `astra-${report.route}${revision}-${report.quality}${weather}${light}${run}-${report.started.replace(/[:.]/g, '-')}.json`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

export function createPanel(route, seconds, loopCount) {
  const timer = document.createElement('div')
  timer.id = 'astra-progress'
  timer.style.cssText = 'position:fixed;top:var(--pad);left:50%;transform:translateX(-50%);background:#111823dc;border-radius:7px;padding:8px 12px;pointer-events:none;font-variant-numeric:tabular-nums'
  if (!cameraTitles[route]) document.body.append(timer)
  const title = loopCount ? `Wharf × ${loopCount}` : titles[route]
  return {
    progress(elapsed) { timer.textContent = `${title} · ${elapsed} / ${seconds} s` },
    finish(report) {
      timer.remove()
      const dialog = document.createElement('dialog')
      dialog.id = 'astra-report'
      dialog.setAttribute('aria-labelledby', 'astra-title')
      dialog.innerHTML = `
        <style>
          #astra-report{margin:auto;padding:24px;width:min(460px,94vw);max-height:92vh;overflow:auto;box-shadow:0 16px 48px #08152450;border:1px solid #ffffff30;border-radius:12px;background:#111823f7;color:white;font:500 14px/1.5 Arial;text-shadow:none}
          #astra-report h2{font:bold italic 26px Arial}
          #astra-report p{margin:10px 0}
          #astra-report output{display:block;color:var(--accent)}
          #astra-report fieldset{display:grid;gap:10px;border:none;margin:16px 0;padding:0;grid-template-columns:1fr 1fr;min-width:0}
          #astra-report legend{padding:0 0 6px;font-weight:700}
          @media(max-width:420px){#astra-report fieldset{grid-template-columns:1fr}#astra-report button{display:block;margin:0 0 12px;width:100%;text-align:center}}
          #astra-report label{font-size:13px;color:#d5e0ec;min-width:0}
          #astra-report input{display:block;user-select:text;color:white;padding:8px;background:#ffffff0d;border:1px solid #ffffff55;border-radius:4px;width:100%;margin-top:3px}
          #astra-report input::placeholder{color:#9fb0c2}
          #astra-report button,#astra-report a{font:600 14px Arial;cursor:pointer;color:white}
          #astra-report a{margin-left:16px;white-space:nowrap}
          #astra-report button{border:none;background:var(--accent);color:#111823;border-radius:6px;padding:11px 14px}
        </style>
        <h2 id="astra-title"></h2><p></p><output></output>
        <fieldset>
          <legend>Device details</legend>
          <label>Model, chip and RAM<input name="machine" placeholder="MacBook Air M5 32 GB" autocomplete="off"></label>
          <label>Display and refresh rate<input name="display" placeholder="Built-in, 60 Hz" autocomplete="off"></label>
          <label>Power source and mode<input name="power" placeholder="AC adapter, normal mode" autocomplete="off"></label>
          <label>macOS and browser versions<input name="software" placeholder="Exact versions" autocomplete="off"></label>
          <label style="grid-column:1/-1">Run notes (optional)<input name="notes" placeholder="Launch conditions or defects" autocomplete="off"></label>
        </fieldset>
        <p>Fill all four device fields for reference grading. You can download diagnostic runs with blank fields.</p>
        <p>JSON downloads locally. It includes your text as entered, browser and graphics device details, run timestamps, timing and gameplay traces. Avoid names, serial numbers or other private details. Review the file before sharing.</p>
        <button id="astra-export">Download JSON</button><a href="">Repeat</a><a id="astra-roam">Free roam</a>`
      const { quality, width, height, medianFps, p95ms, p99ms, smoke, accelerated, warnings, sustained } = report
      dialog.querySelector('h2').textContent = `${title} · ${seconds} s`
      dialog.querySelector('#astra-roam').href = '?quality='+encodeURIComponent(quality)
      const timing = accelerated || smoke || !medianFps ? 'Functional check only' :
        `Median ${medianFps.toFixed(1)} callbacks/s · p95 ${p95ms.toFixed(1)} ms · p99 ${p99ms.toFixed(1)} ms`
      const summary = dialog.querySelector('p')
      const { weather, light } = report
      if (quality === 'max') dialog.querySelector('[name="machine"]').placeholder = 'MacBook Pro M5 Max 32 GB'
      summary.append(`${quality.toUpperCase()} · ${width} × ${height} · ${weather} · ${light}`, document.createElement('br'), timing)
      if (report.handlingRevision) summary.append(' · Handling v'+report.handlingRevision)
      if (report.type === 'camera') {
        summary.append(document.createElement('br'), 'Camera comparison · Diagnostic only')
      } else if (route === 'slide') {
        const slide=measureSlide(report.poses)
        summary.append(document.createElement('br'),'Chestnut Street · Diagnostic only')
        if(slide){
          const recovery=slide.recoveryMs===null?'Grip did not return':slide.recoveryMs+' ms to regain grip'
          summary.append(document.createElement('br'),slide.peakSlipDeg.toFixed(1)+'° peak slip · '+recovery)
        }
      } else if (route === 'wharf') {
        summary.append(document.createElement('br'), 'Vehicle change · Diagnostic only')
      } else if (weather !== 'clear' || light !== 'afternoon') {
        summary.append(document.createElement('br'), 'Diagnostic only')
      }
      if (report.renderProfile) {
        const {gpu,memory} = report.renderProfile
        const storage = (memory.peak.totalBytes/1048576).toFixed(1)
        const timer = gpu.supported ? 'GPU timer available' : 'GPU timer unavailable'
        summary.append(document.createElement('br'), 'Tracked peak storage · '+storage+' MiB · '+timer)
      }
      if (report.startup) {
        const { firstFrameMs, firstInputMs, loops } = report.startup
        const add = text => summary.append(document.createElement('br'), text)
        if (firstFrameMs != null) add(`First callback after draw · ${(firstFrameMs/1000).toFixed(2)} s`)
        if (firstInputMs != null) add(`First input · ${(firstInputMs/1000).toFixed(2)} s`)
        if (loops.length && loops[0].glBytes != null && loops.at(-1).glBytes != null) {
          const mib = loop => (loop.glBytes/1048576).toFixed(1)
          add(`Tracked storage, trips 1–${loops.length} · ${mib(loops[0])} → ${mib(loops.at(-1))} MiB`)
        }
      }
      if (sustained) summary.append(document.createElement('br'),
        `Warmed and final medians · ${sustained.warmed.medianMs.toFixed(1)} ms → ${sustained.final.medianMs.toFixed(1)} ms`)
      dialog.querySelector('output').textContent = warnings.join(' · ')
      dialog.querySelector('button').onclick = () => download(report)
      report.notes = {}
      for (const input of dialog.querySelectorAll('input')) {
        input.maxLength = 256
        input.oninput = () => { report.notes[input.name] = input.value }
      }
      for (const type of ['keydown', 'keyup', 'mousedown', 'mouseup', 'mousemove']) {
        dialog.addEventListener(type, event => event.stopPropagation())
      }
      dialog.oncancel = e => e.preventDefault()
      document.body.append(dialog)
      dialog.showModal()
    }
  }
}
