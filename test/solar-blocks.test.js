import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cycleMix,solarDirection} from '../src/city-time.js'
import {fixedArc,sunset} from '../src/daylight.js'
import {buildingDepth,districtLight} from '../src/district-light.js'
import {streetShade} from '../src/street-shade.js'
import {districtWeather} from '../src/weather.js'
import {height} from '../src/street-surface.js'

const V=T.Vector3
const grade=height(0,0)
const walls=[new T.Box3(new V(-5,grade-2,-6),new V(5,grade+15,6))]
const day=solarDirection(17,new V()),low=solarDirection(18.75,new V())
const texture=streetShade(walls,buildingDepth(walls,day,low))
const [mask,roofs,faces]=texture.mipmaps

// The field occupies the first 832 rows at full resolution, with a fixed (-320,-320) origin.
function read({width,data},x,z){
  const i=Math.floor(width*(x/640+.5)),j=Math.floor(width*(z/640+.5))
  const offset=4*(j*width+i)
  return data.slice(offset,offset+4)
}

test('moving shadows and bounce share a single filtered sampler with the fixed street map',()=>{
  assert.equal(mask,texture.image)
  assert.equal(texture.generateMipmaps,false)
  assert.equal(texture.minFilter,T.LinearMipmapNearestFilter)
  assert.deepEqual(texture.mipmaps.map(m=>[m.width,m.height]),[[640,1040],[320,520],[160,260]])
  assert.equal(roofs.data.byteLength+faces.data.byteLength,832000)
  assert.deepEqual(mask.data.subarray(0,640*832*4),streetShade(walls).image.data)
})

test('the moving shadow field preserves half-cell coverage and softens longer rays',()=>{
  const center=read(roofs,1,1)
  assert.ok(Math.abs(center[0]*.5-(grade+15))<=.25)
  assert.equal(center[1],255)
  const edge=read(roofs,5,1)
  assert.equal(edge[1],128)
  assert.ok(Math.abs(edge[0]*2-center[0])<=1)
  assert.equal(edge[3],255)
  const outside=read(roofs,-7,-1)
  assert.equal(outside[1],0)
  assert.equal(outside[3],128)
  assert.deepEqual(read(roofs,9,1),new Uint8Array(4))
})

test('sunlit sides of a block exchange direction between morning and evening',()=>{
  const morning=solarDirection(6,new V())
  const bounce=(x,z,direction)=>{
    const [east,south,west,north]=read(faces,x,z)
    return east*Math.max(0,direction.x)+south*Math.max(0,direction.z)+
      west*Math.max(0,-direction.x)+north*Math.max(0,-direction.z)
  }
  for(const [x,z] of [[10,2],[2,10]]){
    assert.ok(bounce(x,z,morning)>0)
    assert.equal(bounce(x,z,low),0)
    assert.ok(bounce(-x,-z,low)>0)
    assert.equal(bounce(-x,-z,morning),0)
    assert.equal(bounce(x*5,z*5,morning),0)
  }
  assert.ok(bounce(10,2,morning)>bounce(18,2,morning))
  assert.equal(bounce(2,2,morning),0)
})

test('receivers share the live light vector and clock with no new samplers or rebakes',()=>{
  const scene=new T.Scene(),direction=day.clone()
  scene.userData={weather:districtWeather('clear'),sunDirection:direction,sunPath:[day,low]}
  const materials={standard:new T.MeshStandardMaterial(),lambert:new T.MeshLambertMaterial(),
    phong:new T.MeshPhongMaterial()}
  const mesh=new T.Mesh(new T.BoxGeometry(),Object.values(materials))
  mesh.receiveShadow=true
  scene.add(mesh)
  districtLight(scene)
  let sky
  for(const [name,material] of Object.entries(materials)){
    const shader={...T.ShaderLib[name],uniforms:{}}
    material.onBeforeCompile(shader)
    const {fragmentShader,uniforms}=shader
    sky??=uniforms.skyMask.value
    assert.equal(uniforms.skyMask.value,sky)
    assert.equal(uniforms.districtCycle,cycleMix)
    assert.equal(uniforms.presetHorizon,fixedArc)
    assert.equal(uniforms.horizonWeight,sunset)
    assert.equal(uniforms.lightBearing.value,direction)
    assert.match(fragmentShader,/if\(farWeight<=0\.\)return local;[\s\S]+if\(districtCycle>0\.\)/)
    assert.match(fragmentShader,/if\(districtCycle>=1\.\)return mix\(local,moving,farWeight\)/)
    assert.match(fragmentShader,/textureLod\(skyMask,uv\*vec2\(1\.,\.8\),1\.\)/)
    assert.match(fragmentShader,/textureLod\(skyMask,location\*vec2\(1\.,\.8\),2\.\)/)
    const version=sky.version
    for(const h of [6,12,17,18.75,22])solarDirection(h,direction)
    assert.equal(sky.version,version)
  }
})
