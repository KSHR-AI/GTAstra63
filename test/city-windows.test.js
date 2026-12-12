import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {buildings} from '../src/buildings.js'
import {cityMaterial} from '../src/city-windows.js'
import {districtWeather} from '../src/weather.js'
import {selectGraphics} from '../src/graphics.js'

function compile(material){
  const {vertexShader,fragmentShader}=T.ShaderLib.lambert
  const shader={uniforms:{},vertexShader,fragmentShader}
  material.onBeforeCompile(shader)
  return shader
}

test('generic windows track the same district weather through transitions and default to clear',()=>{
  const dry=compile(cityMaterial(null,true,false,.12,3.55)).uniforms
  for(const name of ['cityWet','cityRain','cityCloud','cityMist'])assert.equal(dry[name].value,0)
  const weather=districtWeather('clear')
  const {uniforms}=compile(cityMaterial(null,false,true,.58,3.8,weather))
  assert.equal(uniforms.cityCount.value,5)
  assert.equal(uniforms.cityShop.value,false)
  for(const key of ['wet','rain','cloud','mist']){
    const name='city'+key[0].toUpperCase()+key.slice(1)
    assert.equal(uniforms[name],weather[key])
  }
  weather.transition('rain',true)
  assert.equal(uniforms.cityRain.value,1)
  weather.transition('fog',true)
  assert.equal(uniforms.cityMist.value,1)
  assert.equal(uniforms.cityRain.value,0)
})

test('city interiors fit the unused portion of the bay row on the existing instanced wall',t=>{
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const ctx={createLinearGradient:()=>({addColorStop(){}}),save(){},translate(){},rotate(){},
    beginPath(){},rect(){},clip(){},restore(){},fillRect(){},fillText(){},
    getImageData:()=>({data:new Uint8ClampedArray(0)}),putImageData(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,16/9,.1,220)
  scene.userData.weather=districtWeather('fog')
  const sites=[
    {x:30,z:79.6,shop:true,angle:Math.PI,y:0},
    {x:90,z:40.4,downtown:true,angle:0,y:0},
    {x:150,z:40.4,downtown:true,shop:true,angle:0,y:0}
  ]
  buildings(scene,sites)
  assert.equal(scene.children.length,sites.length*2)
  for(const [i,site] of sites.entries()){
    const shell=scene.children[i*2],near=scene.children[i*2+1]
    assert.equal(shell.material,near.material)
    const {uniforms}=compile(shell.material)
    assert.equal(uniforms.cityMist,scene.userData.weather.mist)
    assert.equal(shell.material.map.image.width,512)
    assert.equal(shell.material.map.image.height,1024)
    for(const mesh of [near,shell]){
      const {uv,position,normal}=mesh.geometry.attributes
      assert.ok(uv.array.every(v=>v>=0 && v<=1))
      assert.ok(normal.array.every(Number.isFinite))
      for(let j=0;j<position.count;j++){
        assert.ok(Math.abs(position.getX(j))<5.13 && Math.abs(position.getZ(j))<5.56)
        const x=uv.getX(j)*512,y=(1-uv.getY(j))*1024
        assert.ok(x<106 || y<407 || y>593)
      }
    }
    for(const quality of ['air','max']){
      scene.userData.graphics=selectGraphics(quality)
      camera.position.set(site.x,2,site.z+Math.cos(site.angle)*46)
      camera.lookAt(site.x,6,site.z)
      camera.updateMatrixWorld()
      scene.onBeforeRender(null,scene,camera)
      assert.ok(shell.visible)
      assert.equal(near.visible,quality==='max')
    }
  }
})
