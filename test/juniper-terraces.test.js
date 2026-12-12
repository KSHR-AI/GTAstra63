import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,Raycaster,Vector3} from 'three'
import {terraces,sideBanks} from '../src/juniper-terraces.js'
import {southWidth,southEnd} from '../src/south-ridge.js'

const chunks=[]
terraces(geometry=>chunks.push(new Mesh(geometry)))

test('the replacement backdrop stays outside Juniper and within its old buffer budget',()=>{
  let triangles=0,bytes=0
  for(const {geometry} of chunks){
    const {position,uv}=geometry.attributes
    for(let i=0;i<position.count;i++){
      assert.ok(position.getZ(i)>=southEnd||Math.abs(position.getX(i))>southWidth)
      if(uv.getX(i))assert.equal(uv.array[2*i]%2,1,'terrace bay decoded as a tree')
      assert.ok(uv.getX(i)<.0078,'background UV in the foreground atlas range')
    }
    triangles+=geometry.index.count/3
    // The merged Juniper batch uses 32-bit indices, even for small chunks.
    bytes+=4*geometry.index.count
    for(const attribute of Object.values(geometry.attributes))bytes+=attribute.array.byteLength
  }
  // Previous landscape beyond z=492 and 252 boxes, including caps and vents.
  const faces=2*42*(22+2*21)+252*12
  const vertices=23*43+2*22*42+252*24
  assert.ok(triangles<=faces)
  assert.ok(bytes<=vertices*40+faces*12)
})

test('the Waterworks and lower approach see glazed bays, uphill homes and a separate skyline',()=>{
  for(const eye of [new Vector3(-2,24,337),new Vector3(-2,24,407),new Vector3(-2,27,450)]){
    for(const [x,y,z] of [[-15,31,522],[15,31,522],[0,45,590],[-41,136,790]]){
      const ray=new Raycaster(eye,new Vector3(x,y,z).sub(eye).normalize())
      const hit=ray.intersectObjects(chunks)[0]
      assert.ok(hit&&Math.abs(hit.point.z-z)<5,`blocked sightline from ${eye.z} to ${x},${z}`)
      assert.ok(hit.uv.x>0,'plain wall in place of a windowed facade')
    }
  }
})

test('the Taylor overlook clears both ground-floor returns and sees the stair between them',()=>{
  const eye=new Vector3(119.95,23.5,490)
  function sightline(x,y,z){
    const ray=new Raycaster(eye,new Vector3(x,y,z).sub(eye).normalize())
    const hit=ray.intersectObjects(chunks)[0]
    assert.ok(hit&&Math.abs(hit.point.z-z)<1.5,`blocked or missing surface at ${x},${z}`)
    return hit
  }
  for(const wall of [[114.4,25.45,530],[122.6,25.85,530]]){
    assert.ok(sightline(...wall).uv.x>0,'ground covers a lower window')
  }
  const surfaces=new Set()
  for(const point of [[119.32,21.4,498],[119.78,21.8,508],[119.5,27,532]]){
    const {uv}=sightline(...point)
    assert.equal(uv.x,0,'terrain entered the tree or terrace variant range')
    assert.ok(uv.y>0,'plain strip at the overlook')
    surfaces.add(Math.round(uv.y*8))
  }
  assert.equal(surfaces.size,3,'slope, roadway and stairs need distinct finishes')
})

test('both side streets support the houses and leave the lowest sashes visible',()=>{
  const backdrop=chunks.slice()
  sideBanks(geometry=>{
    const {position,normal,uv}=geometry.attributes
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(position.getX(i))>=southWidth)
      assert.ok(position.getZ(i)<=southEnd)
      assert.equal(uv.getX(i),0)
      assert.ok(new Vector3().fromBufferAttribute(normal,i).length()>.99)
    }
    backdrop.push(new Mesh(geometry))
  })
  for(const side of [-1,1]){
    // Waterline to Reservoir, including the cross-street view at z=420.
    const eyes=side>0?[19,19.4,20.23,21.3,22,22.6,22.82]:[21,21.4,22.23,23.4,24.3,24.9,25.08]
    const centres=side>0?[4,7.4,11,14.4,17.5,21.4,23.2]:[4.6,8.4,12.5,16.4,20,23.9,25.7]
    for(const [i,y] of centres.entries()){
      const z=383+i*20
      const eye=new Vector3(side*130,eyes[i],Math.min(z-3,490))
      for(const offset of [-7,7]){
        const target=new Vector3(side*(151.5+4*Math.sin((i+1)*5)),y,z+offset)
        const ray=new Raycaster(eye.clone(),target.clone().sub(eye).normalize())
        const hit=ray.intersectObjects(backdrop)[0]
        assert.ok(hit&&hit.point.distanceTo(target)<.01&&hit.uv.x>0,'buried bay at '+target.toArray())
        // Decode the actual storey at this hit, not just a glazed upper floor.
        const {uv}=hit.object.geometry.attributes
        const floors=uv.array[hit.face.a*2+1]%2048/32
        const row=hit.uv.y*65535%2048/32
        assert.ok(Math.abs(floors-row-.5)<.27,'missed the bottom pane at '+target.toArray())
        ray.ray.origin.copy(target).x+=side*.1
        ray.ray.direction.set(0,-1,0)
        const lot=ray.intersectObjects(backdrop)[0]
        assert.ok(lot&&lot.uv.x===0&&lot.distance>.65&&lot.distance<5,'missing yard at '+target.toArray())
      }
    }
  }
})

test('the inlet turns back into the hills and stays below the rear yards',()=>{
  const banks=[]
  sideBanks(geometry=>banks.push(new Mesh(geometry)))
  for(const side of [-1,1]){
    // Look along the water from the opposite bank. Two rocky spurs
    // frame a cove and the end of the ridge recedes behind both.
    const coast=x=>new Raycaster(new Vector3(side*x,0,300),new Vector3(0,0,1))
      .intersectObjects(banks)[0].point.z
    assert.ok(coast(233)+15<coast(274))
    assert.ok(coast(301)+12<coast(274))
    assert.ok(coast(370)>coast(301)+35)
    // The widest rear house extends 15 cm past the usual lot line.
    for(const z of [435,443,451]){
      const ray=new Raycaster(new Vector3(side*208.15,40,z),new Vector3(0,-1,0))
      const ground=ray.intersectObjects(banks)[0]
      assert.equal(Math.round(ground.uv.y*8),3,'missing paving or ridge through yard')
    }
  }
})
