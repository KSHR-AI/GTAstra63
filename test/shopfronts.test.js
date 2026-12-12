import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,PerspectiveCamera,Raycaster,Scene,ShaderLib,Texture,Vector3} from 'three'
import {buildings} from '../src/buildings.js'
import {cornerAddress,cornerMatrix,cornerShop} from '../src/shopfronts.js'
import {ground,height,wall} from '../src/world.js'
import {selectGraphics} from '../src/graphics.js'

const lots=[
  {x:19.6,z:79.6,angle:Math.PI,shop:true},
  {x:-19.6,z:-139.6,angle:0},
  {x:19.6,z:-220.4,angle:Math.PI}
]

test('each shop has one address, away from the waterfront stalls and crest houses',()=>{
  const found=[]
  for(let x=-270;x<=270;x+=60)for(let z=-270;z<=270;z+=60){
    for(const u of [-10.4,0,10.4])for(const v of [-10.4,0,10.4]){
      const index=cornerAddress(x+u,z+v)
      if(index===-1)continue
      assert.equal(x+u,lots[index].x)
      assert.equal(z+v,lots[index].z)
      found.push(index)
    }
  }
  assert.deepEqual(found.sort(),[0,1,2])
})

test('entrances meet grade and all fittings stay on the existing lots',()=>{
  for(const [index,lot] of lots.entries()){
    const matrix=cornerMatrix(lot,height)
    const p=new Vector3(3.88,.12,3.88).applyMatrix4(matrix)
    const step=p.y-ground(p.x,p.z)
    if(index===0)assert.ok(Math.abs(step)<.005)
    else assert.ok(step>.085 && step<.15)
    const {mesh,detail}=cornerShop(index)
    assert.ok(mesh.index.count/3<1700)
    assert.ok(detail.index.count/3<3100)
    for(const g of [mesh,detail]){
      const {position,normal,uv}=g.attributes
      assert.ok(uv.array.every(n=>n>=0 && n<=1))
      for(let j=0;j<position.count;j++){
        assert.ok(Math.abs(p.fromBufferAttribute(normal,j).length()-1)<1e-5)
        p.fromBufferAttribute(position,j)
        assert.ok(p.x>=-5.2 && p.z>=-5.2)
        // The marquee and roof can overhang walkable space inside the block.
        const overhead=index===0 && p.y>2.4
        p.applyMatrix4(matrix)
        if(overhead)assert.ok(Math.abs(p.x-30)<16 && Math.abs(p.z-90)<16)
        else assert.ok(wall(p.x,p.z))
      }
    }
  }
})

test('only the cinema has a clear passage through the fixed shopfront',()=>{
  const ray=new Raycaster(new Vector3(),new Vector3(-1,0,-1).normalize(),0,2)
  for(const index of lots.keys()){
    const {mesh,detail}=cornerShop(index)
    const shop=[new Mesh(mesh),new Mesh(detail)]
    for(const offset of [-.62,0,.62])for(const y of [.16,1,1.75,2.36]){
      ray.ray.origin.set(4.5+offset,y,4.5-offset)
      assert.equal(ray.intersectObjects(shop).length===0,index===0)
    }
  }
})

test('street and corner views use the same glazing atlas and distance-limited details',t=>{
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const gradient=()=>({addColorStop(){}})
  const ctx={createLinearGradient:gradient,createRadialGradient:gradient,
    ellipse(){},beginPath(){},fill(){},fillRect(){},fillText(){},setTransform(){},
    getImageData:()=>({data:new Uint8ClampedArray(0)}),putImageData(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const scene=new Scene(),camera=new PerspectiveCamera(58,16/9,.1,220)
  scene.userData.streetEnv=new Texture()
  buildings(scene,lots,height)
  assert.equal(scene.children.length,6)
  const material=scene.children[0].material
  assert.ok(scene.children.every(m=>m.material===material))
  const shader={fragmentShader:ShaderLib.lambert.fragmentShader,uniforms:{}}
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.shopStreet.value,scene.userData.streetEnv)
  assert.match(shader.fragmentShader,/textureLod\(shopStreet/)
  for(const quality of ['air','max'])for(const [i,lot] of lots.entries()){
    const profile=scene.userData.graphics=selectGraphics(quality)
    const {x,z,angle}=lot,side=Math.cos(angle)
    const shell=scene.children[i*2],trim=scene.children[i*2+1]
    for(const [dx,dz] of [[0,55],[0,47],[14,14],[16,0],[0,14],[0,55]]){
      camera.position.set(x+side*dx,0,z+side*dz)
      camera.position.y=ground(camera.position.x,camera.position.z)+1.6
      camera.lookAt(x,height(x,z)+4,z)
      camera.updateMatrixWorld()
      scene.onBeforeRender(null,scene,camera)
      assert.ok(shell.visible)
      assert.equal(trim.visible,Math.hypot(dx,dz)<profile.detailRadius)
      assert.equal(trim.castShadow,profile.detailShadows)
    }
  }
})
