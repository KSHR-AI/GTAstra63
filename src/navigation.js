import {southCrossings,southStreets,waterworks} from './south-ridge.js'
// A small street graph shared by the full map and the moving radar. Sample
// bends from the same centre lines that place the bricks and garden walls.
import {windingCenter,pathCenter,height} from './street-surface.js'
import {stands} from './lookout.js'
import {atCafe,cafeX,cafeZ} from './cafe-layout.js'

export const roads=['Van Ness Ave','Polk St','Larkin St','Leavenworth St','Hyde St','Jones St','Taylor St','Mason St','Powell St']
export const cross=['Bay St','North Point St','Beach St','Francisco St','Chestnut St','Lombard St','Greenwich St','Filbert St','Union St']
export const landmarks=[
  {name:'Russian Hill',x:0,z:74},
  {name:'Lombard turns',x:-30,z:-30},
  {name:'Terrace gardens',x:30,z:-90},
  {name:'Wharf market',x:-60,z:-291},
  {name:'Hyde Street Pier',x:0,z:-351},
  {name:'Financial District',x:180,z:0},
  {name:'Nob Hill',x:0,z:180},
  {name:'Lombard Overlook',x:288,z:60},
  {name:'Greenwich Point',x:-288,z:120},
  {name:'Hyde Ridge',x:0,z:288},
  {name:'Chinatown',x:120,z:45}
]
// End on the sidewalk or beside a viewer, never in the shop or the bay.
function viewpoint(name,stand){
  return {name,x:stand.x-Math.sign(stand.x)*1.3,z:stand.z,stand,walk:true}
}
const cafe={name:'Sunset Coffee',x:13.1,z:cafeZ,walk:true}
export const sights=[
  {name:'Paloma Cinema',x:13.1,z:73.1,walk:true},
  cafe,
  {name:'Rye & Laurel',x:-13.1,z:-133.1,walk:true},
  {name:'Tern Books',x:13.1,z:-226.9,walk:true},
  viewpoint('Sea lion dock',stands[0]),
  viewpoint('Gull 63',stands[1]),
  // Approach from Lombard along the pavement, clear of the curb hydrant.
  {name:'Jade Gate',x:131.26,z:49.3,walk:true},
  waterworks
]
const junctions=new Map()
const nodes=[], links=[]
function junction(x,z){
  const key=x+','+z
  if(!junctions.has(key)){
    const node={x,z,id:nodes.length,edges:[]}
    junctions.set(key,node)
    nodes.push(node)
  }
  return junctions.get(key)
}

const length=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z,height(a.x,a.z)-height(b.x,b.z))
function street(name,points,walk=false){
  let a
  for(const [x,z] of points){
    const b=junction(x,z)
    if(a){
      const edge={a,b,walk,name,d:length(a,b)}
      links.push(edge)
      a.edges.push(edge)
      b.edges.push(edge)
    }
    a=b
  }
}

const grid=roads.map((_,i)=>(i-4)*60)
for(const [i,v] of grid.entries()){
  const lanes=[-288,...grid,288]
  if(v===0||v===-60||v===-120)lanes.splice(5,1,-30,0,30)
  street(cross[i],lanes.map(x=>[x,v]))
  street(roads[i],[-281,...grid,288].map(z=>[v,z]))
  street('Promenade',[[v,-281],[v,-291]],true)
}
for(const [z,name] of southCrossings)street(name,(z===420?[-120,-60,0,30,60,120]:southStreets).map(x=>[x,z]))
for(const x of southStreets)street(roads[x/60+4],[[x,288],...southCrossings.map(([z])=>[x,z])])
street(waterworks.name,[[30,420],[30,432]],true)
street('Promenade',[-288,...grid,288].map(x=>[x,-291]),true)
street('Hyde Street Pier',[[0,-291],[0,-364]],true)
export const driveLine=[],walkLine=[]
for(let z=0;z>=-120;z--){
  driveLine.push([windingCenter(z),z])
  const dz=z+(z>=-60?30:90)
  walkLine.push([Math.abs(dz)>=18?30:pathCenter(30,dz),z])
}
street('Lombard turns',driveLine)
street('Terrace gardens',walkLine,true)

function nearest(p,inCar){
  let best,dist=Infinity
  for(const edge of links){
    if(inCar&&edge.walk)continue
    const {a,b}=edge
    const dx=b.x-a.x,dz=b.z-a.z
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)))
    const x=a.x+t*dx,z=a.z+t*dz
    const d=(x-p.x)**2+(z-p.z)**2
    if(d<dist){
      best={x,z,t,edge}
      dist=d
    }
  }
  return best
}

export function waypoint(p){
  const {x,z,edge}=nearest(p,false)
  return {x,z,name:edge.name}
}

// A corner shop may snap to the cross street even though the walker is
// already on its block. Stay on that continuous stretch of pavement.
function sameSidewalk(p,q){
  const block=Math.floor(q.z/60)*60
  const street=Math.round(q.x/60)*60
  const side=Math.sign(q.x-street)
  const onWalk=({x,z})=>z>=block+8 && z<=block+52 &&
    (x-street)*side>=10 && (x-street)*side<=13.6
  return onWalk(p)&&onWalk(q)
}

