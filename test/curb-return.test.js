import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {streetGeometry} from '../src/street-mesh.js'
import {ground,parks} from '../src/world.js'

for(const south of [false,true])test((south?'Juniper':'Hyde')+' returns meet the street and follow the walking grade',()=>{
  const streets=streetGeometry(parks,south)
  const surface=new MeshBasicMaterial({side:DoubleSide})
  const meshes=['asphalt','gutter','tactile','sidewalk','curb','redCurb'].map(kind=>{
    const mesh=new Mesh(streets.get(kind),surface)
    mesh.name=kind
    return mesh
  })
  // Start inside the old square tip. Sweep across the channel, the
  // shoulder below the signal, the two panel sections and the flare.
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(const [x,z,sx,sz] of south?[[8,368,1,1],[-8,412,-1,-1]]:[[8,52,1,-1],[-8,68,-1,1]]){
    for(const [u,v,kind] of [[.1,.087,'asphalt'],[.41,.444,'gutter'],[.687,.72,'sidewalk'],
      [.48,1.59,'tactile'],[2.47,.36,'tactile'],[.58,3.6,'sidewalk'],[.173,3.32,'curb']]){
      const px=x+sx*u,pz=z+sz*v
      ray.ray.origin.set(px,80,pz)
      const hits=ray.intersectObjects(meshes)
      assert.deepEqual(hits.map(hit=>hit.object.name),[kind],px+','+pz)
      assert.ok(Math.abs(hits[0].point.y-ground(px,pz))<.018,kind)
    }
  }
  // Original indexed street buffers, including all vertex attributes.
  let bytes=0,triangles=0
  for(const geometry of streets.values()){
    triangles+=geometry.index.count/3
    for(const attr of [geometry.index,...Object.values(geometry.attributes)])bytes+=attr.array.byteLength
  }
  assert.ok(triangles<=(south?25868:318838))
  assert.ok(bytes<=(south?838420:10608690))
})
