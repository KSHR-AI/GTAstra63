import * as T from 'three'

// Bake a stand-in for the Hyde intersection once, in equirectangular coordinates.
// The lower hemisphere supplies warm pavement bounce. Recessed windows, cornices,
// foliage and clear sky give the coupe and window glass different things to reflect.
// No camera renders or readbacks are needed while driving.
export function streetLight(sun, noon) {
  const w = 1024, h = w/2, rgba = new Uint8Array(w*h*4)
  const colors = [[97,128,132],[197,118,92],[220,208,183],[131,142,145],[94,106,124]]
  const elevations = [12.8,10.4,13.2,10.7,9.9]
  const wrap = (v,n) => (v%n+n)%n
  const frac = x => x - Math.floor(x)
  const road = [78,74,72], line = [172,136,82]
  const trim = [238,222,198], glass = [54,67,82], roof = [81,76,73]
  const put = (i,r,g,b) => {
    rgba[i] = Math.min(255,r)
    rgba[i+1] = Math.min(255,g)
    rgba[i+2] = Math.min(255,b)
    rgba[i+3] = 255
  }
  for(let row=0; row<h; row++){
    const pitch = Math.PI*((row+.5)/h-.5)
    const slope = Math.tan(pitch), y = Math.sin(pitch), radial = Math.cos(pitch)
    const air = Math.exp(-(noon ? 3.45 : 2.45)*Math.max(0,y))
    for(let col=0; col<w; col++){
      const i = 4*(row*w+col)
      const angle = 2*Math.PI*((col+.5)/w-.5)
      const x = Math.cos(angle), z = Math.sin(angle)
      // Cast to the two rows of houses, leaving the road open at both ends.
      const d = 15/Math.max(.001,Math.abs(x))
      const u = z*d+3, v = slope*d+1.3
      const house = wrap(Math.floor(u/10)+(x>0?1:4),colors.length)
      const top = elevations[house], bay = frac(u*.3)
      const gable = (1-Math.abs(frac(u*.1)*2-1))*2
      if(v<0){
        const across = Math.abs(1.1-1.3*x/slope)
        const [r,g,b] = Math.abs(across-.18)<.07 ? line : road
        const light = .77+.23*frac(Math.sin(across*5+z*33)*17)
        put(i,r*light,g*light,b*light)
      } else if(d<92 && v<top+gable){
        const tier = frac(v/3.35)
        const frame = Math.abs(bay-.5)
        const pane = frame<.32 && tier>.16 && tier<.76
        let paint = v>top+.24 ? roof : colors[house]
        if(tier<.07 || Math.abs(v-top)<.25 || frame>.47) paint=trim
        if(pane) paint = frame<.022 || frame>.28 || Math.abs(tier-.47)<.036 ? trim : glass
        // The street-facing wall normal reverses on the opposite sidewalk.
        const direct = Math.max(0,-Math.sign(x)*sun.x)
        const light = ((noon ? .63 : .49)+.97*direct) * (tier>.87 ? .64 : 1)
        put(i,paint[0]*light,paint[1]*light,paint[2]*light)
      } else {
        const delta = 1-(sun.x*x+sun.z*z)*radial-sun.y*y
        const glow = (noon?75:97)/(1+12*delta)
        put(i,58+167*air+glow,125+97*air+.67*glow,184+40*air+.39*glow)
      }
    }
  }
  // Broken leaf silhouettes are most visible in grazing reflections.
  for(const col of [102,200,318,465,611,827,912]){
    for(let y=0;y<135;y++){
      const x=col+Math.round(8*Math.sin(col+y*.014))
      for(let dx=-2;dx<=2;dx++) put(4*((h/2-18+y)*w+x+dx),52,45,38)
      if(y<75) continue
      const radius = Math.sqrt(900-(y-105)**2)
      for(let dx=-radius;dx<radius;dx++){
        const leaf = frac(Math.sin(dx*27+y*73)*593)
        if(leaf>.13) put(4*((h/2-18+y)*w+x+Math.floor(dx)),32+leaf*42,47+leaf*44,25+leaf*18)
      }
    }
  }
  const map = new T.DataTexture(rgba,w,h)
  map.mapping = T.EquirectangularReflectionMapping
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
