import assert from 'node:assert/strict'
import test from 'node:test'
import {MeshPhysicalMaterial,Raycaster,Scene,ShaderLib,Vector3} from 'three'
import {night} from '../src/daylight.js'
import {districtLight} from '../src/district-light.js'
import {displayLighting} from '../src/juniper-light.js'
import {tile} from '../src/juniper-paint.js'
import {resetObstacles} from '../src/obstacles.js'
import {southScenery} from '../src/south-scenery.js'
import {districtWeather} from '../src/weather.js'
import {wetPaving} from '../src/wet-paving.js'

function compile(material){
  const shader={...ShaderLib.physical,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

test('display lighting shares the night mix and reuses one uniform array across weather changes',()=>{
  const sidewalk=new MeshPhysicalMaterial(),weather=districtWeather('clear')
  wetPaving({sidewalk},weather)
  const base=compile(sidewalk)
  displayLighting(sidewalk)
  const key=sidewalk.customProgramCacheKey()
  const {uniforms,fragmentShader}=compile(sidewalk)
  const added=Object.keys(uniforms).filter(k=>!(k in base.uniforms))
  assert.deepEqual(added,['displays'])
  assert.equal(uniforms.displays.value.byteLength,1344)
  assert.equal(uniforms.pavingNight,night)
  assert.equal(uniforms.pavingWet,weather.wet)
  weather.transition('rain',true)
  const wet=compile(sidewalk)
  assert.equal(sidewalk.customProgramCacheKey(),key)
  assert.equal(wet.fragmentShader,fragmentShader)
  assert.equal(wet.uniforms.displays.value,uniforms.displays.value)
})

test('Juniper pavement receives light from the 66 exposed displays only',t=>{
  const previous=globalThis.document
  t.after(()=>{
    resetObstacles()
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})})}
  const weather=districtWeather('rain'),scene=new Scene()
  scene.userData={weather,sunDirection:new Vector3(-.24,.335,-1).normalize()}
  const sidewalk=new MeshPhysicalMaterial(),asphalt=new MeshPhysicalMaterial()
  southScenery(scene,wetPaving({sidewalk,asphalt},weather))
  districtLight(scene)

  const {uniforms,fragmentShader}=compile(sidewalk)
  const panes=uniforms.displays.value
  assert.equal(compile(asphalt).uniforms.displays,undefined)
  assert.equal(uniforms.afterDark,night)
  assert.match(fragmentShader,/if\(d<=0\. \|\| d>=5\.8\)return 0\.;/)
  assert.match(fragmentShader,/pavingAbsorption-.*afterDark>\.001.*afterDark\*light\*diffuseColor.rgb/s)
  assert.match(fragmentShader,/districtSun\(getShadow/)

  // A point in front of every registered rectangle must first hit its
  // visible glass, at the recorded depth, even on the mirrored corners.
  const mesh=scene.getObjectByName('Juniper scenery')
  const ray=new Raycaster(new Vector3(),new Vector3(),0,2)
  const seen=new Set()
  for(let block=0;block<12;block++){
    const k=block*28
    if(block===10){
      assert.ok(panes.slice(k,k+28).every(v=>v===0),'Waterworks has no shop')
      continue
    }
    const [x,z,sx,sz]=panes.subarray(k,k+4)
    for(let i=0;i<6;i++){
      const [left,right,sill,head]=panes.subarray(k+4+i*4,k+8+i*4)
      const mid=(left+right)/2, y=(sill+head)/2
      const normal=i<3?new Vector3(0,0,sz):new Vector3(sx,0,0)
      const center=i<3?new Vector3(mid,y,z):new Vector3(x,y,mid)
      ray.ray.origin.copy(center).add(normal)
      ray.ray.direction.copy(normal).negate()
      const hit=ray.intersectObject(mesh,false)[0]
      assert.ok(hit && Math.abs(hit.distance-1)<.0001)
      const cell=Math.floor(hit.uv.x*4)+4*Math.floor(hit.uv.y*4)
      assert.ok(cell>=tile.display && cell<tile.brick)
      assert.ok(hit.face.normal.dot(normal)>.999)
      const pos=mesh.geometry.attributes.position
      for(const index of [hit.face.a,hit.face.b,hit.face.c]){
        assert.ok([sill,head].includes(pos.getY(index)))
        assert.ok([left,right].includes(i<3?pos.getX(index):pos.getZ(index)))
      }
      seen.add(hit.face.a)
    }
  }
  assert.equal(seen.size,66)
})
