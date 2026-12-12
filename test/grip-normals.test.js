import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {person} from '../src/person.js'
import {curlHand} from '../src/driver-grip.js'

test('moving rim and handle grips match the indexed hand normals byte for byte',()=>{
  const actor=person(),target=new Group()
  for(const s of [-1,1]){
    const limb={fore:actor.getObjectByName('fore'+s),s}
    for(const angle of [null,-2.5,-.69,0,.69,2.5,null]){
      target.rotation.set(.12,-.3,angle??.45)
      curlHand(limb,target,angle===null ? .48 : 1,angle,s===1,.015)
      const {hand,bent,start,end,rest}=limb.grip
      const oracle=hand.clone()
      oracle.computeVertexNormals()
      assert.deepEqual(hand.attributes.normal.array,oracle.attributes.normal.array)
      const n=bent.attributes.normal.array,original=rest.attributes.normal.array
      assert.deepEqual(n.subarray(0,start*3),original.subarray(0,start*3))
      assert.deepEqual(n.subarray(end*3),original.subarray(end*3))
    }
  }
})
