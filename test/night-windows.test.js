import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {night} from '../src/daylight.js'
import {cityMaterial} from '../src/city-windows.js'
import {houseMaterial} from '../src/victorianPaint.js'
import {houses,victorian} from '../src/victorians.js'
import {shopMaterial} from '../src/shop-paint.js'
import {cornerShop} from '../src/shopfronts.js'

test('window lighting uses one continuous night binding on the original atlases',t=>{
  const prev=globalThis.document,initial=night.value
  t.after(()=>{
    night.value=initial
    if(prev===undefined)delete globalThis.document
    else globalThis.document=prev
  })
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    getImageData:()=>({data:new Uint8ClampedArray()})},{get:(target,key)=>target[key]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const reflection=new T.Texture()
  const materials=[
    [cityMaterial(new T.Texture({width:512,height:1024}),true,true,.12,3.8),512,1024],
    [houseMaterial(houses,reflection),2048,2048],
    [shopMaterial(reflection),1024,2048]
  ]
  for(const [material,w,h] of materials){
    const shader={...T.ShaderLib.lambert,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.equal(material.map.image.width,w)
    assert.equal(material.map.image.height,h)
    assert.equal(material.userData.nightReflection,true)
    assert.equal(shader.uniforms.windowNight,night)
    assert.match(shader.fragmentShader,/uniform float windowNight;/)
    assert.match(shader.fragmentShader,/if\(windowNight>0\.\)/)
    const version=material.version
    for(const n of [0,.31,.81,1,.16]){
      night.value=n
      assert.equal(shader.uniforms.windowNight.value,n)
      assert.equal(material.version,version)
    }
  }
})

test('all vertices of each real Victorian pane agree on the room and storey',()=>{
  for(const index of houses.keys()){
    const {mesh}=victorian(index)
    const {position,uv,normal}=mesh.attributes
    const pane=i=>uv.getY(i)>.25 && uv.getY(i)<.5
    const levels=new Set()
    // Keep the shader cut planes between sashes of every model, including
    // the unusually high or low bays and their basement windows.
    const room=i=>[Math.min(2,Math.floor((position.getY(i)-1.2)/3.49)),Math.floor(uv.getX(i)*8),
      normal.getX(i),normal.getZ(i)]
    for(let j=0;j<mesh.index.count;j+=3){
      const i=mesh.index.getX(j)
      if(!pane(i))continue
      levels.add(room(i)[0])
      for(const k of [1,2]){
        const other=mesh.index.getX(j+k)
        assert.ok(pane(other))
        assert.deepEqual(room(other),room(i))
      }
    }
    for(const y of [0,1,2])assert.ok(levels.has(y))
  }
})

test('the marquee light mask selects incandescent bulbs only at the Paloma',()=>{
  for(const index of [0,1,2]){
    const {detail}=cornerShop(index)
    const {color,position,uv}=detail.attributes
    let bulbs=0
    for(let i=0;i<color.count;i++){
      if(color.getX(i)<=1.6)continue
      assert.ok(uv.getX(i)>.875 && uv.getY(i)>.5 && uv.getY(i)<.5625)
      assert.ok(position.getY(i)>3.3 && position.getY(i)<4.35)
      bulbs++
    }
    if(index===0)assert.ok(bulbs>200)
    else assert.equal(bulbs,0)
  }
})
