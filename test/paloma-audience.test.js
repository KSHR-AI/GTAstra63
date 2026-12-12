import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {palomaAudience} from '../src/paloma-audience.js'

test('the five audience draws leave both seats a clear view from corner to corner',()=>{
  const room=new T.Group(),spill=new T.Color(.38,.17,.09)
  const lightsDown={value:0},pose=palomaAudience(room,spill,lightsDown),meshes=[]
  room.traverseVisible(m=>{if(m.isMesh)meshes.push(m)})
  assert.equal(meshes.length,5)
  const heads=meshes.filter(m=>m.morphTargetInfluences)
  assert.equal(heads.length,4)
  const body=meshes.find(m=>!m.morphTargetInfluences)
  const shader={...T.ShaderLib.standard,uniforms:{}}
  body.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.spill.value,spill)
  assert.equal(shader.uniforms.lightsDown,lightsDown)
  assert.equal(shader.uniforms.characterMoisture.value,0)

  const p=new T.Vector3(),soles=new Set(),blinks=new Set()
  const seats=[[3.08,1.80],[3.08,7.38],[4.38,3.16],[5.68,7.38]]
  for(let frame=0;frame<=240;frame++){
    pose(frame/12)
    for(const h of heads)if(h.morphTargetInfluences[0]>.85)blinks.add(h)
    if(frame%24)continue
    room.updateMatrixWorld()
    for(const mesh of meshes){
      if(mesh===body && frame)continue
      const {position,viewer}=mesh.geometry.attributes
      for(let i=0;i<position.count;i++){
        mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld)
        if(mesh===body){
          const index=viewer.getX(i),[x,z]=seats[index]
          assert.ok(p.y>-.0001 && p.y<1.26 && Math.abs(p.z-z)<.41)
          if(p.y<.0001 && p.x>x+.35)soles.add(index*2+Number(p.z>z))
        }
        // Interpolate the edges of the picture at this vertex's depth,
        // allowing a centimetre for the subtle rise of the shoulders.
        const u=(p.x-3.025)/(9.3-3.025)
        if(u<=0 || Math.abs(p.y-1.27-1.08*u)>1.55*u+.01)continue
        for(const z of [3.84,6.02])assert.ok(Math.abs(p.z-z-(4.93-z)*u)>3.41*u)
      }
    }
  }
  assert.equal(soles.size,8)
  assert.equal(blinks.size,4)
})
