import {test} from 'node:test'
import assert from 'node:assert/strict'
import {loadSave,resumeRestart,snapshot,stageRestart,validSave,writeSave} from '../src/saves.js'

const slot='astra.free-roam', restart='astra.updating', view='astra.updating.view'
const state=pitch=>({
  cars:[],player:{position:{x:-1.6,z:66.95}},ride:null,time:12,
  yaw:.4,pitch,firstPerson:true,inside:false
})

function storage(t){
  for(const name of ['localStorage','sessionStorage']){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name)
    const values=new Map()
    Object.defineProperty(globalThis,name,{configurable:true,value:{
      getItem:key=>values.get(key)??null,
      setItem:(key,value)=>values.set(key,value),
      removeItem:key=>values.delete(key)
    }})
    t.after(()=>previous?Object.defineProperty(globalThis,name,previous):delete globalThis[name])
  }
}

test('manual and restart records keep the old pitch range and restore the exact view',t=>{
  storage(t)
  for(const pitch of [-1.25,-1.01,-1,-.2,0,.19,1,1.01,1.38]){
    const current=state(pitch)
    assert.ok(writeSave(current))
    const raw=localStorage.getItem(slot)
    assert.ok(stageRestart(current,'now'))
    for(const data of [JSON.parse(raw),JSON.parse(sessionStorage.getItem(restart)).save]){
      assert.equal(data.pitch,Math.min(1,Math.max(-1,pitch)))
      assert.equal(data.firstPersonPitch,Math.abs(pitch)>1?pitch:undefined)
      assert.ok(validSave(data,0))
    }
    for(const data of [loadSave(0),resumeRestart(0,'next')]){
      assert.equal(data.pitch,pitch)
      assert.equal(data.firstPerson,true)
      assert.equal(data.inside,false)
      assert.ok(validSave(data,0))
    }
    assert.equal(current.pitch,pitch)
    assert.equal(localStorage.getItem(slot),raw)
    assert.equal(sessionStorage.getItem(view),null)
    assert.equal(resumeRestart(0,'next'),null)
  }
})

test('pre-fix and legacy saves stay intact, while invalid angles cannot overwrite a save',t=>{
  storage(t)
  for(const [firstPerson,pitch] of [[undefined,.4],[false,.12],[true,-1.25],[true,1.38]]){
    const data=snapshot({...state(pitch),firstPerson})
    const raw=JSON.stringify(data)
    localStorage.setItem(slot,raw)
    assert.deepEqual(loadSave(0),data)
    assert.equal(localStorage.getItem(slot),raw)
    for(const angle of [-1.251,1.381,Infinity,NaN,'1.2']){
      assert.equal(writeSave(state(angle)),false)
      assert.equal(stageRestart(state(angle),'now'),false)
      assert.equal(localStorage.getItem(slot),raw)
    }
  }
  assert.ok(writeSave(state(1.38)))
  const data=JSON.parse(localStorage.getItem(slot))
  for(const change of [{pitch:-1},{pitch:.2},{firstPerson:false},
    ...[-1.1,1.381,.4,null,'1.38'].map(firstPersonPitch=>({firstPersonPitch}))]){
    localStorage.setItem(slot,JSON.stringify({...data,...change}))
    assert.equal(loadSave(0),null)
  }
})

// A previous release reads the compatible pitch and creates a new snapshot
// from its own fields when the user comes back to the current release.
function viaPrevious(pitch,change={}){
  assert.ok(stageRestart(state(pitch),'current'))
  const {save}=JSON.parse(sessionStorage.getItem(restart))
  delete save.firstPersonPitch
  delete save.firstPerson
  Object.assign(save,change)
  sessionStorage.setItem(restart,JSON.stringify({build:'previous',save}))
}

test('a rollback and immediate return keep the live view separate from the manual slot',t=>{
  storage(t)
  assert.ok(writeSave(state(1.38)))
  const manual=localStorage.getItem(slot)
  for(const pitch of [-1.25,.15,1.38]){
    viaPrevious(pitch)
    const restored=resumeRestart(0,'current')
    assert.equal(restored.pitch,pitch)
    assert.equal(restored.firstPerson,true)
    assert.equal(sessionStorage.getItem(view),null)
    assert.equal(localStorage.getItem(slot),manual)
    assert.equal(loadSave(0).pitch,1.38)
  }
})

test('a stale or damaged view cannot redirect a newer trip or prevent restoring it',t=>{
  storage(t)
  for(const change of [{pitch:.37},{yaw:1},{player:{x:-1,z:45}}]){
    viaPrevious(-1.25,change)
    const save=resumeRestart(0,'current')
    assert.equal(save.pitch,change.pitch??-1)
    assert.equal(save.firstPerson,undefined)
    assert.equal(sessionStorage.getItem(view),null)
  }
  for(const override of [null,{savedAt:Date.now()-180001},{pitch:1.39}]){
    viaPrevious(1.38)
    const data=JSON.parse(sessionStorage.getItem(view))
    sessionStorage.setItem(view,override?JSON.stringify({...data,...override}):'{')
    assert.equal(resumeRestart(0,'current').pitch,1)
  }
  assert.ok(stageRestart(state(1.38),'current'))
  assert.equal(resumeRestart(0,'current'),null)
  assert.equal(sessionStorage.getItem(view),null)
})
