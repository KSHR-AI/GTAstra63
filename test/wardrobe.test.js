import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Raycaster,Vector3} from 'three'
import {person} from '../src/person.js'
import {pedestrianCount} from '../src/pedestrian.js'
import {surfaces} from '../src/character-surface.js'

function mesh(actor,name){
  return actor.getObjectByName(name).children.find(node=>node.isMesh)
}

test('the belted coat covers both upper thighs through level and uphill strides',()=>{
  const ray=new Raycaster(),q=new Vector3(),toChest=new Matrix4(),out=new Vector3(0,0,1)
  for(const slope of [0,.12]){
    const actor=person(2)
    actor.userData.setRange(4)
    const chest=mesh(actor,'chest')
    const sampled=new Set()
    for(let frame=0;frame<54;frame++){
      const time=frame/30
      actor.position.z=-1.62*time
      actor.userData.animate(time,1.62/actor.scale.y,false,false,slope)
      actor.updateMatrixWorld()
      for(const side of [-1,1]){
        const leg=mesh(actor,'thigh'+side)
        toChest.copy(chest.matrixWorld).invert().multiply(leg.matrixWorld)
        const p=leg.geometry.attributes.position
        for(let j=0;j<p.count;j++){
          q.fromBufferAttribute(p,j).applyMatrix4(toChest)
          if(q.y<0 || q.y>.08 || q.z>-.07 || Math.abs(q.x)>.145)continue
          sampled.add(side)
          // Look from in front of the torso to this trouser vertex. The
          // coat must obscure the vertex before the ray reaches the leg.
          const end=q.clone().applyMatrix4(chest.matrixWorld)
          q.z=-.45
          ray.set(q.applyMatrix4(chest.matrixWorld),out.clone().transformDirection(chest.matrixWorld))
          ray.far=q.distanceTo(end)
          assert.ok(ray.intersectObject(chest,false).length,`leg ${side} at frame ${frame} on grade ${slope}`)
        }
      }
    }
    assert.equal(sampled.size,2)
  }
})

test('the six close outfits have fitted indexed surfaces and preserve the sole datum',()=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(let id=1;id<=pedestrianCount;id++){
    const actor=person(id)
    actor.userData.setRange(2**2)
    let triangles=0,joints=0
    const finishes=new Set()
    actor.traverseVisible(node=>{
      if(!node.isMesh || node.parent.name==='head')return
      const {attributes,index}=node.geometry
      const {position,normal,surface}=attributes
      assert.ok(index && index.count%3===0)
      assert.ok(surface.normalized)
      for(const attr of Object.values(attributes)){
        assert.equal(attr.count,position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      for(let j=0;j<position.count;j++){
        assert.ok(Math.abs(a.fromBufferAttribute(normal,j).length()-1)<1e-5)
        finishes.add(surface.array[j*4])
      }
      for(let i=0;i<index.count;i+=3){
        a.fromBufferAttribute(position,index.getX(i))
        b.fromBufferAttribute(position,index.getX(i+1)).sub(a)
        c.fromBufferAttribute(position,index.getX(i+2)).sub(a)
        assert.ok(b.cross(c).lengthSq()>1e-14)
      }
      triangles+=index.count/3
      joints++
    })
    assert.equal(joints,12)
    assert.ok(triangles<=13000)
    for(const kind of ['twill','cotton','skin','rubber','hardware','hide']){
      assert.ok(finishes.has(Math.round(255*surfaces[kind][0])),kind+' missing on pedestrian '+id)
    }
    for(const s of [-1,1]){
      const foot=mesh(actor,'foot'+s).geometry
      foot.computeBoundingBox()
      assert.ok(Math.abs(foot.boundingBox.min.y+.086)<1e-6)
    }
  }
})

test('changing the wardrobe keeps finger positions and the closed grip identical',()=>{
  function fingers(actor,s){
    const g=mesh(actor,'fore'+s).geometry
    const p=g.attributes.position,closed=g.morphAttributes.position[0]
    const coordinates=[]
    for(let i=0;i<p.count;i++)if(p.getY(i)<-.308){
      coordinates.push(p.getX(i),p.getY(i),p.getZ(i),closed.getX(i),closed.getY(i),closed.getZ(i))
    }
    assert.ok(coordinates.length>0)
    return coordinates
  }
  for(let id=1;id<=pedestrianCount;id++){
    const actor=person(id)
    const hands=range=>{
      actor.userData.setRange(range*range)
      return [-1,1].map(s=>fingers(actor,s))
    }
    const near=hands(12)
    assert.deepEqual(hands(3),near)
    assert.deepEqual(hands(12),near)
  }
})
