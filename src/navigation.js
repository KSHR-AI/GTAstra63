import {southCrossings,southStreets,waterworks} from './south-ridge.js'
// A small street graph shared by the full map and the moving radar. Sample
// bends from the same centre lines that place the bricks and garden walls.
import {windingCenter,pathCenter,height} from './street-surface.js'
import {stoppedForExit} from './vehicle-motion.js'
import {standAt,stands} from './lookout.js'
import {atCounter,cafeX,cafeZ} from './cafe-layout.js'
import {canWatch,houseX,houseZ} from './paloma-layout.js'
import {cableStops,onRails,platformSide} from './cable-line.js'
import {obstaclesNear} from './obstacles.js'
import {walkCarGap,walkRadius} from './on-foot.js'

export const platforms=cableStops.map(stop=>({...stop,x:-1.28,stop,walk:true}))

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
// Each venue has a pavement approach and a separate playable destination.
function viewpoint(name,stand){
  return {name,x:stand.x-Math.sign(stand.x)*1.3,z:stand.z,stand,walk:true,detail:'Use binoculars'}
}
const cinema={name:'Paloma Cinema',x:houseX+1.96,z:houseZ+1.96,walk:true,
  detail:'Watch a film',reached:canWatch,approach:{x:13,z:73.1},
  aisle:cinemaAisle,door:'Cinema doors',exit:'Cinema exit'}
const cafe={name:'Sunset Coffee',x:17.6,z:cafeZ,walk:true,
  detail:'Visit the counter',reached:atCounter,approach:{x:13.1,z:cafeZ},
  aisle:cafeAisle,door:'Café door',exit:'Café exit'}
