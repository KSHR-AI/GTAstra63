import test from 'node:test'
import assert from 'node:assert/strict'
import {streetGeometry} from '../src/street-mesh.js'
import {height} from '../src/street-surface.js'

const streets=streetGeometry(new Set())
test('Hyde grooves sit below the iron shoulders and above the grade in both directions',()=>{
  const {position:p,uv}=streets.get('rail').attributes
  const tracks=new Set()
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),h=p.getY(i)-height(x,z)
    const channel=Math.abs(uv.getX(i)-.5)<.17
    assert.ok(channel?h>.0049&&h<.0051:h>.0089&&h<.0141)
    if(channel)tracks.add(Math.round(x/.75))
  }
  assert.deepEqual([...tracks].sort((a,b)=>a-b),[-5,-4,-3,3,4,5])
})

for(const south of [false,true]){
  test((south?'Juniper':'North')+' cast grates keep the short slots across the gutter on both street axes',()=>{
    const {position:p,uv}=(south?streetGeometry(new Set(),true):streets).get('drain').attributes
    const axes=new Set()
    for(let i=0;i<p.count;i+=2){
      const dx=Math.abs(p.getX(i)-p.getX(i+1)),dz=Math.abs(p.getZ(i)-p.getZ(i+1))
      assert.ok(Math.abs(dx+dz-.38)<.00005)
      assert.ok(dx===0||dz===0)
      assert.equal(uv.getX(i),0)
      assert.equal(uv.getX(i+1),1)
      assert.equal(uv.getY(i),uv.getY(i+1))
      axes.add(dx===0?'x':'z')
    }
    assert.equal(axes.size,2)
  })
}
