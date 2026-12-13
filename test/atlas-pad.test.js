import test from 'node:test'
import assert from 'node:assert/strict'
import {createController} from '../src/settings.js'
import {atlasPad} from '../src/atlas-pad.js'

function fixture(t){
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  let pad
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[pad]}})
  t.after(()=>original?Object.defineProperty(globalThis,'navigator',original):delete globalThis.navigator)
  const poll=createController(),actions=[],devices=[]
  const read=atlasPad(input=>{
    for(const name of ['jump','cancel','map','pause','local','up','down','left','right']){
      if(input[name])actions.push(name)
    }
  },connected=>devices.push(connected))
  function sample(id,...held){
    // Browsers can return a new snapshot of the same controller each frame.
    pad=id&&{id,index:0,mapping:'standard',axes:[],buttons:Array.from({length:17},(_,i)=>({pressed:held.includes(i)}))}
    read(poll())
  }
  sample('first')
  sample('first',13)
  sample('first')
  assert.deepEqual(actions,['down'])
  actions.length=0
  return {sample,actions,devices}
}

for(const [button,action] of [[0,'jump'],[1,'cancel'],[8,'map'],[9,'pause'],[11,'local'],[13,'down'],[14,'left']]){
  test('map preserves preview on reconnect with held '+action,t=>{
    const {sample,actions,devices}=fixture(t)
    sample(null)
    sample(null)
    sample('first',button)
    sample('first',button)
    sample('first',button,12)
    assert.deepEqual(actions,[])
    assert.deepEqual(devices,[true,false,true])
    sample('first')
    sample('first',button)
    sample('first',button)
    assert.deepEqual(actions,[action])
  })
}

test('same-slot replacement must release the whole chord before changing layers or confirming',t=>{
  const {sample,actions}=fixture(t)
  sample('second',0,15)
  sample('second',15)
  sample('second',15,0)
  assert.deepEqual(actions,[])
  sample('second')
  sample('second',15)
  sample('second')
  sample('second',0)
  assert.deepEqual(actions,['right','jump'])
})
