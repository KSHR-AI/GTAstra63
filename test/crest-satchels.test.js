import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Matrix4,Mesh,Raycaster,Vector3} from 'three'
import {person} from '../src/person.js'
import {surfaces} from '../src/character-surface.js'

// Probe the same front faces the camera sees, before the joint transform.
function part(actor,name){
  const mesh=actor.getObjectByName(name).children.find(node=>node.isMesh)
  return new Mesh(mesh.geometry,mesh.material)
}
function probe(mesh,origin,direction,finish){
  const hit=new Raycaster(origin,direction).intersectObject(mesh,false)[0]
  assert.ok(hit)
  const tag=mesh.geometry.attributes.surface.getY(hit.face.a)
  assert.equal(Math.round(255*tag),Math.round(255*surfaces[finish][1]))
  return hit.distance
}

test('the satchel flap bows out from both stitched edges and carries its clasp above the hide',()=>{
  const chest=part(person(),'chest')
  const pose=new Matrix4().makeRotationY(-.24)
    .multiply(new Matrix4().makeRotationZ(.42)).setPosition(-.035,.165,.172)
  const forward=new Vector3(0,0,-1).transformDirection(pose)
  const depth=(x,y,kind='hide')=>.2-probe(chest,new Vector3(x,y,.2).applyMatrix4(pose),forward,kind)
  const centre=depth(0,.005)
  for(const side of [-1,1]){
    const edge=depth(side*.121,.005)
    assert.ok(centre>edge+.005 && centre<edge+.026)
    assert.ok(depth(side*.109,.057,'hardware')>depth(side*.091,.057))
  }
  assert.ok(depth(0,-.031,'hardware')>depth(.033,-.031))
})

test('both sneakers keep their sole profile with the woven laces and heel stripe above the leather',()=>{
  const actor=person()
  for(const side of [-1,1]){
    const shoe=part(actor,'foot'+side)
    const {position,surface,normal}=shoe.geometry.attributes
    const sole=new Box3(),p=new Vector3()
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(p.fromBufferAttribute(normal,i).length()-1)<1e-5)
      p.fromBufferAttribute(position,i)
      if(Math.round(255*surface.getY(i))===Math.round(255*surfaces.rubber[1]))sole.expandByPoint(p)
      else assert.ok(p.y>-.053)
    }
    assert.ok(Math.abs(sole.min.y+.086)<1e-6)
    assert.ok(Math.abs(sole.min.z+.207)<1e-6 && Math.abs(sole.max.z-.091)<1e-6)
    assert.ok(Math.abs((side>0?sole.max.x:-sole.min.x)-.067)<1e-6)
    const back=new Vector3(0,0,-1)
    const tab=probe(shoe,new Vector3(0,-.017,.15),back,'hide')
    const stripe=probe(shoe,new Vector3(.025,-.017,.15),back,'cotton')
    assert.ok(tab<stripe)
    for(const z of [-.134,-.121,-.108]){
      probe(shoe,new Vector3(0,.1,z),new Vector3(0,-1,0),'cotton')
    }
  }
})
