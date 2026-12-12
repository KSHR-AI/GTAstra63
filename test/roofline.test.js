import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {buildings} from '../src/buildings.js'
import {roofline} from '../src/roofline.js'
import {houses} from '../src/victorians.js'
import {skyline} from '../src/skyline.js'
import {selectGraphics} from '../src/graphics.js'
import {staticView} from '../src/visibility.js'

test('fittings follow each rotated and scaled roof without intruding on the street or the landmark crowns',()=>{
  const matrix=new T.Matrix4().makeRotationY(-Math.PI/2).setPosition(30,19,-40.4)
  matrix.elements[5]=1.047
  const inverse=matrix.clone().invert(),p=new T.Vector3()
  for(const flag of ['corner','wharf']){
    assert.equal(roofline([{[flag]:true,items:[matrix]}]),undefined)
  }
  for(const downtown of [false,true])for(const [index,style] of (downtown?skyline:houses).entries()){
    const roof=downtown?.58+style.stories*style.rise:undefined
    const mesh=roofline([{index,downtown,roof,items:[matrix]}])
    if(style.roof==='deco'){
      assert.equal(mesh,undefined)
      continue
    }
    const {position,uv,normal}=mesh.geometry.attributes
    const base=downtown?roof+.425:1.12+style.rise*3+.351
    const deck=style.roof==='terrace'?2.71:style.roof==='loggia'?3.13:0
    let floor=Infinity
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(inverse)
      assert.ok(Math.abs(p.x)<4.91&&Math.abs(p.z)<5)
      floor=Math.min(floor,p.y)
      assert.ok(Math.abs(p.fromBufferAttribute(normal,i).length()-1)<1e-5)
      assert.ok(uv.getX(i)>0&&uv.getX(i)<1&&uv.getY(i)>0&&uv.getY(i)<1)
    }
    assert.ok(Math.abs(floor-base-deck)<1e-5)
    assert.equal(mesh.castShadow,false)
  }
})

function canvas(t){
  const old=globalThis.document
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old})
  const gradient=()=>({addColorStop(){}})
  const ctx={createLinearGradient:gradient,createRadialGradient:gradient,save(){},translate(){},rotate(){},
    clearRect(){},bezierCurveTo(){},ellipse(){},fill(){},stroke(){},moveTo(){},quadraticCurveTo(){},drawImage(){},
    beginPath(){},rect(){},clip(){},restore(){},fillRect(){},fillText(){},
    getImageData:(_x,_y,w)=>({data:new Uint8ClampedArray(w===128?128*128*4:0).fill(225)}),putImageData(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
}

test('address variation is stable under reordering and leaves the building stream and wall occluders intact',t=>{
  canvas(t)
  const plots=[-90,-40.4,-30,-19.6,19.6,30,40.4,90].map(x=>({x,z:-40.4,shop:true,angle:0,y:.16}))
  const items=plots.map(({x,y,z})=>new T.Matrix4().setPosition(x,y,z))
  function heights(order){
    const g=roofline(order.map(m=>({items:[m],shop:true,index:1,roof:10}))).geometry
    const p=g.attributes.position,heights=new Map()
    for(let i=0;i<p.count;i++){
      const lot=plots.find(({x})=>Math.abs(x-p.getX(i))<5)
      heights.set(lot.x,Math.max(heights.get(lot.x)??0,p.getY(i)))
    }
    return heights
  }
  const tops=heights(items)
  assert.ok(new Set(tops.values()).size>=4)
  assert.deepEqual(tops,heights(items.reverse()))

  const camera=new T.PerspectiveCamera(55,16/9,.1,200)
  camera.position.y=2
  camera.lookAt(0,13,-40)
  camera.updateMatrixWorld()
  const plain=new T.Scene(),district=new T.Scene()
  buildings(plain,plots)
  buildings(district,plots,()=>0)
  assert.deepEqual(staticView(plain).walls,staticView(district).walls)
  const mesh=district.getObjectByName('Rooftops')
  assert.ok(mesh.geometry.index.count/3<=plots.length*40)
  assert.equal(district.children.length,plain.children.length+1)
  const streams=scene=>scene.children.filter(m=>m.userData.streetReflection)
    .map(m=>m.instanceMatrix.array.slice(0,m.count*16))
  for(const name of ['air','max']){
    for(const scene of [plain,district]){
      scene.userData.graphics=selectGraphics(name)
      scene.onBeforeRender(null,scene,camera)
    }
    assert.deepEqual(streams(plain),streams(district))
    assert.ok(mesh.geometry.drawRange.count>0)
  }
  camera.rotation.set(0,Math.PI,0)
  camera.updateMatrixWorld()
  district.onBeforeRender(null,district,camera)
  assert.equal(mesh.geometry.drawRange.count,0)
})

test('starting at sunset and transitioning from day bake identical street elevations',t=>{
  canvas(t)
  const day=new T.Vector3(.5,.34,-.72).normalize(),evening=new T.Vector3(-.71,.2,.68).normalize()
  function bake(sunDirection,sunPath){
    const scene=new T.Scene()
    Object.assign(scene.userData,{sunDirection,sunPath,streetEnv:new T.Texture()})
    buildings(scene,[19.6,-19.6].map(x=>({x,z:40.4,y:40,angle:-Math.sign(x)*Math.PI/2})))
    const material=scene.children.find(m=>m.userData.streetReflection).material
    const shader={...T.ShaderLib.lambert,uniforms:{}}
    material.onBeforeCompile(shader)
    return shader.uniforms.streetFaces.value.image.data
  }
  const baseline=bake(day),sunset=bake(evening,[day,evening]),other=bake(evening)
  assert.ok(baseline.some((v,i)=>v!==other[i]))
  assert.ok(baseline.every((v,i)=>v===sunset[i]))
})
