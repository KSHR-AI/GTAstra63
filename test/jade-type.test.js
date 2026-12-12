import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Raycaster,ShaderLib,Vector3} from 'three'
import {jadeType} from '../src/jade-type.js'
import {night} from '../src/daylight.js'

const lots=Array.from({length:12},(_,id)=>({
  id,side:id%6<3?-1:1,sign:0x8a2916,chinese:'金松茶莊',english:'Golden Pine'
}))
const shops=lots.map(()=>new Group()),gate=new Group(),wet={value:.75}
jadeType(shops,gate,lots,{wet})

test('every facade, bracket, blade and arch shares one weather-aware sign material',()=>{
  const material=gate.children[0].material
  for(const group of [...shops,gate]){
    assert.equal(group.children.length,1)
    const mesh=group.children[0]
    assert.equal(mesh.material,material)
    assert.ok(mesh.userData.nightReflection)
    const g=mesh.geometry
    assert.ok(g.index.count/3<200)
    assert.ok(g.attributes.uv.array.every(x=>x>0&&x<1))
    for(let i=0;i<g.attributes.normal.count;i++){
      const n=new Vector3().fromBufferAttribute(g.attributes.normal,i)
      assert.ok(Math.abs(n.length()-1)<.00001)
    }
  }
  const shader={uniforms:{},fragmentShader:ShaderLib.lambert.fragmentShader}
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.jadeNight,night)
  assert.equal(shader.uniforms.jadeWet,wet)
  assert.match(shader.fragmentShader,/outgoingLight\+=jadeNight/)
})

function hit(group,x,y,z,dx,dz){
  const ray=new Raycaster(new Vector3(x,y,z),new Vector3(dx,0,dz))
  return ray.intersectObject(group)[0]
}

test('both approaches see upright, unmirrored text on the gate and projecting signs',()=>{
  for(const s of [1,-1]){
    const plaque=hit(gate,s,7.9,3*s,0,-s)
    assert.ok(Math.abs(plaque.point.z-s*1.009)<.0001)
    assert.ok(plaque.uv.x>.25&&plaque.uv.x<.5)
    for(const lot of lots){
      const shop=shops[lot.id]
      const left=hit(shop,5*s,8,1.79+s*.24,-s,0)
      const right=hit(shop,5*s,8,1.79-s*.24,-s,0)
      const top=hit(shop,5*s,9,1.79-s*.24,-s,0)
      assert.ok(left.uv.x>.5&&left.uv.x<right.uv.x)
      assert.ok(top.uv.y>right.uv.y)
      if(lot.id===0||lot.id===3)assert.ok(left.point.x*lot.side<0)
    }
  }
})

test('the lettering aligns with the transom and keeps the sidewalk clear',()=>{
  for(const shop of shops){
    const g=shop.children[0].geometry
    g.computeBoundingBox()
    assert.ok(g.boundingBox.min.y>=3.809)
    assert.ok(g.boundingBox.max.y<=10.8)
    assert.ok(g.boundingBox.max.z<=2.38)
    const sign=hit(shop,0,4.3,1,0,-1)
    assert.ok(sign.uv.x<.5)
    assert.ok(Math.abs(sign.point.z-.2)<1e-6)
  }
})
