import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {pierTackle,fenderGeometry,netGeometry,tideMap} from '../src/pier-tackle.js'

const noop=()=>{}
const context={
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  putImageData:image=>{context.last=image},fillRect:noop,
  beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop
}
function surface(w,h,draw) {
  draw(context)
  return new T.Texture()
}

test('wharf siding darkens at the tide line without random changes on reload',()=>{
  tideMap(surface)
  const {data}=context.last
  tideMap(surface)
  assert.deepEqual(context.last.data,data)
  const shade=y=>{
    let sum=0
    for(let x=0;x<512;x++)sum+=data[4*(y*512+x)]
    return sum/512
  }
  assert.ok(shade(79)>shade(218)+48)
})

test('fender beads and hanging nets have finite normals and a clear central opening',()=>{
  const tire=fenderGeometry(), net=netGeometry()
  for(const mesh of [tire,net]) {
    const {normal,uv}=mesh.attributes
    const n=new T.Vector3()
    assert.ok(uv.array.every(Number.isFinite))
    for(let i=0;i<normal.count;i++)assert.ok(Math.abs(n.fromBufferAttribute(normal,i).length()-1)<1e-5)
  }
  const pos=tire.attributes.position
  for(let i=0;i<pos.count;i++){
    const r=Math.hypot(pos.getY(i),pos.getZ(i))
    assert.ok(r>.214 && r<.386)
  }
  net.computeBoundingBox()
  assert.ok(net.boundingBox.min.y+1.17>.392)
})

test('near-detail tackle leaves the pier and promenade clear of raised fittings',()=>{
  const q=new T.Quaternion(), p=new T.Vector3()
  let triangles=0,tires=0,nets=0
  function batch(geometry){
    const place=(x,y,z,w,h,d,color,rotation=q)=>{
      triangles+=geometry.index.count/3
      if(geometry.name==='Suspended tire fenders')tires++
      if(geometry.name==='Drying seine'){
        assert.ok(x<0 || z>-348,'view of the wildlife dock')
        nets++
      }
      const transform=new T.Matrix4().compose(new T.Vector3(x,y,z),rotation,new T.Vector3(w,h,d))
      const position=geometry.attributes.position
      for(let i=0;i<position.count;i++){
        p.fromBufferAttribute(position,i).applyMatrix4(transform)
        assert.ok(Number.isFinite(p.x+p.y+p.z))
        if(p.y>.17)assert.ok(p.z<=-299.42 && Math.abs(p.x)>7.3)
        assert.ok(p.z>=-300.35 || Math.abs(p.x)<8.8)
      }
    }
    place.commit=noop
    return place
  }
  pierTackle({surface,batch,trim:batch(new T.BoxGeometry()),patina:null})
  assert.equal(tires,10)
  assert.equal(nets,6)
  assert.ok(triangles<32000,'extra hardware triangles '+triangles)
})
