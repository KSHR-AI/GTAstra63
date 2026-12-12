import test from 'node:test'
import assert from 'node:assert/strict'
import {chooseWeather,districtWeather,setupWeather} from '../src/weather.js'

const channels=['cloud','mist','rain','wet']
const values=w=>channels.map(k=>w[k].value)

test('marine fog gives way to showers, lingering surface water and a long sunny break',()=>{
  const w=districtWeather('coast')
  assert.deepEqual(values(w),values(districtWeather('clear')))
  w.seek(30)
  assert.ok(w.cloud.value>.35 && w.mist.value>.35)
  w.seek(60)
  assert.equal(w.description(),'Bay fog')
  assert.ok(w.mist.value>.9 && !w.rain.value)
  w.seek(145)
  assert.ok(w.cloud.value>.9 && !w.rain.value)
  w.seek(180)
  assert.ok(w.rain.value>.8 && w.wet.value>.9)
  w.seek(240)
  assert.equal(w.rain.value,0)
  assert.ok(w.wet.value>.85)
  for(let t=355;t<=470;t++){
    w.seek(t)
    assert.ok(w.cloud.value<.1 && !w.rain.value && !w.wet.value)
  }
  w.seek(552)
  assert.ok(w.rain.value>.5)
  w.seek(600)
  assert.ok(!w.rain.value && w.wet.value>.6)
})

test('the full twelve-minute loop stays bounded and continuous including the wrap',()=>{
  const w=districtWeather('coast'),initial=values(w)
  let previous=initial
  for(let frame=1;frame<=720*8;frame++){
    w.step(.125,frame/8)
    const current=values(w)
    assert.ok(current.every((n,i)=>n>=0&&n<=1&&Math.abs(n-previous[i])<.02))
    if(w.rain.value>0)assert.ok(w.cloud.value>.75)
    previous=current
  }
  assert.equal(w.phase,0)
  assert.deepEqual(values(w),initial)
})

test('seek, speed and freeze affect the front independently of the shared animation clock',()=>{
  const w=districtWeather('coast',719.5),expected=districtWeather('coast',180)
  w.step(.25,10,2)
  assert.equal(w.phase,0)
  w.step(45,55,4)
  assert.deepEqual(values(w),values(expected))
  w.step(99,154,0)
  assert.equal(w.time.value,154)
  assert.equal(w.phase,180)
  assert.deepEqual(values(w),values(expected))
  w.seek(900)
  assert.deepEqual(values(w),values(expected))
  w.seek(-1)
  assert.equal(w.phase,719)
  for(const bad of [NaN,Infinity,'20',undefined]){
    assert.equal(w.seek(bad),false)
    assert.equal(w.phase,719)
  }
})

test('switching modes and restoring during fades preserves uniform identities',()=>{
  const w=districtWeather('rain')
  const uniforms=channels.map(k=>w[k])
  w.transition('coast')
  w.step(0,0)
  assert.deepEqual(values(w),[1,.61,1,1])
  w.step(1,1)
  assert.ok(w.rain.value>0 && w.rain.value<1)
  w.step(5,6)
  assert.deepEqual(values(w),values(districtWeather('coast',6)))
  w.seek(180)
  const before=values(w)
  w.transition('fog')
  w.step(0,6)
  assert.deepEqual(values(w),before)
  w.step(5,11,0)
  assert.deepEqual(values(w),values(districtWeather('fog')))
  assert.equal(w.seek(90),false)
  w.transition('coast',true)
  w.seek(60)
  assert.deepEqual(values(w),values(districtWeather('coast',60)))
  channels.forEach((k,i)=>assert.equal(w[k],uniforms[i]))
})

test('only an explicit coastal link accepts a valid starting phase, even in scripted runs',()=>{
  const setup=query=>setupWeather({userData:{}},new URLSearchParams(query),true)
  const w=setup('weather=coast&front=180.5')
  assert.equal(w.phase,180.5)
  assert.equal(w.cycle,undefined)
  assert.equal(w.syncUI,undefined)
  for(const bad of ['','-1','NaN','720','721','Infinity','1e2','0x1F','25s','%2020']){
    assert.equal(setup('weather=coast&front='+bad).phase,0)
  }
  assert.equal(setup('weather=rain&front=50').phase,0)
  assert.equal(chooseWeather(null,'coast'),'coast')
  assert.equal(chooseWeather(null,'coast',true),'clear')
  for(const bad of ['__proto__','constructor','rainy',['coast'],['rain']]){
    assert.equal(chooseWeather(bad,bad),'clear')
  }
})

test('free roam updates pressed buttons, remembers choices and discards stale front offsets',t=>{
  const buttons=['clear','fog','rain','coast'].map(sky=>({
    dataset:{sky},textContent:sky,setAttribute(k,value){this[k]=value}
  }))
  const status={dataset:{}},settings={open:false}
  const group={querySelectorAll:()=>buttons,getAttribute:()=>'Weather'}
  const prefs=new Map([['astra.weather','coast']])
  const location=new URL('https://example.org/?weather=coast&front=180&hour=6')
  const mocks={
    document:{getElementById:id=>id==='settings'?settings:group,querySelector:()=>status},
    history:{replaceState(state,title,url){location.href=url.href}},
    localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)},location
  }
  for(const [key,value] of Object.entries(mocks)){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key])
    Object.defineProperty(globalThis,key,{configurable:true,value})
  }
  const setup=params=>setupWeather({userData:{}},params,false)
  assert.equal(setup(new URLSearchParams('front=180')).phase,0)
  const w=setup(location.searchParams)
  assert.equal(buttons[3]['aria-pressed'],'true')
  w.cycle()
  assert.equal(prefs.get('astra.weather'),'clear')
  assert.equal(location.search,'?weather=clear&hour=6')
  assert.equal(status.hidden,false)
  w.transition('coast',true)
  w.seek(240)
  w.syncUI()
  assert.equal(status.hidden,true)
  assert.equal(buttons[3]['aria-pressed'],'true')
  assert.equal(buttons[0]['aria-pressed'],'false')
  assert.equal(prefs.get('astra.weather'),'clear')
  w.syncUI(true)
  assert.equal(prefs.get('astra.weather'),'coast')
  assert.equal(status.hidden,true)
})
