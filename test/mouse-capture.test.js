import test from 'node:test'
import assert from 'node:assert/strict'
import {mouseCapture} from '../src/mouse-capture.js'

function fixture(){
  const doc=new EventTarget()
  const game={active:true,requests:0,resets:0,unlocks:0}
  const canvas={
    ownerDocument:doc,
    focus(options){assert.equal(options.preventScroll,true);doc.activeElement=this},
    addEventListener(type,handle){assert.equal(type,'pointerdown');this.down=handle},
    requestPointerLock(){game.requests++}
  }
  doc.exitPointerLock=()=>{doc.pointerLockElement=null}
  function change(element){
    doc.pointerLockElement=element
    doc.dispatchEvent(new Event('pointerlockchange'))
  }
  const mouse=mouseCapture(canvas,()=>game.active,()=>game.resets++,()=>game.unlocks++)
  function press(overrides){
    let consumed=false
    canvas.down({button:0,isTrusted:true,pointerType:'mouse',...overrides,preventDefault(){consumed=true}})
    return consumed
  }
  return {doc,canvas,game,mouse,change,press}
}

test('only the initial capture gesture suppresses the game mousedown and takes focus',()=>{
  const {game,mouse,canvas,doc,press,change}=fixture()
  assert.equal(mouse.hint,'Click')
  assert.ok(press())
  assert.equal(doc.activeElement,canvas)
  assert.equal(canvas.tabIndex,-1)
  assert.ok(press()) // still waiting for the browser
  assert.equal(game.requests,1)
  assert.equal(game.unlocks,1)
  assert.equal(mouse.locked,false)
  change(canvas)
  assert.equal(mouse.locked,true)
  assert.equal(mouse.hint,'Esc')
  assert.equal(press(),false)
  change(null)
  assert.equal(game.resets,1)
  assert.equal(mouse.locked,false)
  assert.equal(game.requests,1)
  assert.ok(press())
  assert.equal(game.requests,2)
})

test('other inputs, inactive views and foreign locks are left alone',()=>{
  const {doc,game,press,mouse,change}=fixture()
  for(const event of [{button:1},{button:2},{pointerType:'touch'},{pointerType:'pen'},
    {isTrusted:false},{ctrlKey:true},{metaKey:true},{altKey:true}])assert.equal(press(event),false)
  game.active=false
  assert.equal(press(),false)
  game.active=true
  const other={}
  change(other)
  assert.equal(press(),false)
  assert.equal(mouse.release(),false)
  assert.equal(doc.pointerLockElement,other)
  assert.equal(doc.activeElement,undefined)
  assert.equal(game.requests,0)
})

test('leaving play invalidates pending grants even if play resumes first',()=>{
  const {doc,canvas,game,mouse,change,press}=fixture()
  press()
  assert.ok(mouse.release())
  change(canvas)
  assert.equal(doc.pointerLockElement,null)
  press()
  game.active=false
  change(canvas)
  assert.equal(doc.pointerLockElement,null)
  game.active=true
  press()
  change(canvas)
  assert.ok(mouse.release())
  assert.equal(doc.pointerLockElement,null)
  assert.equal(mouse.release(),false)
})

test('unavailable, throwing, asynchronous and event-only denials leave drag available',async()=>{
  const {canvas,doc,mouse,press,change}=fixture()
  for(const request of [undefined,()=>{throw Error('denied')},()=>Promise.reject(Error('denied')),
    ()=>{doc.dispatchEvent(new Event('pointerlockerror'))}]){
    canvas.requestPointerLock=request
    assert.ok(press())
    await Promise.resolve()
    assert.equal(mouse.hint,'RMB')
    assert.equal(mouse.release(),false)
    assert.equal(press({button:2}),false)
  }
  canvas.requestPointerLock=()=>Promise.resolve()
  assert.ok(press())
  change(canvas)
  assert.ok(mouse.locked)
})
