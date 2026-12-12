import { test } from 'node:test'
import assert from 'node:assert/strict'
import { height, ground, wall } from '../src/world.js'

test('Russian Hill to the pier is continuous and downhill after the crest',()=>{
  let previous = Infinity
  for(let z=70;z>=-368;z-=.25){
    assert.ok(!wall(0,z,.4), 'on foot at '+z)
    assert.ok(height(0,z)<=previous, 'terrain at '+z)
    assert.ok(Math.abs(ground(0,z)-ground(0,z+.25))<.16)
    previous=height(0,z)
  }
  assert.equal(ground(0,-360),.15)
  assert.ok(height(0,70)>50)
})

test('a car can reach the promenade but cannot enter the boardwalk',()=>{
  for(let z=71;z>=-285;z--)
    assert.ok(!wall(1.1,z,2.2))
  for(let z=-287;z>=-370;z--)
    assert.ok(wall(0,z,2.2))
})

test('the promenade runs along the shore and rails bound the pier',()=>{
  for(let x=-290;x<=290;x++)
    assert.ok(!wall(x,-290,.4))
  for(const x of [-7,7]) assert.ok(wall(x,-314,.4))
  assert.ok(wall(0,-370,.4))
  assert.ok(!wall(0,-368,.4))
})

test('park paths are accessible, houses and outer edges remain solid',()=>{
  assert.ok(!wall(-30,-30,.4))
  assert.ok(wall(-30,30,.4))
  assert.ok(wall(-300,0,.4))
  assert.ok(wall(0,300,.4))
})
