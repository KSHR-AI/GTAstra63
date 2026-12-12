import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {person} from '../src/person.js'
import {surfaces} from '../src/character-surface.js'

const tag=name=>Math.round(255*surfaces[name][1])
const head=()=>person().getObjectByName('head').children.find(m=>m.isMesh)

test('both irises have centred, continuous pigment coordinates and no painted highlights',()=>{
  const {geometry:g}=head()
  const {position,uv,surface,color}=g.attributes
  for(const side of [-1,1]){
    let inner=1,outer=0,covered=0
    for(let i=0;i<position.count;i++){
      if(surface.array[i*4+1]!==tag('iris') || side*position.getX(i)<0)continue
      const u=uv.getX(i),v=uv.getY(i),r=Math.hypot(u,v)
      const x=position.getX(i)*1000,y=position.getY(i)*1000
      assert.ok(Math.abs(x-side*39.07-u*6.7)<1e-4)
      assert.ok(Math.abs(y-(133.44+side*.43)-v*6.7)<1e-4)
      assert.ok(Math.max(color.getX(i),color.getY(i),color.getZ(i))<.35)
      inner=Math.min(inner,r)
      outer=Math.max(outer,r)
      covered++
    }
    assert.ok(covered>0 && inner===0 && Math.abs(outer-1)<1e-6)
  }
})

test('the lids cover the pupil during a blink and expose it again across the gaze range',()=>{
  const face=head(),{surface}=face.geometry.attributes
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1))
  for(const s of [-1,1])for(const gaze of [-.8,0,.8]){
    for(const blink of [0,1]){
      face.morphTargetInfluences=[blink,(1-blink)*gaze,.42]
      ray.ray.origin.set(.039*s+gaze*.00315,.133,-.22)
      const [hit]=ray.intersectObject(face)
      assert.equal(surface.array[hit.face.a*4+1],tag(blink?'skin':'iris'))
    }
  }
})

test('a smile keeps both eye corners open through half a blink and seals the lids at closure',()=>{
  const face=head(),{surface}=face.geometry.attributes
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1))
  // Sample both sides of the iris and the seam where the two lids meet.
  // A receding eyeball exposes skin at the inner corner too early.
  for(const side of [-1,1])for(const blink of [.5,1]){
    face.morphTargetInfluences=[blink,0,.74]
    for(const [x,y,finish] of [[28.5,131.25,'eye'],[38.75,131.75,'iris'],[51,133,'eye']]){
      ray.ray.origin.set(side*x*.001,y*.001,-.22)
      const [hit]=ray.intersectObject(face)
      assert.equal(surface.array[hit.face.a*4+1],tag(blink===1?'skin':finish))
    }
  }
  // Also look obliquely across the bridge at each closed inner corner.
  face.morphTargetInfluences=[1,0,.74]
  for(const side of [-1,1]){
    ray.ray.origin.set(-.083*side,.132,-.22)
    ray.ray.direction.set(.9*side,0,1).normalize()
    const [hit]=ray.intersectObject(face)
    assert.equal(surface.array[hit.face.a*4+1],tag('skin'))
  }
})

test('nose and stubble carry separate roughness in the same packed head surface',()=>{
  const {position,uv,surface}=head().geometry.attributes
  assert.ok(uv.array.every(Number.isFinite))
  let nose=1,beard=0
  for(let i=0;i<position.count;i++){
    if(surface.array[i*4+1]!==tag('skin'))continue
    const x=Math.abs(position.getX(i)),y=position.getY(i)
    if(x<.014 && y>.092 && y<.114)nose=Math.min(nose,surface.getX(i))
    if(x<.048 && y<.031 && position.getZ(i)<-.084)beard=Math.max(beard,surface.getX(i))
  }
  assert.ok(nose<.5 && beard>.61)
})
