import {test} from 'node:test'
import assert from 'node:assert/strict'
import {person} from '../src/person.js'
import {expression} from '../src/character-face.js'
import {jacketMaterial} from '../src/character-surface.js'
const part=(root,name)=>root.getObjectByName(name).children.find(x=>x.isMesh)

test('every portrait uses one continuous indexed head draw with three local expression targets',()=>{
  for(let id=0;id<=6;id++){
    const root=person(id)
    root.userData.setRange?.(3**2)
    const face=part(root,'head'),g=face.geometry
    assert.equal(face.material,jacketMaterial())
    assert.deepEqual(face.morphTargetDictionary,{Blink:0,Gaze:1,Smile:2})
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
    let triangles=0,draws=0
    root.traverseVisible(node=>{
      if(!node.isMesh)return
      draws++
      triangles+=node.geometry.index.count/3
      assert.equal(node.material,face.material)
      assert.equal(node.geometry.attributes.surface.count,node.geometry.attributes.position.count)
    })
    assert.equal(draws,13)
    assert.ok(triangles<=(id?30000:80000),triangles)
    for(const kind of ['normal','position']){
      const rest=g.attributes[kind]
      for(const attr of g.morphAttributes[kind]){
        assert.equal(attr.count,rest.count)
        assert.ok(attr.array.every(Number.isFinite))
        assert.ok(attr.array.some((n,k)=>n!==rest.array[k]))
        if(kind==='position')assert.ok(attr.array.every((n,k)=>Math.abs(n-rest.array[k])<.012))
      }
    }
  }
})

test('the eyes close, reopen and shift fixation independently, with the mouth at rest during exertion',()=>{
  const actor=person(),face=part(actor,'head')
  const motion=face.morphTargetInfluences
  let shut=0,left=false,right=false
  for(let frame=0;frame<600;frame++){
    expression(face,0,frame/60)
    const [blink,gaze,smile]=motion
    assert.ok(blink>=0&&blink<=1&&Math.abs(gaze)<=.85&&smile>=0&&smile<=1)
    if(blink>.99){
      shut++
      assert.ok(Math.abs(gaze)<.01)
    }
    left||=gaze<-.15
    right||=gaze>.15
  }
  assert.ok(shut>=2&&shut<12&&left&&right)
  actor.userData.animate(0,0)
  assert.ok(motion[2]>.6)
  actor.userData.animate(0,5)
  assert.equal(motion[2],0)
})

test('the hero keeps a steadier gaze while running and still blinks',()=>{
  const face=part(person(),'head')
  let idle=0,running=0,closed=false
  for(let i=0;i<600;i++){
    expression(face,0,i/60,1)
    idle+=Math.abs(face.morphTargetInfluences[1])
    expression(face,0,i/60,0)
    const [blink,gaze]=face.morphTargetInfluences
    running+=Math.abs(gaze)
    closed||=blink>.99
  }
  assert.ok(closed && running>0 && running<.5*idle)
})

test('near pedestrians share a portrait without sharing blinks, and keep their pose while detail changes',()=>{
  const one=person(2),two=person(2)
  const head=part(one,'head'),other=part(two,'head'),hand=part(one,'fore1')
  one.userData.setRange(8**2)
  const medium=head.geometry
  assert.equal(head.morphTargetInfluences,undefined)
  one.userData.animate(4.36,1.4)
  const flex=hand.morphTargetInfluences[0]
  one.userData.setRange(6**2)
  const weights=[...head.morphTargetInfluences]
  assert.equal(hand.morphTargetInfluences[0],flex)
  assert.ok(weights.some(Boolean))
  two.userData.setRange(4**2)
  two.userData.animate(2,0)
  assert.equal(head.geometry,other.geometry)
  assert.notEqual(head.morphTargetInfluences,other.morphTargetInfluences)
  assert.notDeepEqual(weights,other.morphTargetInfluences)
  one.userData.setRange(8**2)
  assert.equal(head.geometry,other.geometry)
  one.userData.setRange(9**2)
  assert.equal(head.morphTargetInfluences,undefined)
  assert.equal(head.geometry,medium)
  one.userData.setRange(2**2)
  assert.deepEqual(weights,head.morphTargetInfluences)
  assert.equal(hand.morphTargetInfluences[0],flex)
})
