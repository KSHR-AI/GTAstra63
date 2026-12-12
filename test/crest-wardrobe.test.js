import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,Raycaster,Vector3} from 'three'
import {person} from '../src/person.js'
import {cargoPocket} from '../src/character-cloth.js'
import {surfaces} from '../src/character-surface.js'

test('the knit shader can distinguish the waistband from either wrist in joint space',()=>{
  const tag=Math.round(255*surfaces.knit[1])
  const bands=new Set()
  person().traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    const {position,surface}=mesh.geometry.attributes
    for(let i=0;i<position.count;i++){
      if(surface.array[4*i+1]!==tag)continue
      const joint=mesh.parent.name
      bands.add(joint)
      // Keep the 10 cm switch between rib counts outside both envelopes.
      const r=Math.hypot(position.getX(i),position.getZ(i))
      assert.ok(joint==='chest'?r>.1:r>0 && r<.1)
    }
  })
  assert.deepEqual(bands,new Set(['fore-1','fore1','chest']))
})

test('each cargo snap intersects its flap with the crown outside the cloth',()=>{
  for(const side of [-1,1]){
    let flap,centre,radius
    cargoPocket({},side,0,{
      add(node,color,g){flap=new Mesh(g)},
      oval(node,color,x,y,z,w){centre=new Vector3(x,y,z);radius=w/2},
      piping(){},shade(){},finish(){}
    })
    const inward=new Vector3(-centre.x,0,-centre.z).normalize()
    const ray=new Raycaster(centre.clone().addScaledVector(inward,-radius),inward)
    const [hit]=ray.intersectObject(flap)
    assert.ok(hit && hit.distance>radius && hit.distance<2*radius)
  }
})
