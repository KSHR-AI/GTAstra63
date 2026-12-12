import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {jadeLions} from '../src/jade-lions.js'

const pavement=(x,z)=>.23*z-.11*x

function statues(){
  const kit=cafeKit({solid:{}})
  jadeLions(kit,pavement)
  return kit.finish().children[0]
}

test('both lion plinths follow the crossfall and carry a level stone cap',()=>{
  const mesh=statues(),p=mesh.geometry.attributes.position
  const down=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(const side of [-1,1]){
    const x=side*8.95,z=1.52
    const feet=new Set()
    for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getZ(i)
      if(u*side<0)continue
      assert.ok(Math.abs(u-x)<=.65 && Math.abs(v-z)<=.725)
      const height=p.getY(i)-pavement(u,v)
      if(height<0){
        assert.ok(height>-.025)
        feet.add([u,v].join(','))
      }
    }
    assert.equal(feet.size,8)
    for(const dx of [-.56,.56])for(const dz of [-.61,.61]){
      down.ray.origin.set(x+dx,pavement(x,z)+4,z+dz)
      const hit=down.intersectObject(mesh)[0]
      assert.ok(hit && Math.abs(hit.point.y-pavement(x,z)-1.1)<1e-5)
      assert.ok(hit.face.normal.y>.99)
    }
  }
})

test('carved details have usable normals and keep the pair within the triangle budget',()=>{
  const {index,attributes:{normal,position}}=statues().geometry
  assert.ok(index.count/3<=35000)
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(let i=0;i<normal.count;i++){
    assert.ok(Math.abs(a.fromBufferAttribute(normal,i).length()-1)<1e-5)
  }
  for(let i=0;i<index.count;i+=3){
    a.fromBufferAttribute(position,index.getX(i))
    b.fromBufferAttribute(position,index.getX(i+1))
    c.fromBufferAttribute(position,index.getX(i+2))
    assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-18)
  }
})
