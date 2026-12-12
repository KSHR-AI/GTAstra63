import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { build } from 'vite'

// Exercise the packaged panel without a display or a WebGL context.
const [bundle] = await build({
  configFile:false, logLevel:'error', publicDir:false,
  build:{write:false,lib:{name:'PhotoPanel',entry:'src/photo-panel.js',formats:['iife']}}
})
const script = bundle.output.find(file => file.type === 'chunk').code
function harness() {
  const events = [], downloads = [], tasks = []
  const controls = new Map()
  function element() {
    const classes = new Set()
    return {
      attributes:{}, hidden:false, textContent:'', clientWidth:800,
      setAttribute(name,value) { this.attributes[name] = value },
      removeAttribute(name) { delete this.attributes[name] },
      classList:{add:name=>classes.add(name), remove:name=>classes.delete(name), contains:name=>classes.has(name)},
      addEventListener(type,callback) { this['on'+type] = callback },
      setPointerCapture(){}, append(){}, click() { downloads.push(this) }
    }
  }
  function find(selector) {
    if (!controls.has(selector)) controls.set(selector,element())
    return controls.get(selector)
  }
  find('.photo-thirds').hidden = true
  const dialog = Object.assign(element(),{
    querySelector:find, showModal(){ this.open=true },close(){ this.open=false }
  })
  const body = element()
  const context = {
    document:{body,createElement:name=>name==='dialog' ? dialog : element()},
    URL:{createObjectURL:blob=>'blob:'+blob.size,revokeObjectURL(){}},
    setTimeout(){},clearTimeout(){}
  }
  runInNewContext(script,context)
  const canvas = {toBlob(callback,type) { events.push(type); tasks.push(callback) }}
  const actions = {
    setDepth:value=>events.push(value),
    redraw:()=>events.push('render'), orbit:(x,y)=>events.push(['orbit',x,y]),
    move:(x,y)=>events.push(['move',x,y]), zoom:n=>events.push(['zoom',n]),
    close:()=>events.push('close'), reset:()=>events.push('reset'), cycle:()=>events.push('angle')
  }
  const frame = {distance:4.08, width:8, focalLength:34.98, blocked:false}
  const create = () => context.PhotoPanel.photoPanel(canvas,actions)
  return {body,dialog,find,create,actions,canvas,events,downloads,tasks,frame}
}

test('photo controls preserve an already hidden HUD and report lens and obstruction changes', () => {
  const {body,dialog,find,create,events,frame} = harness()
  body.classList.add('clean')
  const panel = create()
  panel.show(frame)
  assert.ok(dialog.open && body.classList.contains('photographing'))
  assert.equal(find('#photo-focal').textContent,'35')
  assert.equal(find('#photo-distance').textContent,'4.1')
  find('#photo-shot').onclick()
  assert.equal(events.shift(),'angle')
  panel.update({...frame,shot:'Front wheel',focus:2.26})
  assert.equal(find('#photo-distance').textContent,'2.3')
  assert.match(find('#photo-shot').attributes['aria-label'],/Front wheel/)
  assert.equal(find('#photo-shot span').textContent,'Front wheel')
  panel.update({...frame,blocked:true})
  assert.equal(find('#photo-shot span').textContent,'Angle')
  assert.match(find('#photo-limit').textContent,/obstacle/)
  find('#photo-depth').onclick()
  assert.equal(events.shift(),false)
  assert.equal(find('#photo-depth').attributes['aria-pressed'],'false')
  find('#photo-grid').onclick()
  assert.equal(find('#photo-grid').attributes['aria-pressed'],'true')
  assert.equal(find('.photo-thirds').hidden,false)
  find('#photo-reset').onclick()
  find('#photo-exit').onclick()
  assert.deepEqual(events,['reset','close'])
  panel.hide()
  assert.ok(!dialog.open && !body.classList.contains('photographing'))
  assert.ok(body.classList.contains('clean'))
})

test('the shutter redraws before PNG encoding and ignores repeated presses until the photo is ready', () => {
  const {frame,find,create,events,tasks,downloads} = harness()
  const panel = create()
  panel.capture()
  assert.deepEqual(events,[])
  panel.show(frame)
  find('#photo-save').onclick()
  panel.capture()
  assert.deepEqual(events,['render','image/png'])
  tasks.shift()({size:18})
  assert.equal(downloads[0].href,'blob:18')
  assert.match(downloads[0].download,/^Astra-.+\.png$/)
  assert.match(find('#photo-result').textContent,/ready/)
  panel.capture()
  panel.hide()
  panel.show(frame)
  panel.capture()
  tasks.shift()({size:22})
  assert.equal(downloads.length,2)
  assert.equal(find('#photo-save').attributes['aria-busy'],'true')
  tasks.shift()(null)
  assert.match(find('#photo-result').textContent,/Could not/)
  assert.equal(find('#photo-save').attributes['aria-busy'],undefined)
})

test('a context loss or blocked export leaves the shutter usable', () => {
  const {frame,actions,canvas,create,find,downloads,tasks} = harness()
  let lost = true
  actions.redraw = () => !lost
  const panel = create()
  panel.show(frame)
  panel.capture()
  assert.equal(tasks.length,0)
  assert.match(find('#photo-result').textContent,/Could not/)
  lost = false
  canvas.toBlob = () => { throw Error('security error') }
  panel.capture()
  assert.match(find('#photo-result').textContent,/Could not/)
  canvas.toBlob = done => done({size:10})
  panel.capture()
  assert.equal(downloads.length,1)
})

test('orbit up, pan in metres, pinch, wheel and pointer cancellation', () => {
  const {frame,dialog,find,create,events} = harness()
  const panel = create()
  panel.show(frame)
  const surface = find('.photo-surface')
  const point = (pointerId,clientX,clientY) => ({pointerId,clientX,clientY,button:0})
  surface.onpointerdown(point(1,100,100))
  surface.onpointermove(point(1,110,90))
  const [action,x,y] = events.shift()
  assert.equal(action,'orbit')
  assert.ok(x>0 && y===x)
  panel.update({...frame,focalLength:80})
  surface.onpointermove(point(1,120,80))
  assert.deepEqual(events.shift(),['orbit',x/2,y/2])
  surface.onpointercancel(point(1))
  surface.onpointermove(point(1,150,100))
  assert.equal(events.length,0)
  surface.onpointerdown({...point(1,100,100),shiftKey:true})
  surface.onpointermove(point(1,200,50))
  assert.deepEqual(events.shift(),['move',1,.5])
  surface.onpointerdown(point(2,300,50))
  surface.onpointermove(point(2,320,50))
  assert.deepEqual(events.shift(),['zoom',Math.log(1.2)/.14])
  assert.deepEqual(events.shift(),['move',.1,0])
  dialog.onwheel({deltaY:-100,deltaMode:0,preventDefault(){}})
  assert.deepEqual(events.shift(),['zoom',1])
  dialog.onwheel({deltaY:25,deltaMode:0,preventDefault(){}})
  assert.deepEqual(events.shift(),['zoom',-.25])
})
