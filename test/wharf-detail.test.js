import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,PerspectiveCamera,Scene,ShaderLib,Vector3} from 'three'
import {marketShed,wharfShop} from '../src/wharf-shops.js'
import {ground,height,wall} from '../src/world.js'
import {buildings} from '../src/buildings.js'
import {selectGraphics} from '../src/graphics.js'

test('all ten shops by Hyde stay behind the structural walls, including the blade brackets',()=>{
  const models=Array.from({length:6},(_,i)=>marketShed(i))
  const p=new Vector3()
  let shops=0
  for(const z of [-270,-259.6])for(const x of [-40.4,-30,-19.6,19.6,30,40.4]){
    const index=wharfShop(x,z)
    if(index===undefined)continue
    shops++
    const placement=new Matrix4().makeRotationY(z===-270?Math.PI:0).setPosition(x,height(x,z)+.15,z)
    const {mesh,detail}=models[index]
    for(const g of [mesh,detail]){
      const {position}=g.attributes
      for(let k=0;k<position.count;k++){
        p.fromBufferAttribute(position,k).applyMatrix4(placement)
        assert.ok(wall(p.x,p.z))
      }
    }
  }
  assert.equal(shops,10)
  assert.equal(wall(0,-270),false)
  assert.equal(wall(19.6,-275.25),false)
})

test('signed faces read in both directions and trim stays in the near mesh budget',()=>{
  for(let i=0;i<6;i++){
    const {mesh,detail}=marketShed(i)
    assert.ok(mesh.index.count/3<=1000)
    assert.ok(detail.index.count/3<=3800)
    const {normal,uv}=mesh.attributes
    const faces=new Set()
    for(let j=0;j<uv.count;j++){
      // The two enamel blade swatches occupy the middle of the bottom strip.
      const x=uv.getX(j)*1024
      if(x<=524 || x>=832 || uv.getY(j)>.085)continue
      faces.add(normal.getX(j))
    }
    assert.deepEqual(faces,new Set([-1,1]))
    for(const g of [mesh,detail]){
      const {position,normal,uv,color}=g.attributes
      for(const attr of [normal,uv,color]){
        assert.equal(attr.count,position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      const [a,b,c]=[new Vector3(),new Vector3(),new Vector3()]
      for(let j=0;j<g.index.count;j+=3){
        a.fromBufferAttribute(position,g.index.getX(j))
        b.fromBufferAttribute(position,g.index.getX(j+1)).sub(a)
        c.fromBufferAttribute(position,g.index.getX(j+2)).sub(a)
        assert.ok(b.cross(c).lengthSq()>1e-14)
      }
    }
  }
})

test('one atlas covers the shops, only their shells enter bay reflections and fittings drop out of range',t=>{
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const labels=[]
  const gradient=()=>({addColorStop(){}})
  const context={createLinearGradient:gradient,createRadialGradient:gradient,fillText:s=>labels.push(s),
    getImageData:()=>({data:new Uint8ClampedArray(0)}),putImageData(){},save(){},restore(){},
    beginPath(){},ellipse(){},lineTo(){},moveTo(){},rect(){},clip(){},strokeRect(){},stroke(){},
    fill(){},fillRect(){},translate(){}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const camera=new PerspectiveCamera(57,16/9,.1,300),scene=new Scene()
  buildings(scene,[-19.6,19.6].map(x=>({x,z:-270,shop:true,angle:Math.PI})),height)
  const shells=scene.children.filter(m=>m.userData.bayReflection)
  const trim=scene.children.filter(m=>!m.userData.bayReflection)
  assert.equal(shells.length,2)
  assert.equal(trim.length,2)
  const material=shells[0].material
  assert.ok(scene.children.every(m=>m.material===material))
  assert.equal(material.map.image.width,1024)
  assert.equal(material.map.image.height,2048)
  for(const name of ['TIDEFIN FISH CO.','COVE & CRATE','LOCAL CATCH   •   CUT TO ORDER','FARM PRODUCE   •   FLOWERS']){
    assert.ok(labels.includes(name))
  }
  const shader={fragmentShader:ShaderLib.lambert.fragmentShader,uniforms:{}}
  material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/getIBLRadiance/)
  assert.deepEqual(shader.uniforms,{})
  for(const quality of ['air','max'])for(const distance of [20,46,58,20]){
    const graphics=scene.userData.graphics=selectGraphics(quality)
    camera.position.set(19.6,ground(19.6,-270-distance)+1.6,-270-distance)
    camera.lookAt(19.6,3.5,-270)
    camera.updateMatrixWorld()
    scene.onBeforeRender(null,scene,camera)
    assert.ok(shells[1].visible)
    assert.equal(trim[1].visible,distance<graphics.detailRadius)
    assert.equal(trim[1].castShadow,graphics.detailShadows)
  }
})
