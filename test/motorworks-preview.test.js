import test from 'node:test'
import assert from 'node:assert/strict'
import {previewFrame,previewFov} from '../src/motorworks-preview.js'

test('the paused work order redraws once per buffer change, never for idle frames',()=>{
  const doc=new EventTarget(),canvas={ownerDocument:doc}
  let mutation
  doc.defaultView=new EventTarget()
  doc.defaultView.MutationObserver=class {
    constructor(fn){mutation=fn}
    observe(target,options){
      assert.equal(target,canvas)
      assert.deepEqual(options.attributeFilter,['width','height'])
    }
    disconnect(){mutation=null}
  }
  const frame=previewFrame(canvas)
  function check(){
    assert.equal(frame.consume(),true)
    for(let i=0;i<100;i++)assert.equal(frame.consume(),false)
  }
  check()
  doc.defaultView.dispatchEvent(new Event('resize'))
  check()
  doc.dispatchEvent(new Event('fullscreenchange'))
  check()
  mutation()
  check()
  // Even setting the same buffer size clears a WebGL canvas.
  mutation()
  mutation()
  frame.invalidate()
  check()
  frame.close()
  assert.equal(mutation,null)
  doc.defaultView.dispatchEvent(new Event('resize'))
  doc.dispatchEvent(new Event('fullscreenchange'))
  assert.equal(frame.consume(),false)
})

test('keep the baseline lens but leave room for both bumpers beside narrow orders',()=>{
  const fov=previewFov(6.2,1280,720,365)
  assert.equal(fov,42)
  for(const [w,h,panel] of [[1160,700,365],[800,450,330]]){
    assert.ok(previewFov(6.2,w,h,panel)>fov)
  }
})
