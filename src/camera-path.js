export const cameraTitles = {
  downtown: 'Downtown sidewalk',
  hill: 'Hill descent',
  waterfront: 'Waterfront pan'
}

// Elapsed callback time drives the view independently of simulation ticks.
export function cameraPath(route, t, ground) {
  if (route === 'downtown') {
    // Follow the inside edge of the sidewalk, clear of the tree wells and
    // the pedestrian lane. Ease over curb lips along one walking stride.
    const x = 108.25, z = 215 - 410*t
    const level = at => {
      let sum=0
      for(let i=-5;i<=5;i++)sum+=(6-Math.abs(i))*ground(x,at+i*.16)
      return sum/36
    }
    return {position:[x, level(z)+1.7, z], target:[x+4*Math.sin(2*Math.PI*t), level(z-10)+1.65, z-10]}
  }
  if (route === 'hill') {
    const z = 80 - 360*t
    return {position:[2, ground(2,z)+3, z], target:[2, ground(2,z-16)+1.35, z-16]}
  }
  const angle = (t-.5)*Math.PI
  return {position:[0, 1.89, -358], target:[20*Math.sin(angle), 4, -358-20*Math.cos(angle)]}
}
