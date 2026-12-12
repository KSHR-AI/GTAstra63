import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {night} from '../src/daylight.js'
import {impactEffects} from '../src/impact-effects.js'

const hit={x:0,y:.67,z:0,nx:0,nz:1,force:1,scrape:0,color:0xb9721e,kind:'car',wet:0}
function setup(ground=()=>0){
  const scene=new T.Scene()
  const effects=impactEffects(scene,ground)
  const [chips,air]=scene.children
  const matrix=i=>new T.Matrix4().fromArray(chips.instanceMatrix.array,16*i)
  const points=()=>Array.from({length:chips.count},(_,i)=>new T.Vector3().setFromMatrixPosition(matrix(i)))
  const sparks=()=>{
    const {sweep}=air.geometry.attributes
    let n=0
    for(let i=0;i<air.geometry.instanceCount;i++)if(new T.Vector3().fromBufferAttribute(sweep,i).lengthSq())n++
    return n
  }
  return {...effects,scene,chips,air,matrix,points,sparks}
}

test('paint and trim bounce above a grade, settle parallel to it and disappear',()=>{
  const ground=(x,z)=>.22*x-.11*z
  const {strike,step,chips,air,matrix,points}=setup(ground)
  strike(hit)
  assert.ok(chips.count>3)
  const paint=new T.Color(hit.color)
  assert.ok(points().some((_,i)=>{
    const sample=new T.Color()
    chips.getColorAt(i,sample)
    return sample.getHex()===paint.getHex()
  }))
  const landed=new Set()
  let bounced=false
  for(let frame=0;frame<120;frame++){
    step(1/60)
    points().forEach(({x,y,z},i)=>{
      const gap=y-ground(x,z)
      assert.ok(gap>=.0169)
      if(gap<.018)landed.add(i)
      if(gap>.052&&landed.has(i))bounced=true
    })
  }
  assert.ok(bounced)
  assert.equal(air.visible,false)
  assert.ok(chips.visible)
  const normal=new T.Vector3(-.22,1,.11).normalize()
  points().forEach(({x,y,z},i)=>{
    assert.ok(Math.abs(y-ground(x,z)-.017)<1e-5)
    assert.ok(new T.Vector3(0,1,0).transformDirection(matrix(i)).dot(normal)>.9999)
  })
  const settled=points()
  step(.5)
  assert.deepEqual(points(),settled)
  step(5)
  assert.equal(chips.visible,false)
})

test('the incoming slide carries chips along the signed tangent, away from the barrier',()=>{
  for(const sign of [-1,1]){
    const {strike,step,points}=setup()
    strike({...hit,nx:-.8,nz:.6,force:.36,scrape:sign*19})
    const initial=points()
    step(.12)
    let along=0
    points().forEach((p,i)=>{
      const {x,z}=p.sub(initial[i])
      assert.ok(-.8*x+.6*z>0)
      along+=.6*x+.8*z
    })
    assert.ok(sign*along/initial.length>.36)
  }
})

test('wet roads suppress dust, hard strikes spark briefly and reduced motion clears both passes',()=>{
  const {strike,clear,step,air,chips,sparks}=setup()
  assert.equal(air.material.uniforms.night,night)
  strike({...hit,force:.21})
  assert.equal(sparks(),0)
  clear()
  strike(hit)
  const hot=sparks()
  assert.ok(hot>0&&hot<=8&&hot<air.geometry.instanceCount)
  step(.34)
  assert.equal(sparks(),0)
  assert.ok(air.visible)
  clear()
  strike({...hit,wet:1})
  assert.ok(sparks()<hot)
  assert.equal(air.geometry.instanceCount,sparks())
  step(.05,true)
  assert.ok(!chips.visible&&!air.visible)
  strike(hit)
  strike({...hit,reduced:true})
  assert.ok(!chips.visible&&!air.visible)
  strike({...hit,force:0})
  step(.2)
  assert.ok(!chips.visible&&!air.visible)
})

test('bursts reuse bounded storage and reproduce the same result after clear',()=>{
  let samples=0
  const {scene,chips,air,strike,step,clear}=setup(()=>{samples++;return 0})
  const matrix=chips.instanceMatrix,origin=air.geometry.attributes.origin
  step(1)
  assert.equal(samples,0)
  function run(){
    for(let i=0;i<32;i++){
      strike({...hit,x:i*.1})
      step(1/60)
      assert.ok(chips.count+air.geometry.instanceCount<=128)
    }
    assert.equal(scene.children.length,2)
    assert.equal(chips.instanceMatrix,matrix)
    assert.equal(air.geometry.attributes.origin,origin)
    return [...matrix.array.slice(0,chips.count*16),...origin.array.slice(0,air.geometry.instanceCount*4)]
  }
  const initial=run()
  assert.ok(initial.every(Number.isFinite))
  clear()
  assert.equal(chips.count+air.geometry.instanceCount,0)
  assert.deepEqual(run(),initial)
})
