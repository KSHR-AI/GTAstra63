import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {car} from '../src/car.js'

test('Cabrillo lamp guides and registration remain visible through both distance changes',()=>{
  const roadster=car(0x219a99,3)
  const [,middle,far]=roadster.levels
  for(const mesh of [roadster.userData.cabin,middle.object,far.object]){
    function finish(x,y,end){
      const ray=new T.Raycaster(new T.Vector3(x,y,3*end),new T.Vector3(0,0,-end))
      const [hit]=ray.intersectObject(mesh,false)
      assert.ok(hit && hit.face.normal.z*end>.93,`Missing outward-facing surface at ${x},${y},${end}`)
      return mesh.geometry.attributes.finish.getZ(hit.face.a)
    }
    for(const side of [-1,1]){
      for(const [x,y] of [[.548,.559],[.656,.583],[.608,.61]])assert.ok(finish(x*side,y,-1)>.6)
      for(const [x,y] of [[.515,.723],[.61,.737],[.72,.746]])assert.equal(finish(x*side,y,1),-3)
      if(mesh===roadster.userData.cabin){
        assert.equal(finish(side*.752,.595,-1),Math.fround(.36))
        assert.equal(finish(side*.548,.7,1),-2)
      }
      // Both ends of the shader's 6-character mask must land on the plate.
      for(const y of [.552,.663])assert.equal(finish(side*.182,y,1),-5)
    }
    assert.equal(finish(0,.815,1),-3)
  }
})
