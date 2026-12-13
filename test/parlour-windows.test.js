import {test} from 'node:test'
import assert from 'node:assert/strict'
import {houses,victorian} from '../src/victorians.js'

test('parlour decorations leave upper rooms alone and do not clone objects around a bay',()=>{
  for(const [i,house] of houses.entries()){
    const {position,houseRoom,uv}=victorian(i).mesh.attributes
    const bays=new Map()
    let plants=0
    for(let j=0;j<houseRoom.count;j++){
      const code=houseRoom.getX(j)
      if(!code)continue
      // Each window is a quad. A varying mask inside it would interpolate
      // into the neighbouring atlas cell as the player turns.
      for(let n=1;n<4;n++)assert.equal(houseRoom.getX(j+n),code)
      const room=code&127
      const dressed=code>=128
      const key=dressed ? room&31 : room
      const floor=Math.floor((position.getY(j)-1.12)/house.rise)
      assert.equal(key>>5,floor)
      assert.ok(Math.floor(8*uv.getX(j))<6)
      if(dressed){
        assert.equal(floor,0)
        const item=room>>5
        assert.ok(item<=2)
        if(item===1)plants++
        if(key===1 || key===2){
          const bay=bays.get(key)??{rooms:new Set(),items:[]}
          bay.rooms.add(Math.floor(8*uv.getX(j)))
          if(item)bay.items.push(item)
          bays.set(key,bay)
        }
      }
      j+=3
    }
    if([825,850,858].includes(house.number)){
      assert.equal(bays.size,1)
      const [bay]=bays.values()
      assert.ok(bay.rooms.size>=2)
      assert.deepEqual(bay.items,[2])
      assert.ok(plants>0)
    }else assert.equal(plants,0)
  }
})
