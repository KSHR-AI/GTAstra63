import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,Raycaster,Vector3} from 'three'
import {cafeKit} from '../src/cafe-kit.js'
import {hillRoofs} from '../src/hill-roofs.js'
import {houses,victorian} from '../src/victorians.js'
import {height} from '../src/street-surface.js'

function lights(index){
  const result=[]
  const {position,uv,houseRoom,normal}=victorian(index).mesh.attributes
  for(let i=0;i<houseRoom.count;i++){
    const key=houseRoom.getX(i)
    if(!key)continue
    result.push({lead:key>=128,room:Math.floor(8*uv.getX(i)),x:normal.getX(i),
      floor:Math.floor((position.getY(i)-1.12)/houses[index].rise)})
    i+=3
  }
  return result
}

test('the leaded band is confined to selected lights and upper bays have different treatments',()=>{
  const corner=lights(1)
  const returns=corner.filter(l=>l.x<-.99 && l.floor===0)
  assert.ok(returns.some(l=>l.lead) && returns.some(l=>!l.lead))
  const tied=lights=>lights.filter(l=>l.floor>0 && l.room===3 && Math.abs(l.x)>.1 && Math.abs(l.x)<.99)
  assert.equal(tied(corner).length,1)
  for(const i of [4,5])assert.equal(tied(lights(i)).length,0)
})

test('850 has a low balcony threshold and panels below the uphill glazing',()=>{
  const kit=cafeKit({solid:{name:'paint'}})
  hillRoofs(kit)
  const balcony=new Mesh(kit.finish().children[0].geometry)
  const house=houses[1], wall=19.6-4.99
  const floor=height(19.6+house.door,40.4+5.55)+.16+1.12+house.rise
  const z=40.4+1.677
  // Start inside the rail, with a clear line to the deck and doorway.
  const origin=new Vector3(wall-.4,floor+.7,z)
  const deck=new Raycaster(origin,new Vector3(0,-1,0),0,.7).intersectObject(balcony)[0]
  assert.ok(deck && deck.point.y-floor<.2)
  for(const dz of [-.31,0,.31]){
    for(const y of [.02,.16,.34,.51]){
      const start=new Vector3(wall-.4,deck.point.y+y,z+dz)
      const ray=new Raycaster(start,new Vector3(1,0,0),0,.4)
      assert.ok(ray.intersectObject(balcony).length,'gap in the threshold or lower panel')
    }
  }
})
