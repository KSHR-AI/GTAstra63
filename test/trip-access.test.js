import test from 'node:test'
import assert from 'node:assert/strict'
import {tripAccess} from '../src/trip-access.js'
import {afterHoursKey as key,tripLabel} from '../src/saves.js'

function fixture(t){
  const calls=[],requests=[]
  const storage={raw:null,getItem(name){assert.equal(name,key);return this.raw}}
  const locks={
    request(name,options,callback){
      assert.equal(name,key)
      assert.deepEqual(options,{ifAvailable:true})
      requests.push(callback)
      return Promise.resolve()
    }
  }
  for(const [name,value] of Object.entries({localStorage:storage,navigator:{locks}})){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{
      if(descriptor)Object.defineProperty(globalThis,name,descriptor)
      else delete globalThis[name]
    })
  }
  const tab={active:true}
  function open(){return tripAccess(key,()=>tab.active)}
  const access=open()
  function save(to='A',gate=access){
    gate.run(storage.raw,guarded=>{
      storage.raw=to
      calls.push({to,guarded})
    },reason=>calls.push(reason))
  }
  return {access,open,save,tab,calls,storage,requests}
}

test('first creation and overwrite both recheck the exact value inside the lock',t=>{
  const {open,save,calls,requests,storage}=fixture(t)
  const other=open()
  for(const start of [null,'{"savedAt":7,"cash":120}']){
    storage.raw=start
    save('{"savedAt":7,"cash":188}')
    save('B',other)
    assert.equal(storage.raw,start)
    requests.shift()({})
    requests.shift()({})
    assert.equal(storage.raw,'{"savedAt":7,"cash":188}')
    assert.deepEqual(calls.shift(),{to:storage.raw,guarded:true})
    assert.match(calls.shift(),/changed/)
  }
})

test('busy save or read fails promptly, rejects repeat input and allows a fresh request',t=>{
  const {access,save,calls,requests}=fixture(t)
  save()
  save()
  access.run(null,()=>assert.fail('read during write'),assert.fail)
  assert.equal(requests.length,1)
  requests.shift()(null)
  assert.match(calls.shift(),/another tab/i)
  assert.equal(access.busy,false)
  save()
  requests.shift()({})
  assert.deepEqual(calls,[{to:'A',guarded:true}])
})

test('cancel, losing visibility and returning to a different pause invalidate a grant',t=>{
  const {access,save,tab,calls,requests,storage}=fixture(t)
  save()
  access.cancel()
  save('B')
  requests.shift()({})
  assert.equal(storage.raw,null)
  assert.ok(access.busy)
  tab.active=false
  requests.shift()({})
  assert.match(calls.shift(),/expired/)
  save('C')
  assert.equal(requests.length,0)
  tab.active=true
  assert.equal(storage.raw,null)
})

test('a timed-out callback cannot consume a later request or commit a stale load',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {access,save,calls,requests,storage}=fixture(t)
  save()
  t.mock.timers.tick(2001)
  assert.match(calls.shift(),/expired/)
  access.run(null,()=>assert.fail('late load'),reason=>calls.push(reason))
  storage.raw='a newer trip'
  requests.shift()({})
  requests.shift()({})
  assert.match(calls.shift(),/changed/)
  assert.equal(storage.raw,'a newer trip')
  assert.equal(access.busy,false)
})

test('denied storage or lock never retries unlocked, unsupported browser keeps local saves',async t=>{
  const {access,save,calls,storage}=fixture(t)
  for(const request of [()=>{throw Error('denied')},()=>Promise.reject(Error('denied'))]){
    navigator.locks.request=request
    save()
    await Promise.resolve()
    assert.match(calls.shift(),/unavailable/)
    assert.equal(storage.raw,null)
    assert.equal(access.busy,false)
  }
  navigator.locks=undefined
  save()
  assert.deepEqual(calls.shift(),{to:'A',guarded:false})
  storage.getItem=()=>{throw Error('disabled')}
  save('B')
  assert.match(calls.shift(),/unavailable/)
  assert.equal(storage.raw,'A')
})

test('save notices distinguish trips with the same wallet and district',()=>{
  const trip={city:{cash:168},player:{x:0,z:72},time:64.25,sky:{light:'night'}}
  assert.equal(tripLabel(trip),'$168 · Russian Hill · Night · 1m 4s played')
  assert.equal(tripLabel({...trip,time:0,sky:undefined}),'$168 · Russian Hill')
})
