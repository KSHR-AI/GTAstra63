import {coffeeCost} from './city.js'
import {landmarks,sights} from './navigation.js'
import {motorworksWaypoint,inBay} from './motorworks.js'
import {vehicleName} from './vehicle-directory.js'
import {pulseKey} from './pulse-panel.js'

const gap=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)
const compass=['N','NE','E','SE','S','SW','W','NW']
export function bearing(p,place){
  const sector=Math.round(Math.atan2(place.x-p.x,p.z-place.z)*4/Math.PI)
  return gap(p,place)<3?'Nearby':Math.round(gap(p,place))+' m '+compass[(sector+8)%8]
}

function markedCar({p,cars,garage,recent,ride}){
  let closest
  for(const [id,car] of cars.entries()){
    if(car===ride||!garage.available(car,recent)||closest&&gap(p,car.p)>=gap(p,closest))continue
    closest={id,x:car.p.x,z:car.p.z,name:'Unowned '+vehicleName(car),walk:true,claim:true}
  }
  return closest
}

export function activityKeys(menu,pad){
  return {
    guide:pad?'R3':menu.label('KeyI'),offer:pad?'D-pad ↓':menu.label('KeyJ'),
    service:pad?'D-pad ←':menu.label('KeyU'),enter:pad?'Y':menu.label('KeyE'),
    night:pad?'Pause → Night':menu.label('KeyN')+' → Night',
    coast:pad?'Pause → Coast':menu.label('KeyV')+' → Coast',
    pulse:pad?'D-pad →':pulseKey(menu)==='KeyO'?'O':']',link:pad?'RT':'F or click'
  }
}

const nearestRiders=({fares,p})=>fares.pickups().sort((a,b)=>gap(p,a)-gap(p,b))
function nextStep(s,k,rider){
  const f=s.fares.status()
  if(s.blocked)return s.blocked
  if(!f.night)return s.dimming?'Wait for nightfall':k.night+' to meet riders'
  if(!s.ride)return k.enter+' to take a car · Face north on Hyde'
  if(f.rider===rider.pickup){
    if(f.offer)return k.offer+' to offer a lift'
    if(f.state==='listening')return 'Wait for '+f.rider+' to wave again'
    if(f.alongside&&f.hint)return f.hint
  }
  return 'Stop facing north on Hyde, right of the tracks'
}

// Build only on an explicit request. Picking a destination is a preview,
// and never calls an action or changes the current route.
export function activityGuide(s,k,city){
  const {p,garage,cars}=s
  const f=s.fares.status()
  const entries=nearestRiders(s).map(place=>{
    const ready=f.offer&&f.rider===place.pickup
    return {place,detail:nextStep(s,k,place)+(s.blocked||ready?'':' · '+k.offer+' for a lift')}
  })
  const marked=markedCar(s)
  if(marked)entries.push({place:marked,detail:cars[marked.id].obj.userData.plate+' · '+
    (s.blocked||'On foot, '+k.service+' to claim · pursuit risk. '+k.enter+' to borrow.')})
  const stored=garage.stored()
  entries.push({place:motorworksWaypoint,detail:s.blocked||(stored?
    'Walk into the bay. '+k.service+' beside '+stored.obj.userData.plate+' to retrieve.':
    'Drive north into the striped bay. Stop and press '+k.service+' for service.')})
  entries.push({place:sights.find(place=>place.name==='Sunset Coffee'),
    detail:city.coffee?'Complete a fare before buying again.':k.enter+' at the counter · $'+coffeeCost+' for local trust.'})
  entries.push({place:landmarks.find(place=>place.name==='Hyde Street Pier'),
    detail:k.coast+' · Watch fog roll across the bay.'})
  const rep=city.reputation(p.x,p.z),tip=city.tip(p.x,p.z)
  const area=city.district(p.x,p.z)+' · Rep '+(rep>0?'+':'')+rep
  return {entries,area:area+(tip?' · +$'+tip+' per fare':' · Tips at +5'),
    pulse:'Pulse · '+k.pulse+' on foot · '+k.link+' to link'}
}

export function liftAdvice(s,k){
  const f=s.fares.status()
  if(s.fares.busy){
    if(f.alongside&&f.hint)return [f.rider,f.hint,true]
    return [f.rider,f.state==='riding'?'Drive to '+f.goal+' and stop.':'Stay stopped until the door closes.']
  }
  if(s.blocked)return ['Night fares',s.blocked]
  if(f.state==='walking')return [f.rider,'Let the rider reach the sidewalk.']
  const closest=nearestRiders(s)[0]
  if(!closest)return ['No riders waiting','Leave the block and try again after dark.']
  const title=closest.pickup+' · '+bearing(s.p,closest)
  if(f.alongside&&f.rider===closest.pickup&&f.hint)return [title,f.hint+' · '+k.guide+' for map',true]
  if(!f.night||!s.ride||f.rider===closest.pickup&&gap(s.p,closest)<14){
    return [title,nextStep(s,k,closest)+' · '+k.guide+' for map']
  }
  return [title,k.guide+' for route · Stop facing north on Hyde.']
}

export function serviceAdvice(s,k){
  if(s.blocked)return ['Motorworks',s.blocked]
  const {ride,p,garage}=s
  if(ride&&inBay(p))return ['Motorworks','Brake to a stop, then press '+k.service+'.']
  if(ride||garage.stored()&&gap(p,motorworksWaypoint)<26){
    const title='Motorworks · '+bearing(p,motorworksWaypoint)
    if(garage.stored())return [title,'Retrieve '+garage.stored().obj.userData.plate+' on foot first. '+k.guide+' for route.']
    return [title,gap(p,motorworksWaypoint)<10?'Drive north between the gold lines.':k.guide+' for route · Stop inside the striped bay.']
  }
  const car=markedCar(s)
  if(!car)return ['No unowned cars nearby',k.guide+' for Motorworks · Bring a car for service.']
  return [car.name+' · '+bearing(p,car),k.guide+' for route · Stand beside '+s.cars[car.id].obj.userData.plate+' to claim.']
}
