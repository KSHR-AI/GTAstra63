import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { car } from '../src/car.js'
import { axle, track } from '../src/car-model.js'

test('the inner door weatherstrip is matte on both sides of the cabin',()=>{
  const {cabin}=car().userData
  cabin.updateMatrixWorld()
  for(const side of [-1,1]){
    const ray=new Raycaster(new Vector3(side*.73,.886,.41),new Vector3(side,0,0),0,.1)
    const [hit]=ray.intersectObject(cabin)
    assert.equal(hit.object.name,side<0?'Left door':'Right door')
    const finish=hit.object.geometry.attributes.finish
    assert.ok(finish.getX(hit.face.a)>.6)
    assert.equal(finish.getY(hit.face.a),0)
  }
})

test('rear window heater covers the curved backlight and clears the side windows',()=>{
  const {cabin,windowGlass}=car().userData
  const heated=[]
  cabin.traverse(part=>{
    if(part.material!==windowGlass)return
    const {position,uv}=part.geometry.attributes
    assert.equal(position.count,uv.count)
    for(let i=0;i<uv.count;i++){
      const x=uv.getX(i),y=uv.getY(i)
      assert.ok(x>=0 && x<=1 && y>=0 && y<=1)
      if(x===0 && y===0)continue
      assert.equal(part.parent,cabin)
      assert.ok(position.getZ(i)>.6)
      heated.push([x,y])
    }
  })
  assert.ok(heated.some(([x,y])=>x===1 && y===1))
  assert.ok(heated.some(([x,y])=>x===.5 && y>0 && y<1))
})

test('coupe contact grid follows the four tires and shares only its own brake signal',()=>{
  const coupe=car()
  const shadow=vehicle=>vehicle.levels[0].object.children.find(node=>node.material?.isShaderMaterial)
  const grid=shadow(coupe)
  const {heights,brake}=grid.material.uniforms
  const p=grid.geometry.attributes.position
  const contacts=[]
  for(let i=0;i<p.count;i++){
    if(Math.abs(Math.abs(p.getX(i))-track)<1e-5 && Math.abs(Math.abs(p.getZ(i))-axle)<1e-5)
      contacts.push([Math.sign(p.getX(i)),Math.sign(p.getZ(i))])
  }
  assert.deepEqual(contacts,[[-1,-1],[1,-1],[-1,1],[1,1]])
  const h=[.023,-.034,.017,-.008]
  coupe.userData.contact(...h)
  assert.deepEqual(heights.value,new Float32Array(h))
  const parked=shadow(car()).material.uniforms
  assert.notEqual(heights.value,parked.heights.value)
  coupe.userData.drive(.016,14,0,-10)
  assert.equal(brake.value,1)
  assert.equal(parked.brake.value,0)
  coupe.userData.drive(.016,14,0,0)
  assert.equal(brake.value,0)
  assert.equal(shadow(car(0xffffff,0,12)).geometry.index.count,6)
})