export const sights=[
  cinema,
  cafe,
  {name:'Rye & Laurel',x:-13.1,z:-133.1,walk:true,detail:'Exterior only'},
  {name:'Tern Books',x:13.1,z:-226.9,walk:true,detail:'Exterior only'},
  viewpoint('Sea lion dock',stands[0]),
  viewpoint('Gull 63',stands[1]),
  // Approach from Lombard along the pavement, clear of the curb hydrant.
  {name:'Jade Gate',x:131.26,z:49.3,walk:true,detail:'Street view'},
  {...waterworks,detail:'Forecourt'}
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

function nearest(p,inCar,edges=links){
  let best,dist=Infinity
  for(const edge of edges){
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

// In the middle of a junction the cross street can be nearer than the
// centre of our own lane. Use actual travel (independent of camera yaw)
// only within the same tolerance used to rejoin the road below.
function streetStart(p,inCar,previous,laneRadius){
  const start=nearest(p,inCar)
  if(!previous||start.edge.walk)return start
  const node=start.t<.5?start.edge.a:start.edge.b
  if(node.edges.length<3 || Math.abs(p.x-node.x)>laneRadius || Math.abs(p.z-node.z)>laneRadius)return start
  const dx=Math.abs(p.x-previous.x),dz=Math.abs(p.z-previous.z)
  if(dx<=2*dz && dz<=2*dx)return start
  const alongX=dx>dz
  const through=node.edges.filter(({a,b,walk})=>!walk&&(alongX?a.z===b.z:a.x===b.x))
  if(through.length!==2||through.includes(start.edge))return start
  return nearest(p,inCar,through)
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
function streetDirections(destination,inCar){
  const goal=nearest(destination,false)
  // A car can track the curb 7 m from centre (8 m of road minus its
  // half-width). Measure across the street in plan, independent of grade.
  const rejoin=5, laneRadius=inCar?7:rejoin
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
  return function guide(p,previous){
    const start=streetStart(p,inCar,previous,laneRadius)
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
    // Ignore lane offset on the way to a turn. On the destination street
    // keep the last lateral distance to the pin, even when level with it.
    const onLane=inCar && start.edge.name!==goal.edge.name && Math.hypot(p.x-start.x,p.z-start.z)<=laneRadius
    if(gap>rejoin && !onLane){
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

// Include the ramp outside each door. A player can be between the jambs
// before the floor or indoor camera changes, in either direction.
function passage({x,z}){
  if(x<=13.6||x>houseX+8.16)return
  if(z>73.6&&z<houseZ+9.67)return cinema
  if(Math.abs(z-cafeZ)<2.35)return cafe
}

function cinemaAisle(p){
  const u=p.x-houseX,v=p.z-houseZ
  const steps=[]
  // The north aisle dead-ends against the diagonal wall. Go around
  // the screen end of the seats, then back along the central aisle.
  if(u>2.22){
    let x=p.x,z=p.z
    if(v<=1.06 && u<6.54){
      x=houseX+7.15
      steps.push({x,z})
    }
    // Keep the equipment between the centre and south aisles solid.
    if(x>=houseX+6.54 && v<8.8 && Math.abs(v-4.93)>.35){
      z=houseZ+(v>=6.66?9.03:4.93)
      steps.push({x,z})
    }
    steps.push({x:houseX+1.86,z})
  }
  if(Math.abs(u-v)>.52||u>2.22)steps.push(cinema)
  return steps
}

function cafeAisle(p){
  // Go around the open door handle before crossing to the central aisle.
  const steps=[]
  if(p.z<cafeZ-.43 && p.x<cafeX+2.4)steps.push({x:cafeX+2.4,z:p.z})
  if(Math.abs(p.z-cafeZ)>.36)steps.push({x:steps.at(-1)?.x??p.x,z:cafeZ})
  return steps
}

function walkPath(route,from,points,name,cue){
  for(const to of points){
    const meters=length(from,to)
    if(meters>.0001){
      route.segments.push({from,to,name,cue,walk:true,meters})
      route.distance+=meters
    }
    from=to
  }
  return route
}

// The sideways step to the clear strip can run straight into a tree or
// post. Pass its nearer end first, allowing for the HUD's 10 cm refresh.
function joinSidewalk(steps,p,x){
  let z=p.z
  for(const prop of obstaclesNear(p.x,z,Math.abs(x-p.x)+walkRadius)){
    if((prop.x-p.x)*(prop.x-x)>0)continue
    const gap=prop.halfZ+prop.radius+walkRadius
    if(Math.abs(z-prop.z)>=gap)continue
    z=prop.z+(z<prop.z?-1:1)*(gap+.15)
    steps.push({x:p.x,z})
    break
  }
  steps.push({x,z})
}

function platformPath(route,p){
  // Approach the nearer side of the coach. The west sidewalk has room
  // to wait behind the signpost, clear of the parked lane.
  const {z}=route.goal,steps=[]
  const across=Math.abs(p.x),side=Math.sign(p.x)
  // Include walkers just outside the parked row, even on the road lip.
  const outsideParking=across>=6.6+walkCarGap
  if(platformSide(p)<0)route.goal=outsideParking
    ? {...route.goal,x:-9.55,z:z+1.5}
    : {...route.goal,x:-4.72}
  if(onRails(p))steps.push({x:route.goal.x,z:p.z})
  else if(outsideParking){
    // Keep to the clear strip past the waterfront bollards and curb
    // fixtures. Cross south of the parked bumper at Lombard Gardens.
    const crossingZ=z+1.3
    const aligned=side<0?Math.abs(p.z-z)<=4.6:Math.abs(p.z-crossingZ)<=.65
    if(p.z< -285)steps.push({x:side*12,z:-285})
    else if(!aligned&&(across<10||across>11)){
      const nearProp=obstaclesNear(p.x,p.z,1.4).length>0
      // Beside parked bumpers, line up with the crossing before turning
      // across the row. Don't double back to the sidewalk on a clear curb.
      if(across<8||across<10&&Math.abs(p.z-z)<=6&&!nearProp)steps.push({x:p.x,z:crossingZ})
      else if(across<10||nearProp)joinSidewalk(steps,p,side*10.7)
    }
    const from=steps.at(-1)??p
    if((across>=10||steps.length)&&Math.abs(from.z-crossingZ)>.35)steps.push({x:side*10.7,z:crossingZ})
  }else if(p.x>1.6&&p.z<z-5){
    // Pass the starter coupe before angling toward the stop.
    steps.push({x:3.4,z:z-3})
  }
  return walkPath(route,p,[...steps,route.goal],route.goal.name,'Cable car stop')
}

export function directions(destination,inCar){
  const {approach,name,door}=destination
  const street=streetDirections(approach?{...approach,name,walk:true}:destination,inCar)
  const empty=()=>({segments:[],distance:0,goal:destination,inCar})

  function outside(p,previous){
    // At a Hyde crossing a car can be closer to the cross street than
    // its own centre line. A curb pickup stays on Hyde all the way.
    if(destination.pickup&&inCar&&Math.abs(p.x)<8){
      const meters=length(p,destination)
      const leg={from:p,to:destination,name,walk:false,meters}
      return {segments:[leg],distance:meters,goal:destination,inCar}
    }
    if(destination.stop&&!inCar&&Math.abs(p.x)<=13.6&&Math.abs(p.z-destination.z)<=35){
      return platformPath(empty(),p)
    }
    if(!approach)return street(p,previous)
    // Stay on the pavement round the corner from Lombard to Hyde. Only
    // cut straight across a threshold when already lined up with the gap.
    const pavement=p.x>=10&&p.x<=13.6&&p.z>=70&&p.z<=112
    const corner=p.z>=70&&p.z<=73.6&&p.x>13.6&&p.x<=47
    if(!inCar && (pavement||corner)){
      const steps=[]
      if(corner && destination===cafe)steps.push(cinema.approach)
      const aligned=destination===cinema?Math.abs(p.x-houseX-(p.z-houseZ))<=.52:
        Math.abs(p.z-cafeZ)<=.36
      if(!aligned)steps.push(approach)
      return walkPath(empty(),p,[...steps,destination],name,door)
    }
    const route=street(p,previous)
    route.goal=destination
    const last=route.segments.at(-1)
    if(last?.walk)last.cue=door
    return walkPath(route,approach,[destination],name,door)
  }

  return (p,previous)=>{
    const inside=!inCar&&passage(p)
    if(!inside)return outside(p,previous)
    if(inside===destination){
      if(inside.reached(p.x,p.z))return empty()
      return walkPath(empty(),p,[...inside.aisle(p),destination],name,inside===cafe?'Coffee counter':door)
    }
    const route=outside(inside.approach)
    const exit=walkPath(empty(),p,[...inside.aisle(p),inside.approach],inside.exit,inside.exit)
    route.segments.unshift(...exit.segments)
    route.distance+=exit.distance
    return route
  }
}

export function atDestination({goal,inCar,segments},p,onFoot=!inCar,nearId,blocked=false,service){
  if(goal.stop){
    if(service?.tram.riding)return service.tram.stopped&&service.tram.current===goal.name
    return onFoot&&service?.stop===goal.stop&&!service.obstruction
  }
  if(goal.id!==undefined)return onFoot&&!blocked&&goal.id===nearId
  if(goal.reached)return onFoot&&goal.reached(p.x,p.z)
  if(goal.stand)return !inCar&&standAt(p)===goal.stand
  return Math.hypot(goal.x-p.x,goal.z-p.z)<(inCar?6.5:4.3)&&!(inCar&&segments.some(s=>s.walk))
}

function walkHandoff(speed,meters,blocked){
  if(!stoppedForExit(speed))return {control:'Space',text:'Brake to exit',meters}
  if(blocked)return {symbol:'↔',text:'Reposition car',detail:'Doors blocked',meters}
  return {control:'KeyE',text:'Exit and walk',meters}
}

export function instruction(route,yaw,speed=0,blocked=false){
  const {segments,inCar,goal,distance}=route
  let meters=0,previous
  if(!inCar&&blocked)return {symbol:'!',text:'Doors blocked',detail:'Try another car',meters:distance}
  const ahead=segments[0]
  if(!inCar&&ahead?.cue){
    const angle=Math.atan2(ahead.to.x-ahead.from.x,ahead.from.z-ahead.to.z)-yaw
    return {symbol:'↑',angle,text:ahead.cue,meters:ahead.meters}
  }
  if(ahead && !(inCar&&ahead.walk) && ahead.name!=='Join route'){
    const x=ahead.to.x-ahead.from.x,z=ahead.to.z-ahead.from.z
    if(x*Math.sin(yaw)-z*Math.cos(yaw)<-.69*Math.hypot(x,z)){
      return {symbol:'↶',text:'Turn around',meters:distance}
    }
  }
  for(const leg of segments){
    if(inCar&&leg.walk)return meters>45
      ? {symbol:'↑',text:goal.name,meters:distance}
      : walkHandoff(speed,distance,blocked)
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
