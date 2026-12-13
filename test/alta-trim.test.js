import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'

// Check the first visible finish from outside the panel on the starter and
// a passing coupe. An end cap behind a protruding fender would still fail.
function panel(id){
  const {cabin}=car(0xf0a222,0,id).userData
  const {finish}=cabin.geometry.attributes
  return (origin,direction)=>{
    const ray=new T.Raycaster(new T.Vector3(...origin),new T.Vector3(...direction))
    const [hit]=ray.intersectObject(cabin,false)
    if(!hit)return null
    return {metal:finish.getY(hit.face.a),layer:finish.getZ(hit.face.a)}
  }
}

test('Alta front rails end in rubber caps with a clear lower edge',()=>{
  for(const id of [0,2]){
    const sample=panel(id)
    for(const s of [-1,1]){
      const side=(y,z)=>sample([s*1.5,y,z],[-s,0,0])
      for(const y of [.238,.397,.416,.435]){
        for(const z of [-2.1,-2.08,-2.06]){
          const face=side(y,z)
          assert.ok(face.metal>(y<.3 ? .1 : .9) && face.layer!==-1)
        }
        const cap=side(y,-2.04)
        assert.ok(cap.metal<.1 && cap.layer!==-1)
        assert.equal(side(y,-2.02).layer,-1)
      }
      // A square undertray used to project below the chin at the front.
      assert.equal(side(.18,-2.09),null)
      assert.ok(side(.18,-1.87))
    }
  }
})

test('the Alta rear apron covers both lower painted wedges up to the bumper',()=>{
  for(const id of [0,2]){
    const sample=panel(id)
    for(const s of [-1,1]){
      for(const x of [.78,.8,.82,.84,.86]){
        for(const y of [.28,.31,.34,.36]){
          const face=sample([s*x,y,3],[0,0,-1])
          assert.ok(face.metal>.5 && face.metal<.7 && face.layer===0)
        }
      }
    }
  }
})
