import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {seedDistrict} from '../src/district.js'
import {gateFootprints,jadeLots,taylor} from '../src/jade-layout.js'
import {resetObstacles} from '../src/obstacles.js'
import {person} from '../src/person.js'
import {createTraffic,strolls} from '../src/traffic.js'
import {ground,wall} from '../src/world.js'

const dt = 1/60

test('Taylor shoppers pass one another and stop at displays on all four frontages',t=>{
  t.after(resetObstacles)
  gateFootprints(()=>{})
  const crowd = []
  seedDistrict({stress:true,addCar(){},pedestrian(x,z,dir,alongX=false,route){
    crowd.push({p:{x,z},dir,alongX,route,obj:{rotation:{},userData:{animate(){}}}})
  }})
  const shoppers = crowd.filter(n=>n.route?.kind==='shops')
  assert.deepEqual(shoppers,crowd.slice(-12))
  for (const block of [-1,1]) for (const side of [-1,1]) {
    assert.equal(shoppers.filter(n=>(n.p.x-taylor)*side>0 && n.p.z*block>0).length,3)
  }
  const traffic = createTraffic({cars:[],crowd,seed:630})
  const looked = new Set(), inner = new Set(), outer = new Set()
  for (let i=1;i<=60*75;i++) {
    const time = i*dt
    traffic.update({dt,time,p:{x:taylor,z:0}})
    for (const n of shoppers) {
      const {x,y,z} = n.p
      const side = Math.sign(x-taylor)
      assert.ok(Math.abs(x-taylor)>=10.6 && Math.abs(x-taylor)<=12.7)
      assert.ok(z>=n.route.low && z<=n.route.high)
      assert.equal(y,ground(x,z)+.02)
      assert.ok(!wall(x,z,.36))
      for (const other of crowd) {
        if (n!==other && Math.abs(x-other.p.x)<1) assert.ok(Math.hypot(x-other.p.x,z-other.p.z)>=Math.sqrt(.48))
      }
      if (n.walkSpeed>.5 && Math.abs(z)<18) inner.add(n)
      if (n.walkSpeed>.5 && Math.abs(z)>38) outer.add(n)
      if (time<n.resumeAt && n.look*n.dir*side>.9) {
        assert.equal(n.walkSpeed,0)
        assert.ok(-Math.sin(n.facing)*side>.4)
        assert.ok(jadeLots.some(lot=>lot.side===side && Math.abs(Math.abs(z-lot.center)-2.8)<.04))
        looked.add(n)
      }
    }
  }
  for (const visited of [looked,inner,outer]) assert.equal(visited.size,12)
})

test('a shopper plants each stride on the grade and gives way when approached mid-pause',()=>{
  const {x,z,dir,route} = strolls(630).find(s=>s.route.kind==='shops')
  const obj = person(3)
  const n = {p:obj.position.set(x,0,z),dir,route,alongX:false,obj}
  const traffic = createTraffic({cars:[],crowd:[n],seed:630})
  const feet = [-1,1].map(side=>obj.getObjectByName('foot'+side))
  const sole = new Vector3(), p = {x:taylor,z:29}
  let approached = 0, direction
  for (let tick=1;tick<=60*40;tick++) {
    const time = tick*dt
    traffic.update({dt,time,p})
    let gap = Infinity
    for (const foot of feet) {
      foot.localToWorld(sole.set(0,-.086,-.05))
      gap = Math.min(gap,sole.y-ground(sole.x,sole.z))
    }
    assert.ok(gap>=0 && gap<.012)
    if (!approached && time<n.resumeAt && Math.abs(n.look)>.75) {
      approached = time
      direction = n.dir
      p.x = n.p.x
      p.z = n.p.z+2*direction
    } else if (approached) {
      assert.equal(n.resumeAt,undefined)
      assert.ok((n.p.x-p.x)**2+(n.p.z-p.z)**2>=.65)
      if ((n.p.z-p.z)*direction>1) return
      assert.ok(time-approached<6)
    }
  }
  assert.fail('shopper did not pass the player')
})
