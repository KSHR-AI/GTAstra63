import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {palomaCandy} from '../src/paloma-candy.js'

function cart(){
  const kit=cafeKit({solid:new MeshBasicMaterial(),glass:new MeshBasicMaterial({transparent:true})})
  palomaCandy(kit)
  return kit.finish()
}

test('the Paloma cart stays inside its collision footprint, with popcorn and kettle behind one pane',()=>{
  const stand=cart()
  const {min,max}=new Box3().setFromObject(stand)
  assert.ok(min.x>=.22&&max.x<=1.10&&min.z>=6.17&&max.z<=9.35)
  assert.ok(Math.abs(min.y)<1e-6)
  for(const [height,near,far] of [[1.18,.88,.953],[1.55,.76,.82]]){
    const ray=new Raycaster(new Vector3(2,height,6.94),new Vector3(-1,0,0))
    const [pane,inside]=ray.intersectObject(stand)
    assert.equal(pane.object.material.transparent,true)
    assert.equal(inside.object.material.transparent,false)
    assert.ok(inside.point.x>=near&&inside.point.x<=far)
  }
})

test('Paloma concession labels face the aisle and share one atlas',t=>{
  const words=[]
  const ctx=new Proxy({
    measureText:text=>({width:text.length*10}),
    fillText:text=>words.push(text)
  },{get:(obj,key)=>obj[key]??(()=>{})})
  const original=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{
    if(original)globalThis.document=original
    else delete globalThis.document
  })
  const stand=cart()
  assert.ok(words.includes('POPCORN')&&words.some(text=>text.includes('¢')))
  assert.equal(stand.children.length,3)
  const labels=stand.children.find(mesh=>mesh.material.map)
  for(const [y,z] of [[1.94,6.94],[1.46,8.72],[.59,7.76]]){
    const ray=new Raycaster(new Vector3(2,y,z),new Vector3(-1,0,0))
    assert.equal(ray.intersectObject(stand)[0].object,labels)
  }
  for(const v of labels.geometry.attributes.uv.array)assert.ok(v>=0&&v<=1)
  assert.ok(stand.children.reduce((n,mesh)=>n+mesh.geometry.index.count/3,0)<=15000)
})
