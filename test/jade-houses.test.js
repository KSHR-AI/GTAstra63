import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {jadeHouse} from '../src/jade-houses.js'
import {jadeLots} from '../src/jade-layout.js'

function assemble(lot,detail){
  const kit=cafeKit({solid:{name:'wall'},glass:{name:'pane',transparent:true}})
  jadeHouse(kit,lot,detail)
  return kit.finish().children.map(mesh=>mesh.geometry)
}

test('six-storey Chinatown elevations stay within the street mesh budget at both distances',()=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(const lot of jadeLots)for(const detail of [false,true]){
    const meshes=assemble({...lot,levels:6},detail)
    const triangles=meshes.reduce((sum,g)=>sum+g.index.count/3,0)
    assert.ok(triangles>0&&triangles<(detail?5000:2000),`lot ${lot.id} detail=${detail} has ${triangles} triangles`)
    for(const g of meshes){
      const {position,normal,color}=g.attributes
      assert.ok(color.array.every(Number.isFinite))
      g.computeBoundingBox()
      assert.ok(g.boundingBox.max.z<=1.12)
      assert.ok(g.boundingBox.min.y>=(detail?4.96:-4))
      for(let i=0;i<normal.count;i++)assert.ok(Math.abs(a.fromBufferAttribute(normal,i).length()-1)<1e-5)
      const indices=g.index.array
      for(let k=0;k<indices.length;k+=3){
        a.fromBufferAttribute(position,indices[k])
        b.fromBufferAttribute(position,indices[k+1]).sub(a)
        c.fromBufferAttribute(position,indices[k+2]).sub(a)
        assert.ok(b.cross(c).lengthSq()>1e-14)
      }
    }
  }
})

test('the distant facade retains glass, lit rooms and all three walls behind each shop',()=>{
  for(const lot of jadeLots){
    const [shell,panes]=assemble(lot,false)
    const {position,normal,finish}=shell.attributes
    assert.ok(panes.index.count>=lot.levels*3*6)
    const corners=new Set()
    let lit=0
    for(let i=0;i<position.count;i++){
      if(finish.getW(i)>0)lit++
      if(position.getY(i)!==-4)continue
      const x=position.getX(i),z=position.getZ(i)
      assert.ok(Math.abs(Math.abs(x)-5.16)<1e-5)
      assert.ok(Math.abs(z+10.1)<1e-5||Math.abs(z)<1e-5)
      assert.ok(normal.getX(i)*x+normal.getZ(i)*z>0)
      corners.add([x,z].join())
    }
    assert.equal(corners.size,4)
    assert.ok(lit>=4&&lit<panes.attributes.position.count)
  }
})
