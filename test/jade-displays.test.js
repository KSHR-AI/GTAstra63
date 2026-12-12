import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {jadeDisplays} from '../src/jade-displays.js'

function windows(id){
  const kit=cafeKit()
  jadeDisplays(kit,{id,sign:0x183b34,accent:0xe99e59})
  return kit.finish()
}

test('all twelve shop displays clear the door, glazing and casework in one opaque batch',()=>{
  for(let id=0;id<12;id++){
    const shop=windows(id)
    assert.equal(shop.children.length,1)
    const [{geometry,material}]=shop.children
    assert.equal(material.transparent,false)
    assert.ok(geometry.index.count/3<5500)
    const {position,normal}=geometry.attributes
    const p=new Vector3()
    for(let i=0;i<position.count;i++){
      const {x,y,z}=p.fromBufferAttribute(position,i)
      assert.ok(Math.abs(x)>=1.29 && Math.abs(x)<=4.48)
      assert.ok(z>=-1.48 && z<=-.13)
      assert.ok(y>=1.13999 && y<=3.49001)
      // Only the narrow pendant cords run above the transom.
      if(y>2.94001){
        const offset=Math.abs(Math.abs(x)-2.885)
        assert.ok(Math.abs(z+.48)<.01 && Math.abs(offset-.85)<.01)
      }
      assert.ok(Math.abs(p.fromBufferAttribute(normal,i).lengthSq()-1)<.0001)
    }
  }
})

test('both cases show merchandise at two depths and glowing pendants above it',()=>{
  for(const id of [0,1,2]){
    const shop=windows(id)
    for(const s of [-1,1]){
      const front=(x,y)=>new Raycaster(new Vector3(s*2.885+x,y,0),new Vector3(0,0,-1)).intersectObject(shop)[0]
      const near=front(.106,1.31)
      assert.ok(near && near.point.z>-.52)
      const far=front(id===0?.49*s:-.49*s,2.51)
      assert.ok(far && far.point.z<-.99 && far.point.z>-1.36)
      for(const dx of [-.85,.85]){
        const ray=new Raycaster(new Vector3(s*2.885+dx,2.28,-.48),new Vector3(0,1,0))
        const [lamp]=ray.intersectObject(shop)
        assert.ok(lamp.point.y>2.5 && lamp.point.y<2.8)
        assert.equal(lamp.object.geometry.attributes.finish.getW(lamp.face.a),1)
      }
    }
  }
})
