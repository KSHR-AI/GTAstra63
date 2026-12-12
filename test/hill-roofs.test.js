import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {hillRoofs} from '../src/hill-roofs.js'
import {height} from '../src/street-surface.js'
import {houses} from '../src/victorians.js'

function assemble(){
  const kit=cafeKit({solid:{name:'paint'}})
  hillRoofs(kit)
  const {children}=kit.finish()
  assert.equal(children.length,1)
  return children[0].geometry
}

test('crest trim stays above the street in one finite, opaque batch',()=>{
  const g=assemble()
  assert.ok(g.index.count/3<=17000)
  const {position,normal,color,finish}=g.attributes
  assert.ok(color.array.every(Number.isFinite))
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(let i=0;i<position.count;i++){
    a.fromBufferAttribute(position,i)
    assert.ok(a.y>height(a.x,a.z)+4.5)
    assert.ok(Math.abs(a.x)>14&&Math.abs(a.x)<35.2)
    assert.ok(a.z>24.8&&a.z<46&&a.y<65)
    assert.ok(Math.abs(b.fromBufferAttribute(normal,i).length()-1)<1e-5)
    assert.equal(finish.getW(i),0)
  }
  const indices=g.index.array
  for(let i=0;i<indices.length;i+=3){
    a.fromBufferAttribute(position,indices[i])
    b.fromBufferAttribute(position,indices[i+1]).sub(a)
    c.fromBufferAttribute(position,indices[i+2]).sub(a)
    assert.ok(b.cross(c).lengthSq()>1e-14)
  }
})

test('fascias follow the six doorstep elevations on Lombard and Hyde',()=>{
  const {position}=assemble().attributes
  const p=new Vector3(),up=new Vector3(0,1,0)
  for(const [index,x,z,angle] of [
    [0,-19.6,40.4,0],[1,19.6,40.4,0],[2,-30,40.4,0],[5,30,40.4,0],
    [3,-19.6,30,Math.PI/2],[4,19.6,30,-Math.PI/2]
  ]){
    const house=houses[index]
    const door=new Vector3(house.door,0,5.55).applyAxisAngle(up,angle)
    const floor=height(x+door.x,z+door.z)+.16
    const deck=floor+1.12+3*house.rise+.351
    let left=false,right=false
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      p.set(p.x-x,p.y-deck,p.z-z).applyAxisAngle(up,-angle)
      if(Math.abs(p.y)>.06||p.z<5.32||p.z>5.4)continue
      if(p.x>5.05&&p.x<5.14)right=true
      if(p.x< -5.05&&p.x> -5.14)left=true
    }
    assert.ok(left&&right,`missing eave on ${house.number}`)
  }
})
