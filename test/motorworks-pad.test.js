import test from 'node:test'
import assert from 'node:assert/strict'
import {createController} from '../src/settings.js'
import {deskPad} from '../src/motorworks-pad.js'

function simulate(t,connected=true){
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  const pad={mapping:'standard',axes:[],buttons:Array.from({length:17},()=>({pressed:false}))}
  let present=connected
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[present?pad:null]}})
  t.after(()=>original?Object.defineProperty(globalThis,'navigator',original):delete globalThis.navigator)
  const poll=createController(),command=deskPad(!!poll())
  return (count,...buttons)=>{
    present=!buttons.includes('lost')
    pad.buttons.forEach((button,i)=>button.pressed=buttons.includes(i))
    return Array.from({length:count},()=>command(poll())).filter(Boolean)
  }
}

for(const [button,action] of [[0,'ok'],[1,'back'],[9,'back']]){
  test('desk waits for release after reconnect with button '+button+' held',t=>{
    const sample=simulate(t)
    assert.deepEqual(sample(3,13),['down'])
    assert.deepEqual(sample(4,'lost'),[])
    assert.deepEqual(sample(5,button),[])
    assert.deepEqual(sample(1),[])
    assert.deepEqual(sample(6,button),[action])
  })
}

test('a new pad cannot confirm or cancel while the other button is still held',t=>{
  const sample=simulate(t,false)
  assert.deepEqual(sample(3,0),[])
  assert.deepEqual(sample(3,0,1),[])
  assert.deepEqual(sample(3,1),[])
  assert.deepEqual(sample(2,1,0),[])
  assert.deepEqual(sample(3,'lost'),[])
  assert.deepEqual(sample(1),[])
  assert.deepEqual(sample(3,0),['ok'])
  assert.deepEqual(sample(3,'lost'),[])
  assert.deepEqual(sample(2,1),[])
  assert.deepEqual(sample(1),[])
  assert.deepEqual(sample(1,1),['back'])
})
