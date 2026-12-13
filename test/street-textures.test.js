import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {asphaltMap,streetMaterials} from '../src/street-materials.js'
import {streetReflections} from '../src/reflections.js'

// Supply neutral paving and warm track samples in place of 2D rasterization.
// Keep the actual seeded wear, paint loss and aggregate generation.
function district(){
  const original=globalThis.document, source=new Map()
  const ctx={
    save(){},restore(){},scale(){},translate(){},rotate(){},clip(){},
    arc(){},ellipse(){},fill(){},fillRect(){},beginPath(){},moveTo(){},
    lineTo(){},rect(){},bezierCurveTo(){},stroke(){},putImageData(){},
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}}),
    getImageData(x,y,w,h){
      const data=new Uint8ClampedArray(w*h*4)
      if(w<1024)return {data}
      const base=w===2048?198:232
      data.fill(base)
      for(let i=0;i<data.length;i+=4){
        data[i+3]=255
        if(w===2048 && (i&8)){
          data[i]=148
          data[i+1]=146
          data[i+2]=144
        }
      }
      source.set(w,data)
      return {data}
    }
  }
  try{
    globalThis.document={createElement:()=>({getContext:()=>ctx})}
    const weather={wet:{value:.5},pavement:{image:{value:new T.Texture()}}}
    return {source,materials:streetMaterials(weather)}
  }finally{
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  }
}

function compile(material,base=T.ShaderLib.physical){
  const shader={...base,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

const {source,materials}=district()

test('asphalt filters surface relief by projected grain size before wet shading',()=>{
  for(const name of ['asphalt','patch']){
    const material=materials[name]
    assert.equal(material.roughnessMap,materials.asphalt.bumpMap)
    const {vertexShader,fragmentShader}=compile(material)
    assert.match(vertexShader,/vRoughnessMapUv = mat2\([^)]+\)\*vRoughnessMapUv/)
    assert.match(fragmentShader,/grainSlope\*resolved/)
    const slope=fragmentShader.indexOf('dFdx(grainHeight)')
    assert.ok(slope>=0 && slope<fragmentShader.indexOf('float film='))
    assert.doesNotMatch(fragmentShader,/dHdxy_fwd\(\)|textureGrad\(roughnessMap/)
  }
})

test('foot-level grain uses a single filtered sample of each existing finish before rain and lighting',()=>{
  for(const name of ['white','yellow','sidewalk','rail']){
    const material=materials[name]
    assert.equal(material.roughnessMap,name==='rail'?material.metalnessMap:materials.asphalt.bumpMap)
    const {fragmentShader}=compile(material)
    const gradient=fragmentShader.indexOf('dFdx(grainUV)')
    const gate=fragmentShader.indexOf('if(reach>0.)')
    const sample=fragmentShader.indexOf('textureGrad(roughnessMap')
    const wet=fragmentShader.indexOf(name==='rail'?'diffuseColor.rgb*=1.-pavingWet':'float film=')
    assert.ok(gradient>=0 && gradient<gate && gate<sample && sample<wet,name)
    assert.equal(fragmentShader.lastIndexOf('textureGrad(roughnessMap'),sample)
  }
})

test('asphalt and markings preserve full-resolution masks with half the texture bytes',()=>{
  const {asphalt,white,yellow,patch,sidewalk}=materials
  assert.equal(white.map,yellow.map)
  assert.equal(sidewalk.map.colorSpace,T.SRGBColorSpace)
  assert.equal(patch.map.colorSpace,T.SRGBColorSpace)
  const linear=Array.from({length:256},(_,i)=>new T.Color(i*0x010101).r)
  let bytes=0
  for(const [material,size] of [[asphalt,2048],[white,1024]]){
    const {map}=material
    const {width,height,data}=map.image
    const pixels=source.get(size)
    assert.deepEqual([width,height,data.length],[size,size,2*size*size])
    assert.equal(map.format,T.RGFormat)
    assert.equal(map.colorSpace,T.NoColorSpace)
    assert.equal(map.flipY,true)
    assert.equal(map.generateMipmaps,true)
    assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
    assert.equal(map.magFilter,T.LinearFilter)
    assert.equal(map.anisotropy,8)
    assert.equal(map.wrapS,T.RepeatWrapping)
    assert.equal(map.wrapT,T.RepeatWrapping)
    bytes+=data.byteLength
    let holes=0
    for(let i=0;i<data.length;i+=2){
      const a=pixels[i*2+3]
      if(data[i+1]!==a)assert.fail('wear or paint coverage changed')
      if(!a)holes++
      const light=a ? .2126*linear[pixels[2*i]]+.7152*linear[pixels[2*i+1]]+.0722*linear[pixels[2*i+2]] : 0
      if(Math.abs(data[i]-255*light)>.501)assert.fail('linear brightness exceeds quantization error')
    }
    assert.ok(material===white ? holes>10000 : holes===0)
  }
  assert.equal(bytes,10*1024*1024)
  const road=compile(asphalt)
  assert.ok(road.fragmentShader.includes(asphaltMap))
  assert.match(road.fragmentShader,/float wear = roadSample.g/)
  assert.ok(!compile(patch).fragmentShader.includes(asphaltMap))
  for(const stripe of [white,yellow]){
    const paint=compile(stripe)
    assert.equal(paint.uniforms.streetWear.value,asphalt.map)
    assert.equal(paint.uniforms.streetMirror,road.uniforms.streetMirror)
    assert.match(paint.fragmentShader,/texture2D\(map,vMapUv\)\.rrrg/)
  }

  // The car's lower reflection uses an unlit road proxy with the same map.
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  scene.userData={graphics:{name:'max'},sunDirection:new T.Vector3(0,1,0)}
  scene.fog=new T.Fog(0xcccccc,1,200)
  const street=new T.Mesh(new T.PlaneGeometry(),asphalt)
  street.name='asphalt'
  scene.add(street,new T.DirectionalLight())
  const obj=new T.Group()
  obj.userData.reflectionMaterials=[]
  const car={obj,p:obj.position}
  let reflected
  const renderer={
    extensions:{has:()=>false},domElement:new EventTarget(),coordinateSystem:T.WebGLCoordinateSystem,
    getRenderTarget:()=>null,setRenderTarget(){},
    render(local){reflected=local.children.find(mesh=>mesh.material?.map===asphalt.map)?.material}
  }
  streetReflections(renderer,scene,camera,[car])(car)
  assert.ok(reflected?.isMeshBasicMaterial)
  assert.ok(compile(reflected,T.ShaderLib.basic).fragmentShader.includes(asphaltMap))
})
