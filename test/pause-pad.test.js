import test from 'node:test'
import assert from 'node:assert/strict'
import {createController} from '../src/settings.js'
import {neighbor,pausePad} from '../src/pause-pad.js'

function fixture(t){
  const pad={mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({}))}
  const doc={}
  for(const [key,value] of Object.entries({navigator:{getGamepads:()=>[pad]},document:doc})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key])
  }
  function item(x,y,width=90){
    return {matches:()=>false,clicks:0,click(){this.clicks++},focus(){doc.activeElement=this},scrollIntoView(){},
      getBoundingClientRect(){return {left:x,top:y,width,height:30}}}
  }
  const resume=item(0,0),save=item(0,40),load=item(100,40),volume=item(100,80)
  load.disabled=true
  const events=[]
  Object.assign(volume,{type:'range',value:5,stepUp(n){this.value+=n},dispatchEvent(e){events.push(e.type)}})
  const items=[resume,item(100,0,0),save,load,volume]
  const dialog={open:false,classList:{add(){},remove(){}},contains:n=>items.includes(n),querySelectorAll:()=>items}
  const menu={toggle(){
    dialog.open=!dialog.open
    if(dialog.open)resume.focus()
    controls.transition(dialog.open)
  },bind(code){assert.equal(code,'Escape');menu.assigning=false}}
  const controls=pausePad(dialog,menu),poll=createController()
  function press(...held){
    pad.buttons.forEach((b,i)=>{b.pressed=held.includes(i);b.value=Number(b.pressed)})
    return controls.read(poll())
  }
  press()
  press(9)
  press()
  return {press,pad,controls,doc,menu,dialog,save,load,resume,items,volume,events}
}

test('visible rows skip disabled and hidden controls and follow newly available choices',t=>{
  const {items,resume,save,load,volume}=fixture(t)
  items.push({matches:()=>true})
  assert.equal(neighbor(items,resume,1,0),resume)
  assert.equal(neighbor(items,resume,0,-1),volume)
  assert.equal(neighbor(items,save,1,0),save)
  load.disabled=false
  assert.equal(neighbor(items,save,-1,0),load)
  assert.equal(neighbor(items,volume,0,-1),load)
})

test('movement wins over confirm, held A activates once, left and right adjust the range',t=>{
  const {press,doc,save,resume,volume,events}=fixture(t)
  press(13,0)
  assert.equal(doc.activeElement,save)
  assert.equal(resume.clicks+save.clicks,0)
  press()
  press(0);press(0);press(0)
  assert.equal(save.clicks,1)
  press(13)
  press(14);press(14)
  assert.equal(volume.value,4)
  press(15)
  assert.equal(volume.value,5)
  assert.deepEqual(events,['input','change','input','change'])
})

test('a new pad or focus return must release A, Menu and directions before use',t=>{
  const {press,controls,dialog,doc,save}=fixture(t)
  press(13);press()
  controls.read(null)
  press(0,9,13);press(0)
  assert.ok(dialog.open)
  assert.equal(doc.activeElement,save)
  assert.equal(save.clicks,0)
  press()
  controls.reset()
  press(0)
  assert.equal(save.clicks,0)
  press();press(0)
  assert.equal(save.clicks,1)
})

test('cancel dismisses assignment first and a held exit chord cannot enter or drive',t=>{
  const {press,dialog,menu,pad,save}=fixture(t)
  press(13)
  menu.assigning=true
  press(1,0)
  assert.ok(dialog.open&&!menu.assigning)
  assert.equal(save.clicks,0)
  press()
  pad.axes[0]=1
  assert.equal(press(3,9),null)
  assert.ok(!dialog.open)
  assert.equal(press(3,9),null)
  assert.equal(press(7),null)
  assert.equal(press(),null)
  pad.axes[0]=0
  assert.ok(press())
  assert.ok(press(3).use)
})

test('a held confirm after reconnect or pad replacement returns to Keep saved trip',t=>{
  const {controls,doc,press,pad,dialog,menu,resume,save}=fixture(t)
  dialog.querySelector=id=>{assert.equal(id,'#keepSave');return resume}
  menu.confirming=true
  save.focus()
  controls.read(null)
  press(0)
  assert.equal(doc.activeElement,resume)
  assert.equal(resume.clicks+save.clicks,0)
  press()
  save.focus()
  pad.id='replacement'
  press(0)
  assert.equal(doc.activeElement,resume)
  assert.equal(resume.clicks+save.clicks,0)
  press()
  press(0)
  assert.equal(resume.clicks,1)
  assert.equal(save.clicks,0)
})
