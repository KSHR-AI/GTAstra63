import test from 'node:test'
import assert from 'node:assert/strict'
import {compileFunction} from 'node:vm'
import * as T from 'three'
import {cityHour,cycleMix} from '../src/city-time.js'
import {roomHours} from '../src/room-hours.js'
import {cityMaterial} from '../src/city-windows.js'
import {houseMaterial} from '../src/victorianPaint.js'
import {houses} from '../src/victorians.js'

// Run the scalar GLSL from the material in Node. Only the types and
// built-ins differ here, so the tests exercise the actual fade curves.
function evaluate(source,name){
  const code=source.slice(source.indexOf('float '+name+'('))
  const args=code.slice(code.indexOf('(')+1,code.indexOf(')')).replace(/(bool|float) /g,'').split(',')
  const body=code.slice(code.indexOf('{')+1,code.indexOf('\n  }')).replace(/float /g,'let ')
  return compileFunction(body,['fract','mix','max','smoothstep','cityHour','cycleMix',...args])
    .bind(null,x=>x-Math.floor(x),T.MathUtils.lerp,Math.max,(a,b,x)=>T.MathUtils.smoothstep(x,a,b))
}
const power=evaluate(roomHours,'roomPower')

test('occupancy follows shift changes, bedtime and the first early risers',()=>{
  function mean(hour,office){
    let sum=0
    for(let lot=0;lot<32;lot++)for(let room=0;room<32;room++)
      sum+=power(hour,1,0,room/32,lot/32,office)
    return sum/1024
  }
  assert.ok(mean(18,true)>mean(18,false)+.2)
  assert.ok(mean(21,false)>mean(18,false)+.2)
  assert.ok(mean(22,true)<mean(22,false)-.2)
  for(const office of [true,false]){
    const late=mean(3,office)
    assert.ok(late>.025 && late<.19)
    assert.ok(late<mean(6.5,office))
    assert.ok(mean(21,office)>mean(0,office))
  }
  assert.ok(mean(5.5,false)>mean(5.5,true)+.05)
})

test('individual lights fade across midnight and blend back to the exact fixed levels',()=>{
  for(const office of [true,false])for(let i=0;i<100;i++){
    const original=i/100
    const args=[original,i*.453%1,i*.781%1,office]
    assert.equal(power(0,1,...args),power(24,1,...args))
    assert.equal(power(3,0,...args),original)
    const atDusk=power(19,1,...args)
    assert.equal(power(19,.5,...args),.5*(original+atDusk))
    let last=power(17,1,...args)
    for(let minute=17*60+1;minute<=32*60;minute++){
      const value=power(minute/60%24,1,...args)
      assert.ok(value>=0 && value<=1)
      assert.ok(Math.abs(value-last)<.15)
      last=value
    }
  }
})

test('both the floor or address and the individual room stagger the changes',()=>{
  for(const office of [true,false])for(const sameFloor of [true,false]){
    const changes=new Set()
    for(let i=0;i<24;i++){
      const room=sameFloor?i/24:.4, address=sameFloor?.4:i/24
      let previous=power(17,1,0,room,address,office)
      for(let minute=17*60+5;minute<32*60;minute+=5){
        const next=power(minute/60%24,1,0,room,address,office)
        if(Math.abs(next-previous)>.15)changes.add(minute)
        previous=next
      }
    }
    assert.ok(changes.size>30)
    assert.ok([...changes].some(minute=>minute>27*60 && minute<28*60))
  }
})

test('shop, apartment, office and Victorian shaders share both clock bindings and existing samplers',t=>{
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    getImageData:()=>({data:new Uint8ClampedArray()})},{get:(target,key)=>target[key]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const compile=(material,samplers)=>{
    const shader={...T.ShaderLib.lambert,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.cityHour,cityHour)
    assert.equal(shader.uniforms.cycleMix,cycleMix)
    assert.equal(shader.fragmentShader.match(/uniform sampler/g)?.length??0,samplers)
    assert.ok(shader.fragmentShader.includes(roomHours))
    return shader.fragmentShader
  }
  const house=compile(houseMaterial(houses,new T.Texture()),2)
  assert.match(house,/roomPower\(lit,vRoomKey,vHouse.w,false\)/)
  const city=compile(cityMaterial(new T.Texture(),true,true,.12,3.8),0)
  assert.match(city,/roomPower\(on,key,suite,true\)/)
  assert.match(city,/roomPower\(on,key,vCity.x,false\)/)
  const shop=evaluate(city,'displayPower')
  assert.equal(shop(3,0,.1),1)
  assert.ok(shop(22,1,.1)<shop(22,1,.9))
  assert.ok(shop(3,1,.1)>0)
  assert.equal(shop(24,1,.89),shop(0,1,.89))
})
