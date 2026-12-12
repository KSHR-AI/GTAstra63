import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {height} from '../src/street-surface.js'
import {cafeKit} from '../src/cafe-kit.js'
import {jadeStore} from '../src/jade-stores.js'

function address(id){
  const side=id%6<3?-1:1,center=[40.4,30,19.6][id%3]-(id>=6?60:0)
  const x=120+side*14.66
  const base=(u,z)=>height(x-side*z,center+side*u)-height(x,center)
  return {id,side,center,base,wall:0xe9ddb8,trim:0xcd935c,accent:0x704330,sign:0x22493e}
}

test('every shop clears the walking route and stays within the lot and triangle budgets',()=>{
  for(let id=0;id<12;id++)for(const detail of [false,true]){
    const lot=address(id),kit=cafeKit({solid:{},glass:{transparent:true}})
    jadeStore(kit,lot,detail)
    let triangles=0
    for(const {geometry} of kit.finish().children){
      triangles+=geometry.index.count/3
      const {position,normal}=geometry.attributes
      assert.ok(normal.array.every(Number.isFinite))
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
        assert.ok(Math.abs(x)<5.161 && y>=-2 && y<4.961 && z>=-1.581)
        if(z>.53)assert.ok(y>=3.25 && y-lot.base(x,z)>=1.95)
        if(lot.center===40.4 && z>1)assert.ok(lot.side*x<4.15)
      }
    }
    assert.ok(triangles>0 && triangles<(detail?2800:1000))
  }
})

test('display glass, shelf heights and closed doors line up on both slopes',()=>{
  const ray=new Raycaster(),down=new Vector3(0,-1,0),inward=new Vector3(0,0,-1)
  for(const id of [0,1,2,3,4,5]){
    const lot=address(id),kit=cafeKit()
    for(const detail of [false,true])jadeStore(kit,lot,detail)
    const shop=kit.finish()
    for(const s of [-1,1]){
      const x=s*2.885
      ray.set(new Vector3(x,2,-.81),down)
      assert.ok(Math.abs(ray.intersectObject(shop)[0].point.y-1.14)<1e-5)
      ray.set(new Vector3(x,2,1),inward)
      const [pane,back]=ray.intersectObject(shop)
      assert.equal(pane.object.material.transparent,true)
      assert.ok(Math.abs(back.point.z+1.5)<1e-5)
      ray.set(new Vector3(s*.43,1.7,1),inward)
      const door=ray.intersectObject(shop).find(hit=>!hit.object.material.transparent)
      assert.ok(door.point.z<0 && door.point.z>-.68)
      ray.set(new Vector3(s*.91,1,-.45),down)
      assert.ok(ray.intersectObject(shop)[0].point.y>lot.base(s*.91,-.45))
    }
  }
})
