import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,Raycaster,Vector3} from 'three'
import {cornerShop} from '../src/shopfronts.js'

test('both arms of the bookshop and bakery have solid returns and recessed display backs',()=>{
  for(const index of [1,2]){
    const {mesh,detail}=cornerShop(index)
    const shell=new Mesh(mesh),all=[shell,new Mesh(detail)]
    for(const right of [false,true])for(const centre of [-1.88,1.88]){
      const point=(u,y,d)=>right?new Vector3(4.88+d,y,-1.05-centre-u)
        :new Vector3(-1.05+centre+u,y,4.88+d)
      const depths=[]
      for(const y of [1.76,2.12,2.49,3.11])for(let i=-8;i<=8;i++){
        const origin=point(i*.2,y,1)
        const ray=new Raycaster(origin,point(i*.2,y,0).sub(origin),0,2.3)
        const hit=ray.intersectObjects(all)[0]
        assert.ok(hit)
        assert.ok(ray.intersectObject(shell).length,'room must remain closed beyond detail range')
        const attr=hit.object.geometry.attributes.shopGlass
        if(attr.getW(hit.face.a))depths.push(hit.distance-1)
      }
      assert.ok(depths.some(d=>Math.abs(d-1.16)<.001))
      assert.ok(depths.some(d=>d>.08 && d<.81))
    }
  }
})

test('shelf lighting points to one pendant per cabinet across the shell and trim',()=>{
  for(const index of [0,1,2]){
    const {mesh,detail}=cornerShop(index)
    const lamps=[]
    for(const g of [mesh,detail]){
      const {position,shopGlass}=g.attributes
      assert.equal(shopGlass.count,position.count)
      for(let i=0;i<position.count;i++){
        const code=shopGlass.getW(i)
        if(!code)continue
        assert.ok(code>=1 && code<=4)
        const point=new Vector3().fromBufferAttribute(position,i)
        const depth=4.88-(code%2?point.z:point.x)
        assert.ok(depth>=-.001 && depth<=1.161)
        const light=point.addScaledVector(new Vector3().fromBufferAttribute(shopGlass,i),1/32)
        if(!lamps.some(p=>p.distanceTo(light)<.06))lamps.push(light)
      }
    }
    assert.equal(lamps.length,index===0?0:4)
    for(const lamp of lamps)assert.ok(lamp.y>2 && lamp.y<2.4)
  }
})
