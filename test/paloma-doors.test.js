import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {palomaDoors} from '../src/paloma-doors.js'

test('Paloma doors slide in parallel behind the bevel and clear the full threshold',()=>{
  const kit=cafeKit({
    solid:new T.MeshBasicMaterial(),
    glass:new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide})
  })
  const update=palomaDoors(kit),doors=kit.finish()
  const q=Math.SQRT1_2,ray=new T.Raycaster(new T.Vector3(),new T.Vector3(q,0,q))
  function hit(x,y){
    ray.ray.origin.set(1.24+(x-1)*q,y,1.24-(x+1)*q)
    return ray.intersectObject(doors).length>0
  }
  const point=new T.Vector3()
  for(const fraction of [0,.25,.5,.75,1,.5,0]){
    update(fraction)
    doors.updateMatrixWorld(true)
    const width=.95*fraction
    for(const s of [-1,1]){
      for(const y of [.01,.9,1.004,1.7,2.28]){
        if(width)assert.ok(!hit(s*width,y))
        assert.ok(hit(s*(fraction+.01),y))
      }
    }
    doors.traverse(mesh=>{
      if(!mesh.isMesh)return
      const positions=mesh.geometry.attributes.position
      for(let i=0;i<positions.count;i++){
        point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld)
        assert.ok(point.x>=0 && point.z>=0)
        if(point.y<2.28)assert.ok(Math.abs(point.x-point.z)*q>=width)
      }
    })
  }
})
