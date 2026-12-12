import {pathCenter} from './street-surface.js'

// Routes only hold immutable layout data. Direction, pauses and turning
// belong to the individual walker and reset with a loaded game.
export function routeCenter(route,along) {
  if (route.kind==='garden') return pathCenter(30,along-route.center)
  return route.center + .38*Math.sin(along*.17+route.phase)
}

export function strolls(seed) {
  let state = seed>>>0
  const random = () => (state=Math.imul(state,1664525)+1013904223>>>0)/4294967296
  const list = []
  function start(kind,center,low,high,at,dir) {
    const route = {kind,center,low,high,phase:random()*2*Math.PI}
    const alongX = kind==='promenade'
    const along = at + 3*(random()-.5)
    const side = routeCenter(route,along)
    list.push({x:alongX ? along : side,z:alongX ? side : along,dir,alongX,route})
  }
  // Leave the middle of Hyde's gateway free. A pair follows each half
  // of the waterfront, occasionally stopping to face the bay.
  for (const sign of [-1,1]) {
    const low = sign<0 ? -76 : 7, high = sign<0 ? -7 : 76
    start('promenade',-290.2+random(),low,high,sign*15,sign)
    start('promenade',-295.2+random(),low,high,sign*41,-sign)
    start('pier',sign*(2.75+random()*.4),-365,-303,sign<0 ? -312 : -347,sign)
  }
  for (const center of [-30,-90]) {
    start('garden',center,center-17,center+17,center-7,1)
  }
  return list
}
