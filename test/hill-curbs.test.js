import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {hillCurbs} from '../src/hill-curbs.js'
import {cafeKit} from '../src/cafe-kit.js'
import {height,pavementRise} from '../src/street-surface.js'

const kit=cafeKit()
hillCurbs(kit)
const root=kit.finish()
const [{geometry}]=root.children

// The collision radii and jump heights come from the original street props.
const hydrants=[[-12.74,50.68],[12.87,50.68],[8.81,47.6],[-8.81,72.4]]
const posts=[[-9.2,50.8],[9.2,50.8],[-9.2,69.2],[9.2,69.2]]

test('all standing hardware stays inside existing footprints in a single opaque batch',()=>{
  assert.equal(root.children.length,1)
  assert.equal(root.children[0].material.transparent,false)
  assert.ok(geometry.index.count/3<=12000)
  const {position,normal}=geometry.attributes,p=new Vector3()
  for(let i=0;i<position.count;i++){
    assert.ok(Math.abs(p.fromBufferAttribute(normal,i).lengthSq()-1)<.0001)
    const {x,y,z}=p.fromBufferAttribute(position,i)
    if(hydrants.some(([u,v])=>Math.hypot(x-u,z-v)<=.23 && y<=height(u,v)+.15+.945))continue
    if(posts.some(([u,v])=>Math.hypot(x-u,z-v)<=.25))continue
    // Meter covers and access hatches stay flush on the steep grade,
    // beyond the lowered apron, curb strip and tactile paving.
    assert.ok(Math.abs(x)>8.24 && Math.abs(z-60)>8.24)
    assert.equal(pavementRise(x,z,Math.sign(x)*30,z<60?30:90),.15)
    const relief=y-height(x,z)-.15
    assert.ok(relief>.001 && relief<.014)
    assert.ok(normal.getY(i)>.94)
  }
})

test('outlet caps, signal bands and uphill-facing access boxes sit proud of their castings',()=>{
  function front(x,z,h){
    const side=Math.sign(60-z)
    const origin=new Vector3(x,height(x,z)+h,z+side)
    const [hit]=new Raycaster(origin,new Vector3(0,0,-side),0,1).intersectObject(root)
    assert.ok(hit)
    return side*(hit.point.z-z)
  }
  for(const [x,z] of hydrants)assert.ok(front(x,z,.15+.505)>.22)
  for(const [x,z] of posts){
    assert.ok(front(x,z,.09+1.778)>.102)
    if(z<60)assert.ok(front(x,z,.09+1.168)>.21)
  }
})

test('meter and utility lids face up on both sides of the crest',()=>{
  for(const [x,z] of [[-13.43,51.21],[13.62,50.97],[9.37,47.05],[-9.17,73.24],
    [-9.01,46.99],[10.98,45.06],[13.07,68.86]]){
    const ground=height(x,z)+.15
    const ray=new Raycaster(new Vector3(x,ground+.2,z),new Vector3(0,-1,0))
    const [lid]=ray.intersectObject(root)
    assert.ok(lid && lid.point.y>ground && lid.point.y<ground+.014)
  }
})
