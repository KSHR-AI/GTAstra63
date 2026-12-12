import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh,MeshStandardMaterial,Raycaster,ShaderLib,Vector3} from 'three'
import {frontage,frontageLot} from '../src/juniper-frontages.js'
import {frontagePaint,tile} from '../src/juniper-paint.js'
import {height} from '../src/street-surface.js'
import {southBlock,pumpHouse} from '../src/south-ridge.js'
import {night} from '../src/daylight.js'

function* district(){
  for(let row=0;row<3;row++)for(let lot=0;lot<4;lot++){
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const layout=frontageLot(row,lot,sx,sz)
      if(southBlock(layout.x,layout.z)!==pumpHouse)yield layout
    }
  }
}
function cell(uv){
  return uv.x===0?-1:Math.floor(uv.x*4)+4*Math.floor(uv.y*4)
}
function visible(meshes,origin,outward){
  const ray=new Raycaster(origin,outward.clone().negate(),0,5)
  const hit=ray.intersectObjects(meshes,false)[0]
  return hit?cell(hit.uv):-1
}

test('44 ridge shells fit the collision footprint and have matching roof and light bounds',()=>{
  const counts={shop:0,garage:0,walkup:0}
  for(const layout of district()){
    const {x,y,z,kind,width,shellHeight}=layout
    counts[kind]++
    const bounds=southBlock(x,z)
    const {shell,detail}=frontage(layout)
    let top=-Infinity
    for(const g of [shell,detail]){
      const {position,color,uv,normal}=g.attributes
      assert.equal(color.count,position.count)
      assert.equal(uv.count,position.count)
      assert.equal(normal.count,position.count)
      g.computeBoundingBox()
      const {min,max}=g.boundingBox
      assert.ok(min.x>=bounds.left&&max.x<=bounds.right)
      assert.ok(min.z>=bounds.front&&max.z<=bounds.back)
      top=Math.max(top,max.y)
      assert.ok([...g.index.array].every(i=>i<position.count))
    }
    assert.equal(width,14.4)
    assert.ok(Math.abs(top-y-shellHeight)<.0001)
  }
  assert.deepEqual(counts,{shop:11,garage:11,walkup:22})
})

test('all doors and all side panes remain visible with and without the 116m detail layer',()=>{
  const material=new MeshStandardMaterial()
  const lit=new Set(),dark=new Set()
  for(const layout of district()){
    const {x,y,z,sx,sz,kind,floors}=layout
    const {shell,detail}=frontage(layout)
    const far=[new Mesh(shell,material)],near=[...far,new Mesh(detail,material)]
    const corner=kind==='shop'
    const normal=new Vector3(corner?sx:0,0,sz).normalize()
    const eye=new Vector3(x+(corner?sx*6.36:0),0,z+sz*(corner?6.36:7.2)).addScaledVector(normal,2)
    eye.y=height(eye.x,eye.z)+1.75
    for(const meshes of [near,far]){
      assert.equal(visible(meshes,eye,normal),tile.door,'entrance at '+x+','+z)
      if(kind==='garage'){
        const gate=eye.clone()
        gate.x-=sz*4.032
        assert.equal(visible(meshes,gate,normal),tile.garage)
      }
      for(let k=0;k<floors;k++)for(const n of [-1,0,1]){
        const origin=new Vector3(x+sx*8.9,y+1.73+k*3.1,z+4.032*n)
        const pane=visible(meshes,origin,new Vector3(sx,0,0))
        if(corner&&k===0)assert.ok(pane>=tile.display&&pane<tile.brick)
        else{
          assert.ok(pane>=0&&pane<tile.door,'pane at '+origin.toArray())
          if(k>0)(pane>=4?lit:dark).add(k)
        }
      }
    }
  }
  assert.deepEqual([...lit].sort(),[1,2,3,4])
  assert.deepEqual([...dark].sort(),[1,2,3,4])
})

test('ridge paint shares the live night mix and one atlas across compilations',()=>{
  const material=new MeshStandardMaterial({vertexColors:true})
  frontagePaint(material)
  function compile(){
    const shader={...ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.juniperNight,night)
    assert.ok(shader.fragmentShader.includes('totalEmissiveRadiance+=occupant*juniperNight'))
    return shader.uniforms.juniperAtlas
  }
  assert.equal(compile(),compile())
})
