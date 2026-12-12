import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {clockRate} from '../src/city-time.js'
import {setupDaylight,night} from '../src/daylight.js'
import {setupWeather} from '../src/weather.js'
import {skyPanel} from '../src/sky-panel.js'
import {loadSave,snapshot,validSave,writeSave} from '../src/saves.js'

function create(query=''){
  const params=new URLSearchParams(query)
  const light=setupDaylight(params,true),weather=setupWeather(new Scene(),params,true)
  const panel=skyPanel(light,weather,params,true)
  const tick=seconds=>{
    light.step(seconds,clockRate.value)
    weather.step(seconds,weather.time.value+seconds,clockRate.value)
  }
  return {light,weather,panel,tick}
}

const game={
  cars:[{p:{x:2,z:77},a:0,auto:0}],player:{position:{x:-1,z:74}},
  yaw:0,pitch:0,time:3
}

test('Hold keeps the sky fixed while the water and particle clocks keep running',()=>{
  const {panel,tick,weather}=create('light=cycle&hour=6&weather=coast&front=180&rate=0')
  const before=panel.snapshot()
  assert.deepEqual(before,{light:'cycle',hour:6,weather:'coast',front:180,rate:0})
  const rain=weather.rain.value
  tick(90)
  assert.deepEqual(panel.snapshot(),before)
  assert.equal(weather.rain.value,rain)
  assert.equal(weather.time.value,90)
  panel.restore({...before,rate:4})
  tick(15)
  assert.deepEqual(panel.snapshot(),{light:'cycle',hour:7,weather:'coast',front:240,rate:4})
  assert.equal(weather.rain.value,0)
  assert.ok(weather.wet.value>.9)
})

test('a save reopens the same moving sky and resumes on the same forecast',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,'localStorage',old)
    else delete globalThis.localStorage
  })
  const store=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,
    value:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)}})
  const {panel,tick,light,weather}=create('light=cycle&hour=18.5&weather=coast&front=700&rate=12')
  tick(2)
  const sky=panel.snapshot(),exposure=night.value
  assert.ok(writeSave({...game,sky}))
  assert.equal(sky.front,4)
  tick(10)
  const next=panel.snapshot()
  light.transition('day',true)
  weather.transition('rain',true)
  clockRate.value=0
  panel.restore(loadSave(1).sky)
  assert.deepEqual(panel.snapshot(),sky)
  assert.equal(night.value,exposure)
  assert.equal(weather.rain.value,0)
  tick(10)
  assert.deepEqual(panel.snapshot(),next)
  assert.ok(writeSave(game))
  const legacy=loadSave(1)
  assert.ok(legacy && !Object.hasOwn(legacy,'sky'))
  panel.restore(legacy.sky)
  assert.deepEqual(panel.snapshot(),next)
})

test('a damaged clock or forecast is rejected before any actors move',()=>{
  const {panel}=create('light=cycle&weather=coast')
  const save=snapshot({...game,sky:panel.snapshot()})
  assert.ok(validSave(save,1))
  for(const bad of [{weather:'storm'},{light:'__proto__'},{rate:18},{rate:false},
    {front:720},{front:NaN},{front:'2'},{hour:24},{hour:-1},{hour:null}])
    assert.equal(validSave({...save,sky:{...save.sky,...bad}},1),false)
  for(const sky of [null,[],{},true])assert.equal(validSave({...save,sky},1),false)
})

test('seeking a fixed preset is ignored and loading one stops an active transition',()=>{
  const {light,panel,weather,tick}=create('light=night&weather=fog')
  const saved=panel.snapshot()
  assert.equal(saved.rate,1)
  assert.equal(light.seek(11),false)
  assert.equal(weather.seek(120),false)
  light.transition('cycle')
  weather.transition('coast')
  tick(.8)
  panel.restore(saved)
  assert.equal(night.value,1)
  assert.equal(weather.mist.value,1)
  assert.equal(weather.wet.value,.36)
  const fixed=panel.snapshot()
  tick(3600)
  assert.deepEqual(panel.snapshot(),fixed)
})
