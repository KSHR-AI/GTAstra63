import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {gardenFinish} from '../src/garden-paving.js'
import {streetGeometry} from '../src/street-mesh.js'
import {ground,parks,pathCenter,windingCenter} from '../src/world.js'

const finishes=['brick','border','stone','masonry']

test('garden finishes share relief and roughness and fit within 12 MiB with mipmaps',()=>{
  let bytes=0
  for(const name of finishes){
    const mat=gardenFinish(name)
    assert.equal(mat.map.colorSpace,T.SRGBColorSpace)
    assert.equal(mat.bumpMap,mat.roughnessMap)
    assert.equal(mat.bumpMap.format,T.RGFormat)
    assert.ok(mat.map.repeat.equals(mat.bumpMap.repeat))
    assert.ok(mat.bumpMap.image.data.some((v,i)=>i%2===0 && v<80),'recessed mortar')
    assert.ok(mat.bumpMap.image.data.some((v,i)=>i%2===0 && v>190),'raised face')
    for(const map of [mat.map,mat.bumpMap]){
      const {width,height,data}=map.image
      const channels=map===mat.map?4:2
      assert.equal(data.byteLength,width*height*channels)
      for(let w=width,h=height;;w=Math.max(1,w/2),h=Math.max(1,h/2)){
        bytes+=w*h*channels
        if(w===1 && h===1)break
      }
    }
  }
  assert.ok(bytes<=12*1024*1024,'texture bytes '+bytes)
})

test('garden detail stays below 32k triangles and clears both travel surfaces',()=>{
  const streets=streetGeometry(parks)
  const surface=new T.MeshBasicMaterial({side:T.DoubleSide})
  const meshes=[]
  let triangles=0
  for(const name of [...finishes,'drain']){
    const geometry=streets.get(name)
    const {position,uv,color,normal}=geometry.attributes
    assert.ok(uv.array.every(Number.isFinite))
    if(name!=='drain'){
      assert.equal(color.count,position.count)
      const n=new T.Vector3()
      for(let i=0;i<normal.count;i++)assert.ok(Math.abs(n.fromBufferAttribute(normal,i).length()-1)<1e-5)
    }
    // Include the common drain batch to catch unbounded grate subdivision.
    triangles+=geometry.index.count/3
    meshes.push(new T.Mesh(geometry,surface))
  }
  assert.ok(triangles<=32000,'triangles '+triangles)

  // Cast against actual rendered triangles, including trim and wall caps,
  // across the west tire tracks and along the pedestrian line on the east.
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,2)
  function check(x,z) {
    ray.ray.origin.set(x,ground(x,z)+1,z)
    const hit=ray.intersectObjects(meshes,false)[0]
    assert.ok(hit && Math.abs(hit.distance-1)<.007,'clearance at '+x+', '+z)
  }
  for(const b of [-30,-90]){
    for(let step=-21.5;step<22;step+=1){
      const z=b+step
      const slope=(windingCenter(z+.125)-windingCenter(z-.125))*4
      for(const side of [-1,1]){
        const offset=side*.83/Math.hypot(1,slope)
        check(windingCenter(z)+offset,z-offset*slope)
      }
      if(Math.abs(step)<18)check(pathCenter(30,step),z)
    }
  }
})
