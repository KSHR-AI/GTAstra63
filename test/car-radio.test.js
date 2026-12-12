import test from 'node:test'
import assert from 'node:assert/strict'
import {createRadio} from '../src/car-radio.js'

const tracks=['First','Second','Third'].map((name,i)=>({name,src:'data:audio/mpeg;base64,'+btoa(String.fromCharCode(i))}))

function booth(){
  const loads=[],sources=[],labels=[]
  const context={
    state:'running',
    currentTime:0,
    decodeAudioData(bytes){
      return new Promise((resolve,reject)=>{
        const id=new Uint8Array(bytes)[0]
        loads.push({id,reject,finish:()=>resolve({id,duration:60})})
      })
    },
    createGain(){
      return {gain:{setTargetAtTime(v){this.value=v}},connect(){},disconnect(){this.gone=true}}
    },
    createBufferSource(){
      const src={connect(out){this.out=out},disconnect(){this.gone=true},
        start(time,offset){this.startTime=time;this.offset=offset},stop(time){this.end=time}}
      sources.push(src)
      return src
    },
  }
  const radio=createRadio(tracks,()=>({context}),(...args)=>labels.push(args))
  return {radio,loads,sources,context,labels}
}

test('a late decode and rapid returns never consume muted time or overlap songs',async()=>{
  const {radio,context,loads,sources}=booth()
  radio.update(true,.5)
  radio.tune()
  context.state='suspended'
  await loads[0].finish()
  assert.equal(sources.length,0)
  context.state='running'
  radio.update(true,.5)
  context.currentTime=4
  radio.update(false,.5)
  for(let i=1;i<=3;i++){
    context.currentTime+=.01
    radio.update(true,.5)
    assert.equal(sources[i].offset,4)
    assert.equal(sources[i].startTime,sources[0].end)
    if(i<3)radio.update(false,.5)
    sources[i-1].onended()
    assert.ok(sources[i-1].gone&&sources[i-1].out.gone)
  }
  assert.equal(loads.length,1)
  assert.equal(sources.length,4)
  assert.equal(sources[3].end,undefined)
})

test('radio waits for power, pauses at its position and advances only on natural song endings',async()=>{
  const {radio,loads,sources,context,labels}=booth()
  radio.update(true,.4)
  assert.equal(loads.length,0)
  radio.tune()
  await loads[0].finish()
  const first=sources[0]
  assert.equal(first.out.gain.value,.4)
  context.currentTime=7
  radio.update(false,.4)
  assert.ok(first.end>7)
  context.currentTime=22
  radio.update(true,.4)
  first.onended()
  assert.ok(first.gone&&first.out.gone)
  assert.equal(sources[1].offset,7)
  assert.equal(loads.length,1)
  radio.update(true,.2)
  assert.equal(sources[1].out.gain.value,.2)
  sources[1].onended()
  assert.deepEqual(labels.at(-1),['Second',true])
  await loads[1].finish()
  assert.equal(sources[2].offset,0)
  context.currentTime=27
  radio.tune()
  assert.deepEqual(labels.at(-1),['Radio off',false])
  sources[2].onended()
  assert.equal(loads.length,2)
  radio.tune()
  await loads[2].finish()
  assert.equal(sources[3].offset,5)
})

test('rapid tuning serializes decoders and ignores stale or stopped songs',async()=>{
  const {radio,loads,sources,labels}=booth()
  radio.update(true,.5)
  radio.tune()
  radio.tune(true)
  radio.tune(true)
  assert.equal(loads.length,1)
  await loads[0].finish()
  assert.equal(sources.length,0)
  assert.equal(loads[1].id,2)
  radio.update(false,.5)
  await loads[1].finish()
  assert.equal(sources.length,0)
  radio.update(true,.5)
  assert.equal(sources[0].buffer.id,2)
  radio.tune(true)
  assert.equal(loads[2].id,0)
  radio.tune()
  await loads[2].finish()
  assert.equal(sources.length,1)
  assert.deepEqual(labels.at(-1),['Radio off',false])
})

test('a blocked audio context or failed decode leaves the radio off and allows retry',async()=>{
  const {radio,loads,sources,labels}=booth()
  const unavailable=createRadio(tracks,()=>null,(...args)=>labels.push(args))
  unavailable.tune()
  assert.deepEqual(labels.at(-1),['Radio unavailable',false])
  radio.update(true,.5)
  radio.tune()
  await loads[0].reject(new Error('unsupported'))
  assert.deepEqual(labels.at(-1),['Radio unavailable',false])
  radio.tune()
  await loads[1].finish()
  assert.equal(sources.length,1)
})

test('the radio meter samples the active song at most 20 times a second and respects reduced motion',async()=>{
  const {radio,context,loads}=booth()
  let calls=0
  context.sampleRate=44100
  context.createAnalyser=()=>({
    frequencyBinCount:512,
    getByteFrequencyData(values){
      values.fill(0)
      values[calls++===0?1:360]=255
    }
  })
  assert.equal(radio.spectrum(),null)
  radio.update(true,.6)
  radio.tune()
  await loads[0].finish()
  assert.equal(radio.spectrum(true).length,20)
  assert.equal(calls,0)
  const bars=radio.spectrum()
  assert.equal(bars[0],1)
  assert.equal(bars.at(-1),0)
  context.currentTime=.01
  assert.equal(radio.spectrum(),bars)
  assert.equal(calls,1)
  context.currentTime=.06
  assert.equal(radio.spectrum().at(-1),1)
  assert.equal(bars[0],0)
  assert.ok(radio.spectrum(true).every(n=>n===0))
  radio.update(false,.6)
  assert.equal(radio.spectrum(),null)
})

test('the web radio aborts an unfinished request on skip and recovers from an HTTP failure',async t=>{
  const {context}=booth()
  const requests=[],labels=[]
  t.mock.method(globalThis,'fetch',(url,{signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason))
    requests.push({url,resolve,signal})
  }))
  const radio=createRadio([{src:'a.mp3',name:'A'},{src:'b.mp3',name:'B'}],()=>({context}),(...args)=>labels.push(args))
  radio.update(true,.6)
  radio.tune()
  radio.tune(true)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(requests[0].signal.aborted,true)
  assert.equal(requests[1].url,'b.mp3')
  requests[1].resolve({ok:false})
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(labels.at(-1),['Radio unavailable',false])
  radio.tune()
  assert.equal(requests[2].url,'b.mp3')
  radio.tune()
  assert.equal(requests[2].signal.aborted,true)
})
