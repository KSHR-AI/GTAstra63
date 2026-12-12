import test from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,Frustum,PerspectiveCamera,Raycaster,Scene,ShaderLib,Vector3} from 'three'
import {solarDirection} from '../src/city-time.js'
import {buildingDepth,districtLight} from '../src/district-light.js'
import {resetObstacles} from '../src/obstacles.js'
import {southScenery} from '../src/south-scenery.js'
import {height} from '../src/street-surface.js'
import {staticView} from '../src/visibility.js'
import {districtWeather} from '../src/weather.js'

const V=Vector3
const sun=hour=>solarDirection(hour,new V())
const slab=new V(-10,height(-10,404)+.15,404)

test('Juniper casts independently of the visible chunks on the Waterworks approach',t=>{
  const previous=globalThis.document
  t.after(()=>{
    resetObstacles()
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})})}
  const scene=new Scene(),light=new DirectionalLight()
  light.castShadow=true
  Object.assign(light.shadow.camera,{left:-44,right:44,bottom:-44,top:44,near:1,far:210})
  light.shadow.camera.updateProjectionMatrix()
  scene.add(light,light.target)
  scene.userData={weather:districtWeather('clear'),sunDirection:sun(17),sunPath:[sun(17),sun(18.75)]}
  southScenery(scene,{})
  const view=staticView(scene)
  const batch=scene.getObjectByName('Juniper shadow casters')
  assert.equal(view.walls.length,0,'light proxies must not hide visible chunks')
  assert.equal(view.lightWalls.length,46,'44 apartments plus the hall and tower')
  assert.equal(batch.castShadow,true)
  assert.equal(batch.receiveShadow,false)
  assert.equal(batch.geometry.groups.length,0)
  assert.ok(batch.geometry.attributes.position.count/3<=2000)
  assert.equal(scene.getObjectByName('Juniper scenery').castShadow,false)
  assert.equal(scene.getObjectByName('Juniper Waterworks').castShadow,true)

  const camera=new PerspectiveCamera(68,16/9,.06,2000)
  function aim(z,forward){
    camera.position.set(-4,24,z)
    camera.lookAt(-4,24,z+forward)
    camera.updateMatrixWorld()
    light.target.position.copy(camera.position)
    light.position.copy(camera.position).addScaledVector(sun(17),104)
    scene.updateMatrixWorld()
    scene.onBeforeRender(null,scene,camera)
  }
  for(const forward of [1,-1]){
    aim(393,forward)
    assert.ok(batch.intersectsFrustum(view.shadow))
    assert.ok(!batch.intersectsFrustum(new Frustum()),'camera cannot draw the depth proxies')
    const hit=new Raycaster(slab,sun(17)).intersectObject(batch,false)[0]
    assert.ok(Math.abs(hit.point.y-29.37)<.01)
    assert.equal(new Raycaster(slab,sun(8)).intersectObject(batch,false).length,0)
  }
  // Noon canopy shadow beside the tree at (-11.6,402), away from its trunk.
  const root=new V(-11.6,height(-11.6,402)+.15,402)
  const patch=root.clone().addScaledVector(sun(12),-4).setY(root.y)
  const canopy=new Raycaster(patch,sun(12),0,7).intersectObject(batch,false)
  assert.ok(canopy.some(hit=>hit.point.y>root.y+2))
  aim(74,-1)
  assert.ok(!batch.intersectsFrustum(view.shadow),'no draw at Russian Hill')

  districtLight(scene)
  const shader={...ShaderLib.standard,uniforms:{}}
  scene.getObjectByName('Juniper scenery').material.onBeforeCompile(shader)
  const {skyMask,buildingDepth:depth,buildingProjection}=shader.uniforms
  const levels=skyMask.value.mipmaps
  const added=levels.reduce((sum,m)=>sum+m.data.byteLength,0)-640*800*4-625*1024
  assert.ok(added+batch.geometry.attributes.position.array.byteLength<=1024**2)
  const read=(level,x,z)=>{
    const {width,data}=levels[level]
    const i=4*(Math.floor((z+320)/2**level)*width+Math.floor((x+320)/2**level))
    return data.slice(i,i+4)
  }
  for(const z of [319,320,404,490]){
    const sample=read(0,-10,z)
    assert.ok(Math.abs(sample[3]*72/255-height(-9.5,z+.5))<.15)
  }
  assert.ok(read(0,-10,404)[0]>0,'sky occlusion beside the western wall')
  assert.equal(read(1,-21,381)[1],255,'cycle roof footprint')
  assert.ok(read(2,-10,402)[0]>0,'cycle wall return')
  const {width,data}=levels[0]
  const panel=(x,z)=>4*((832+(z+318)/4)*width+(x+318)/4)
  assert.equal(data[panel(-10,402)+3],Math.round(255*sun(17).y/6),'only the outer sample of the pavement kernel sees sunlight')
  assert.ok(data[panel(10,402)+3]>0,'open afternoon pavement')
  assert.ok(data[panel(10,402)]>0,'sunlight returned from the east block')
  const p=slab.clone().applyMatrix4(buildingProjection.value)
  const atlas=depth.value.image
  assert.ok(atlas.data[Math.floor(p.y*shader.uniforms.dayRows.value)*atlas.width+Math.floor(p.x*atlas.width)]>p.z+2.45)
})

test('fixed sunlight covers both ends of the playable grade without increasing atlas resolution',()=>{
  for(const hour of [12,17,18.75]){
    const {matrix,texture}=buildingDepth([],sun(hour))
    assert.equal(texture.image.width,1536)
    for(const [x,z] of [[-300,-300],[300,-300],[300,300],[-132,492],[132,492]]){
      const p=new V(x,height(x,z),z).applyMatrix4(matrix)
      assert.ok(p.x>.001&&p.x<.999&&p.y>.001&&p.y<.999,`outside at ${hour}, ${x}, ${z}`)
    }
  }
})
