import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {hairStyle} from '../src/character-hair.js'
import {surfaces} from '../src/character-surface.js'
import {person} from '../src/person.js'

function build(id){
  const head={},parts={}
  let finish
  hairStyle(head,id,0xbe7955,0x241a19,{
    finish(name){finish=name},
    add(node,color,g){
      assert.equal(node,head)
      assert.equal(color,0xffffff)
      assert.ok(!parts[finish])
      parts[finish]=g
    }
  })
  return parts
}

test('portrait hair respects headroom, brow clearance and mesh budgets',()=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(let id=0;id<=6;id++){
    const parts=build(id)
    assert.ok(parts.curl)
    assert.equal(!!parts.cotton,id===1||id===5)
    let triangles=0
    for(const g of Object.values(parts)){
      const {position,normal,color}=g.attributes
      assert.equal(normal.count,position.count)
      assert.equal(color.count,position.count)
      assert.ok(color.array.every(Number.isFinite))
      for(let i=0;i<position.count;i++){
        assert.ok(Math.abs(a.fromBufferAttribute(normal,i).lengthSq()-1)<.001)
        const {x,y,z}=a.fromBufferAttribute(position,i)
        assert.ok(y<=.317)
        if(id===0)assert.ok(y>=.05)
        if(z<-.067 && y>.119 && Math.abs(x)<.094)assert.ok(y>=.175)
      }
      triangles+=g.index.count/3
      for(let i=0;i<g.index.count;i+=3){
        a.fromBufferAttribute(position,g.index.getX(i))
        b.fromBufferAttribute(position,g.index.getX(i+1))
        c.fromBufferAttribute(position,g.index.getX(i+2))
        assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-24)
      }
    }
    assert.ok(triangles>=(id?2000:8000) && triangles<=(id?5000:11000))
  }
})

test('rebuilding a close portrait preserves the curl pattern',()=>{
  for(let id=0;id<=6;id++){
    const first=build(id).curl,second=build(id).curl
    for(const name of ['position','normal','color'])
      assert.deepEqual(first.attributes[name].array,second.attributes[name].array)
  }
})

test('hero curl grain follows the locks and their normals face away from the scalp',()=>{
  const head=person().getObjectByName('head').children.find(node=>node.isMesh)
  const {attributes,index}=head.geometry
  const {position,normal,surface,uv}=attributes
  const outward=new Vector3(),n=new Vector3()
  let aligned=0
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i)
    if(Math.abs(surface.getY(a)-surfaces.curl[1])>.002)continue
    const tri=[a,index.getX(i+1),index.getX(i+2)]
    // A swept strip has a lengthwise edge of constant U and a cross
    // section of constant V. Exclude the projected undercoat.
    if(new Set(tri.map(k=>uv.getX(k))).size!==2 || new Set(tri.map(k=>uv.getY(k))).size!==2)continue
    aligned++
    for(const k of tri){
      outward.fromBufferAttribute(position,k)
      outward.y=Math.max(0,outward.y-.19)
      assert.ok(n.fromBufferAttribute(normal,k).dot(outward.normalize())>.6)
      assert.ok(surface.getX(k)>.7)
    }
  }
  assert.ok(aligned>6000)
})
