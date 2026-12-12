import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Color,Texture} from 'three'
import {planting} from '../src/planting.js'
import {frondMesh} from '../src/treeMesh.js'
import {resetObstacles} from '../src/obstacles.js'

test('palm pinnae split into two ranks across the arch',()=>{
  for(const shoot of [false,true]){
    const {position,uv}=frondMesh(shoot).attributes
    const rows=new Map()
    for(let i=0;i<position.count;i++){
      const v=uv.getY(i)
      if(!rows.has(v))rows.set(v,[])
      rows.get(v).push({u:uv.getX(i),p:new Vector3().fromBufferAttribute(position,i)})
    }
    const sides=new Set()
    for(const row of rows.values()){
      const rib=row.find(({u})=>u===.5).p
      for(const edge of [0,1]){
        const tips=row.filter(({u})=>u===edge)
        if(tips.length<2)continue
        const [a,b]=tips.map(({p})=>p.clone().sub(rib))
        assert.ok(a.angleTo(b)>.45,'a second rank must open away from the first')
        sides.add(edge)
      }
    }
    assert.equal(sides.size,shoot?1:2)
  }
})

test('palm flower sprays keep the spear batch, street seed and near tree budgets',t=>{
  t.after(resetObstacles)
  const gradient={addColorStop(){}}
  const ctx=new Proxy({createRadialGradient:()=>gradient,createLinearGradient:()=>gradient},
    {get:(target,key)=>target[key]??(()=>{})})
  let seed=63
  const batches=[]
  const {tree}=planting({
    paint(w,h,draw){draw(ctx);return new Texture()},
    random:()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),
    contact(){},onSlope(){},height:()=>0,
    batch(geometry,material){
      const calls=[]
      batches.push({geometry,material,calls})
      return (...args)=>calls.push(args)
    }
  })
  // Street furniture continues this exact generator after the gardens.
  assert.equal(seed,336649261)
  function triangles(){
    return batches.reduce((n,b)=>n+b.geometry.index.count/3*b.calls.length,0)
  }
  for(const {calls} of batches)calls.length=0
  tree(-11.7,46.2,true,1.06,false,9.45)
  assert.equal(batches.filter(b=>b.calls.length).length,3)
  assert.ok(triangles()<=2450)
  const spear=batches.find(b=>b.geometry.name==='Palm spear')
  const frond=batches.find(b=>b.geometry.name==='Date palm frond')
  assert.equal(spear.material,frond.material)
  const sprays=spear.calls.filter(call=>call[8]>Math.PI*.45)
  assert.ok(sprays.length>=3)
  for(const [,,,,length,,color] of sprays){
    const {r,g,b}=new Color(color)
    assert.ok(length<.7 && r>g*1.8 && g>b)
  }
  for(const {calls} of batches)calls.length=0
  tree(10,40,false,.94)
  assert.ok(triangles()<=520)
  assert.equal(seed,185420343)
})
