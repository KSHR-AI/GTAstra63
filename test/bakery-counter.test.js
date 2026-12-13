import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,Raycaster,Vector3} from 'three'
import {cornerShop} from '../src/shopfronts.js'
import {tiles} from '../src/shop-paint.js'

test('each notice hangs on one leaf clear of the seam, the seal and the pulls',()=>{
  const normal=new Vector3(1,0,1).normalize()
  const along=new Vector3(1,0,-1).normalize()
  for(const index of [1,2]){
    const {mesh,detail}=cornerShop(index)
    const door=[new Mesh(mesh),new Mesh(detail)]
    const [x,y,w,h]=tiles.closed(index)
    function sample(u,v,angle=0){
      const point=new Vector3(3.88,v,3.88).addScaledVector(normal,-.328).addScaledVector(along,u)
      const eye=point.clone().add(normal).addScaledVector(along,angle)
      const hit=new Raycaster(eye,point.sub(eye).normalize(),0,3).intersectObjects(door)[0]
      assert.ok(hit)
      return [hit.uv.x*1024,(1-hit.uv.y)*2048]
    }
    const onPlate=([u,v])=>u>x && u<x+w && v>y && v<y+h
    for(const angle of [-.37,0,.37])for(const u of [.112,.511,.879])for(const v of [1.58,1.74,1.89])
      assert.ok(onPlate(sample(u,v,angle)))
    for(const u of [-.54,-.095,0,.065,.969])assert.ok(!onPlate(sample(u,1.74)))
    for(const u of [.095,.51,.91])assert.ok(!onPlate(sample(u,1.48)))
    const [a,b]=sample(-.51,1.754),[cx,cy]=tiles.seal(index)
    assert.ok(Math.hypot(a-cx,b-cy)<.1)
  }
})

test('the pastry case has three separate glazed products at different heights and depths',()=>{
  const {mesh,detail}=cornerShop(1)
  // Rectangles on the bakery atlas for the palmiers, tarts and almond folds.
  const counter=[[517,1436,574,1490],[770,1498,844,1530],[643,1436,762,1490]]
  const items=counter.map(([l,b,r,t])=>{
    const x=[],y=[]
    for(const g of [mesh,detail]){
      const {uv,position,shopGlass}=g.attributes
      for(let i=0;i<uv.count;i++){
        if(shopGlass.getW(i)!==2 || position.getZ(i)>-1.25)continue
        const u=uv.getX(i)*1024,v=(1-uv.getY(i))*2048
        if(u<l || u>r || v<b || v>t)continue
        x.push(position.getX(i))
        y.push(position.getY(i))
      }
    }
    assert.ok(Math.max(...x)-Math.min(...x)>.07)
    assert.ok(Math.max(...y)-Math.min(...y)>.04)
    return {high:Math.max(...y),low:Math.min(...y),centre:(Math.min(...x)+Math.max(...x))*.5}
  })
  const [hearts,tarts,almonds]=items
  assert.ok(hearts.low>tarts.high && tarts.low>almonds.low)
  assert.ok(hearts.centre+.1<tarts.centre && tarts.centre+.08<almonds.centre)
})

test('both palmiers rest across the slanted tray, with different orientations',()=>{
  const {mesh,detail}=cornerShop(1)
  const shelf=new Mesh(mesh)
  const {uv,position,shopGlass}=detail.attributes
  const down=new Vector3(0,-1,0),tips=new Set(),rim=new Set()
  const edges=new Map()
  for(let i=0;i<position.count;i++){
    const p=new Vector3().fromBufferAttribute(position,i)
    const key=p.x+','+p.z
    edges.set(key,Math.min(edges.get(key)??Infinity,p.y))
  }
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i)*1024,v=(1-uv.getY(i))*2048
    if(shopGlass.getW(i)!==2 || u<517 || u>574 || v<1436 || v>1490)continue
    const p=new Vector3().fromBufferAttribute(position,i)
    const hit=new Raycaster(p,down,0,.1).intersectObject(shelf)[0]
    assert.ok(hit && hit.face.normal.y>.75 && hit.face.normal.y<.94)
    if(hit.distance>.085)continue
    // The lower edge of the crust at each corner touches the tray.
    const key=p.x+','+p.z
    assert.ok(Math.abs(edges.get(key)-hit.point.y)<1e-5)
    rim.add(key)
    if(v===1490 && u<544)tips.add(p.x)
  }
  assert.equal(rim.size,22)
  assert.equal(tips.size,2)
  assert.ok(Math.max(...tips)-Math.min(...tips)>.1)
})