// Build the shortest paths back from the destination once. While the
// player moves, project onto the nearest street and follow the cheaper end.
// In a car prefer the last legal parking point before a pedestrian path.
export function directions(destination,inCar){
  const goal=nearest(destination,false)
  const costs=new Float64Array(nodes.length).fill(Infinity)
  const next=[],queue=[]
  const weight=e=>inCar&&e.walk?5:1
  function relax(at,to,edge,cost){
    if(cost>=costs[at.id])return
    costs[at.id]=cost
    next[at.id]={to,edge}
    queue.push(at)
  }
  const finish=goal.edge.d*weight(goal.edge)
  relax(goal.edge.a,goal,goal.edge,goal.t*finish)
  relax(goal.edge.b,goal,goal.edge,(1-goal.t)*finish)
  for(let i=0;i<queue.length;i++){
    const node=queue[i]
    for(const e of node.edges){
      const other=e.a===node?e.b:e.a
      relax(other,node,e,costs[node.id]+e.d*weight(e))
    }
  }
  return function guide(p){
    // Joining the nearest street directly from a booth can send a walker
    // through a display window. Clear the folded door on the hinge side
    // and align with the central aisle before heading down the ramp.
    if(!inCar && atCafe(p.x,p.z)){
      const route=guide(cafe),steps=[p]
      if(p.z<cafeZ-.43 && p.x<cafeX+2.4)steps.push({x:cafeX+2.4,z:p.z})
      if(Math.abs(p.z-cafeZ)>.36)steps.push({x:steps.at(-1).x,z:cafeZ})
      steps.push(cafe)
      for(let i=steps.length-1;i>0;i--){
        const from=steps[i-1],to=steps[i],meters=length(from,to)
        route.segments.unshift({from,to,meters,name:'Café exit',walk:true})
        route.distance+=meters
      }
      return route
    }
    const start=nearest(p,inCar)
    const {a,b,d}=start.edge
    const price=d*weight(start.edge)
    const towardsA=costs[a.id]+start.t*price<=costs[b.id]+(1-start.t)*price
    let cursor=start
    let step={to:start.edge===goal.edge?goal:towardsA?a:b,edge:start.edge}
    const segments=[]
    let distance=0
    while(cursor!==goal){
      const {to,edge}=step
      const meters=length(cursor,to)
      if(meters>.0001){
        segments.push({from:cursor,to,name:edge.name,walk:edge.walk,meters})
        distance+=meters
      }
      cursor=to
      step=next[cursor.id]
    }
    const gap=length(p,start)
    // When a player is crossing a square or garden, reconnect to the street.
    if(gap>5){
      segments.unshift({from:p,to:start,name:'Join route',walk:false,meters:gap})
      distance+=gap
    }
    const offset=length(goal,destination)
    if(offset>.5){
      const walk=goal.edge.walk||!!destination.walk
      // On the last stretch, head directly to the door or rail. Routing
      // back to the centreline here would send the walker in a loop.
      if(!inCar && destination.walk && (length(p,destination)<=offset || sameSidewalk(p,destination))){
        const meters=length(p,destination)
        const leg={from:p,to:destination,name:destination.name,walk:true,meters}
        return {segments:meters?[leg]:[],distance:meters,goal:destination,inCar}
      }
      segments.push({from:goal,to:destination,name:destination.name,walk,meters:offset})
      distance+=offset
    }
    return {segments,distance,goal:destination,inCar}
  }
}

export function instruction(route,yaw){
  const {segments,inCar,goal,distance}=route
  let meters=0,previous
  const ahead=segments[0]
  if(ahead?.name==='Café exit'){
    const angle=Math.atan2(ahead.to.x-ahead.from.x,ahead.from.z-ahead.to.z)-yaw
    const symbol=Math.cos(angle)<-.72?'↶':Math.abs(Math.sin(angle))<.54?'↑':Math.sin(angle)>0?'→':'←'
    return {symbol,text:ahead.name,meters:ahead.meters}
  }
  if(ahead?.walk&&inCar)return {symbol:'P',text:'Continue on foot',meters:distance}
  if(ahead && ahead.name!=='Join route'){
    const x=ahead.to.x-ahead.from.x,z=ahead.to.z-ahead.from.z
    if(x*Math.sin(yaw)-z*Math.cos(yaw)<-.69*Math.hypot(x,z)){
      return {symbol:'↶',text:'Turn around',meters:distance}
    }
  }
  for(const leg of segments){
    if(inCar&&leg.walk)return meters>45
      ? {symbol:'↑',text:goal.name,meters:distance}
      : {symbol:'P',text:'Park and walk',meters}
    if(previous&&leg.name!==previous.name&&previous.name!=='Join route'){
      const x=previous.to.x-previous.from.x,z=previous.to.z-previous.from.z
      const cross=x*(leg.to.z-leg.from.z)-z*(leg.to.x-leg.from.x)
      if(Math.abs(cross)>.32*leg.meters*previous.meters){
        return {symbol:cross>0?'↱':'↰',text:leg.name,meters}
      }
    }
    previous=leg
    meters+=leg.meters
  }
  return {symbol:'↑',text:goal.name,meters:distance}
}
