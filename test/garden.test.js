import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {garden} from '../src/garden.js'
import {resetObstacles,obstaclesNear,hitsObstacle} from '../src/obstacles.js'
import {height,pathCenter,windingCenter,driveHalfWidth,isDrive,terraces} from '../src/street-surface.js'

function build(t) {
  resetObstacles()
  t.after(resetObstacles)
  const meshes=[],shadows=[]
  const batch=(geometry,material,cast,distance)=>{
    const instances=[]
    meshes.push({geometry,material,cast,distance,instances})
    return (x,y,z,r,h,d,color,yaw)=>instances.push({x,y,z,r,h,d,color,yaw})
  }
  const paint=(w,h,draw)=>{
    draw({beginPath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},stroke(){},fill(){},
      arc(){},ellipse(){},fillRect(){}})
    return new T.Texture({width:w,height:h})
  }
  garden({batch,paint,height,contact:(...args)=>shadows.push(args)})
  return {meshes,shadows}
}

test('four terraced gardens keep the switchbacks, walks and existing trees clear',t=>{
  const {meshes,shadows}=build(t)
  const blocks=new Set()
  let plants=0,trees=0
  const p=new T.Vector3()
  for(const {geometry,instances} of meshes){
    const {position,uv}=geometry.attributes
    const sprays=new Map()
    for(const {x,y,z,r,h,d,yaw} of instances){
      const key=x+','+z
      sprays.set(key,1+(sprays.get(key)??0))
      const a=Math.sign(x)*30,b=z<-60?-90:-30
      const drive=isDrive(a,b)
      const width=(drive?driveHalfWidth:2)+.18
      blocks.add(a+','+b)
      assert.ok(Math.max(Math.abs(x-a),Math.abs(z-b))+r<18)
      assert.ok(!terraces.some(w=>x+r>w.left && x-r<w.right && z+r>w.front && z-r<w.back))
      for(const [u,v] of [[13,-12],[14,-5],[14,5],[13,12],[-14,-11],[-13,9]])
        assert.ok(Math.hypot(x-a-Math.sign(a)*u,z-b-v)>2.5)
      assert.equal(y,height(x,z)+.16)
      for(let i=0;i<position.count;i++) {
        p.fromBufferAttribute(position,i)
        const px=x+r*p.x*Math.cos(yaw)+d*p.z*Math.sin(yaw)
        const pz=z+d*p.z*Math.cos(yaw)-r*p.x*Math.sin(yaw)
        const center=drive?windingCenter(pz):pathCenter(a,pz-b)
        assert.ok(Math.abs(px-center)>width+.1,'panel projects onto path')
        if(uv.getY(i)===0)assert.ok(p.y*h+y<height(px,pz)+.16,'floating base')
      }
    }
    plants+=sprays.size
    if(geometry.name==='Italian cypress')trees+=sprays.size
    if(geometry.name==='Hydrangea'){
      const density=new Set(sprays.values())
      assert.ok(density.size>1,'flowering shrubs have varied density')
      assert.ok(instances.some(plant=>plant.h<.6) && instances.some(plant=>plant.h>1.2))
    }
  }
  assert.equal(blocks.size,4)
  assert.equal(shadows.length,plants)
  assert.ok(plants>260 && trees>=12)
  assert.equal(obstaclesNear(0,-60,100).length,trees)
  for(let z=-120;z<=0;z+=.25) {
    assert.ok(!hitsObstacle(windingCenter(z),z,2.2))
    const b=z<-60?-90:-30
    if(Math.abs(z-b)<=18)assert.ok(!hitsObstacle(pathCenter(30,z-b),z,.4))
  }
})

test('garden batches keep the opening bends visible on Air within the geometry budget',t=>{
  const {meshes,shadows}=build(t)
  assert.equal(meshes.length,2)
  let triangles=shadows.length*2
  for(const {geometry,instances,distance,material} of meshes){
    const {position,normal,uv}=geometry.attributes
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(normal.array.every(Number.isFinite))
    assert.ok(uv.array.every(v=>v>=0 && v<=1))
    assert.ok(material.alphaTest>0 && !material.transparent)
    triangles+=geometry.index.count/3*instances.length
    // The farthest half-block centre in the first switchback is (-45,-45).
    const firstTurn=Math.hypot(15,48)
    assert.ok(distance*.72>firstTurn)
  }
  assert.ok(triangles<10000,'all four blocks including contact shade')
})
