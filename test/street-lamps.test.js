import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {streetLamps} from '../src/street-lamps.js'
import {night} from '../src/daylight.js'
import {props} from '../src/props.js'
import {cableMarkers} from '../src/cable-stops.js'
import {height} from '../src/street-surface.js'

const position=p=>p.x.toFixed(3)+','+p.z.toFixed(3)

test('all lamp heads and signal lenses coincide with the generated street hardware',t=>{
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const gradient={addColorStop(){}}
  const context={
    createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    fillRect(){},strokeRect(){},beginPath(){},arc(){},ellipse(){},moveTo(){},
    lineTo(){},quadraticCurveTo(){},fill(){},stroke(){},setTransform(){},fillText(){}
  }
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-320,320,320,-320,.06,2000)
  camera.position.set(0,600,0)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  props(scene,height)
  scene.onBeforeRender(null,scene,camera)
  const plates=scene.children.find(m=>m.isInstancedMesh&&m.material.isMeshBasicMaterial&&
    m.geometry.type==='BoxGeometry')
  const signs=scene.children.find(m=>!m.isInstancedMesh&&m.material?.map?.image?.height===2048)
  const expectedHeads=new Map(),expectedLenses=new Map()
  const matrix=new T.Matrix4(),point=new T.Vector3()
  for(let i=0;i<plates.count;i++){
    plates.getMatrixAt(i,matrix)
    point.setFromMatrixPosition(matrix)
    expectedHeads.set(position(point),point.y-.0275)
  }
  const {position:p,color}=signs.geometry.attributes
  let passive=0
  for(let i=0;i<p.count;i+=4){
    const width=Math.hypot(p.getX(i+1)-p.getX(i),p.getZ(i+1)-p.getZ(i))
    // Traffic and walk indicators keep their full intensity. Names and
    // parking restrictions are painted plates, with a legibility floor.
    if(width<.45)assert.equal(color.getX(i),1)
    else{
      assert.ok(color.getX(i)>.16&&color.getX(i)<.9)
      passive++
    }
    if(Math.abs(p.getY(i+2)-p.getY(i)-1.22)>.001)continue
    point.set((p.getX(i)+p.getX(i+3))/2,(p.getY(i)+p.getY(i+3))/2,(p.getZ(i)+p.getZ(i+3))/2)
    expectedLenses.set(position(point),point.y)
  }
  assert.equal(expectedHeads.size,144)
  assert.equal(expectedLenses.size,328)
  assert.ok(passive>0)
  cableMarkers(scene)
  const panels=scene.getObjectByName('Hyde cable car signs')
  assert.ok(panels.geometry.attributes.color.array.every(v=>v>.16&&v<.9))
  const lamps=streetLamps(scene)
  const {centerAt,facing}=scene.getObjectByName('Streetlamp and signal halos').geometry.attributes
  const brackets=scene.getObjectByName('Enamel crossing lights')
  for(const x of [-180,0,180])for(const z of [-180,0,180]){
    camera.position.set(x,45,z)
    lamps.update(camera,0)
    for(let i=0;i<brackets.count;i++){
      brackets.getMatrixAt(i,matrix)
      point.set(Math.SQRT2*1.38,6.57,0).applyMatrix4(matrix)
      expectedHeads.set(position(point),point.y)
    }
  }
  assert.equal(expectedHeads.size,308)
  for(let i=0;i<centerAt.count;i++){
    const signal=facing.getX(i)||facing.getY(i)
    const center=position(point.fromBufferAttribute(centerAt,i))
    const expected=signal?expectedLenses:expectedHeads
    assert.ok(Math.abs(expected.get(center)-point.y)<1e-4,center)
    expected.delete(center)
  }
  assert.equal(expectedHeads.size+expectedLenses.size,0)
})

test('the tiled light list never omits a contributor, including at Hyde and Lombard',()=>{
  const scene=new T.Scene()
  const {uniforms}=streetLamps(scene)
  const {data,width,height}=uniforms.streetLightGrid.value.image
  const capacity=width/height
  const counts=new Uint8Array(height*height)
  const {centerAt,facing}=scene.getObjectByName('Streetlamp and signal halos').geometry.attributes
  for(let i=0;i<centerAt.count;i++){
    if(facing.getX(i)||facing.getY(i))continue
    const x=centerAt.getX(i),z=centerAt.getZ(i)
    const a=Math.floor(x/4)+height/2,b=Math.floor(z/4)+height/2
    for(let j=b-5;j<=b+5;j++)for(let k=a-5;k<=a+5;k++){
      const u=(k-height/2)*4,v=(j-height/2)*4
      if((x-T.MathUtils.clamp(x,u,u+4))**2+(z-T.MathUtils.clamp(z,v,v+4))**2>=400)continue
      const cell=j*height+k
      counts[cell]++
      const first=cell*capacity*4
      let found=false
      for(let m=first;m<first+4*capacity;m+=4)
        if(data[m]===x&&data[m+2]===z&&data[m+1]===centerAt.getY(i)&&data[m+3])found=true
      assert.ok(found)
    }
  }
  assert.ok(Math.max(...counts)<=capacity)
  let total=0
  for(let i=3;i<data.length;i+=4)if(data[i])total++
  assert.equal(total,counts.reduce((a,b)=>a+b,0))
})

test('one halo batch tracks the district clock, quality changes and daylight',t=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const saved=night.value
  t.after(()=>{night.value=saved})
  const lamps=streetLamps(scene)
  const [metal,glow]=scene.children
  assert.ok(metal.isInstancedMesh&&metal.userData.nightReflection)
  assert.ok(glow.material.depthTest&&!glow.material.depthWrite&&glow.userData.nightReflection)
  night.value=0
  lamps.update(camera,0)
  const full=metal.count
  assert.ok(!glow.visible)
  scene.userData.graphics={name:'air'}
  night.value=.42
  lamps.update(camera,67.8)
  assert.ok(glow.visible&&metal.count<full&&metal.count>0)
  assert.equal(glow.material.uniforms.streetNight,night)
  assert.equal(glow.material.uniforms.streetClock,lamps.uniforms.streetClock)
  assert.equal(lamps.uniforms.streetClock.value,67.8)
  const version=metal.instanceMatrix.version
  camera.position.x=2
  lamps.update(camera,68)
  assert.equal(metal.instanceMatrix.version,version)
  assert.equal(lamps.uniforms.streetClock.value,68)
})
