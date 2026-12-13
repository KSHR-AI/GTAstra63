import * as T from 'three'
import {streetLight} from './streetLight.js'
import {lunarRelief,marineSky,rotatedCloudGrid} from './clouds.js'
import {night,sunset,fixedArc} from './daylight.js'
import {cityHour,cycleMix,dawn,highSun,solarDirection} from './city-time.js'

// Bake tileable turbulence once. Mipmapping keeps the cloud banks steady at
// the horizon where a single pixel can span many kilometres of the layer.
function cloudField(){
 const size=512,field=new Float32Array(size*size)
 let seed=2731,weight=.35
 const smooth=x=>x*x*(3-2*x)
 for(let n=10;n<=320;n*=2){
  const grid=new Float32Array(n*n)
  for(let i=0;i<grid.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   grid[i]=seed/4294967296
  }
  // Rotating alternate octaves breaks up the square lattice.
  const rotate=n===20||n===80||n===320
  const samples=rotate?rotatedCloudGrid(grid,n):grid,stride=rotate?2*n:n
  const c=(rotate?.6:1)*n/size,s=(rotate?.8:0)*n/size
  for(let y=0;y<size;y++){
   for(let x=0;x<size;x++){
    const u=c*x-s*y+n,v=s*x+c*y
    const i=Math.floor(u)%stride,j=(i+1)%stride,fx=smooth(u-Math.floor(u))
    const row=Math.floor(v)%stride,a=row*stride,b=((row+1)%stride)*stride,fy=smooth(v-Math.floor(v))
    const lo=samples[a+i]+fx*(samples[a+j]-samples[a+i])
    const hi=samples[b+i]+fx*(samples[b+j]-samples[b+i])
    field[y*size+x]+=weight*(lo+fy*(hi-lo))
   }
  }
  weight*=.68
 }
 const density=new Uint8Array(field.length)
 for(let i=0;i<field.length;i++)density[i]=Math.round(field[i]*255)
 const map=new T.DataTexture(density,size,size,T.RedFormat)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.minFilter=T.LinearMipmapLinearFilter
 map.magFilter=T.LinearFilter
 map.generateMipmaps=true
 map.needsUpdate=true
 return map
}

// Single source for direct light, cloud rims, reflections and water glints.
export function atmosphere(scene,canvas){
 const noon = new URLSearchParams(globalThis.location?.search).get('light') === 'noon'
 // Raking light clears the ridge and passes through the west palm crown
 // before reaching the line of parked cars on the east side of Hyde.
 const dayDirection = (noon ? new T.Vector3(.18,.94,.29) : new T.Vector3(-.244,.335,-1)).normalize()
 // Just above the saddle to the right of the east tower from the pier.
 // Keep the same vector in the sky, specular highlights and moving shadow.
 const eveningDirection = new T.Vector3(-.118,.152,-.98).normalize()
 const direction = dayDirection.clone()
 const moving=new T.Vector3()
 const {weather}=scene.userData
 const cloud=weather?.cloud??{value:0},mist=weather?.mist??{value:0}
 scene.userData.sunDirection = direction
 scene.userData.sunPath = [dayDirection,eveningDirection]
 scene.userData.noon = noon
 const dayFactor=scene.userData.dayFactor={value:noon?1:0}
 scene.userData.streetEnv = scene.environment = streetLight(dayDirection,noon)
 scene.environmentIntensity = noon ? .67 : .556
 scene.fog = new T.Fog(noon ? 0xb9cfe0 : 0xc1ccd7, 12, noon ? 1150 : 1060)
 // The filtered panorama already supplies diffuse light. Add only a small
 // residual sky and warm bounce to hold detail on the shaded side of the street.
 const fill=new T.HemisphereLight(0xcbdfff,0xffd9b5, noon ? .645 : .58)
 scene.add(fill)
 const sun = new T.DirectionalLight(noon ? 0xfff2e0 : 0xffd39f, noon ? 2.85 : 6.12)
 sun.castShadow = true
 canvas?.addEventListener('webglcontextlost',()=>sun.shadow.dispose())
 const extent = 44
 Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:210})
 sun.shadow.camera.updateProjectionMatrix()
 scene.add(sun,sun.target)
 const field = cloudField()
 scene.userData.cloudField = field
 scene.userData.skyClock = weather?.time??{value:0}
 const inversion=scene.userData.inversion={
  hydeBank:weather?.bank??{value:new T.Vector3()},hydeSun:{value:direction},hydeLight:{value:new T.Vector3()}
 }
 const sky=new T.Mesh(new T.SphereGeometry(1500,32,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,fog:true,
  uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),sun:{value:direction},t:scene.userData.skyClock,field:{value:field},day:dayFactor,
   ...inversion,cover:cloud,marine:mist,night,sunset,dawn,cityHour,cycleMix,lunar:{value:lunarRelief(field)}},
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:marineSky
 }))
 sky.name='Marine sky'
 sky.renderOrder=1000
 scene.add(sky)
 // Quantize the light in shadow-map pixels to prevent crawling during movement.
 const right=new T.Vector3(),up=new T.Vector3()
 const axes=[right,up]
 const clearFog=new T.Color(0xc1ccd7),noonFog=new T.Color(0xb9cfe0),grey=new T.Color(0xb1c1cb),fog=new T.Color(0xc5cdd1)
 const clearSun=new T.Color(0xffd39f),noonSun=new T.Color(0xfff2e0),diffuseSun=new T.Color(0xe7f0fe)
 const clearFill=fill.color.clone(),rainFill=new T.Color(0xc1d0e2)
 const clearBounce=fill.groundColor.clone(),rainBounce=new T.Color(0xa2afbd)
 const lunar=new T.Color(0xa2c8ff),twilight=new T.Color(0xff9559)
 const nightSky=new T.Color(0xb5ceff),nightGround=new T.Color(0x8d8693)
 const nightFog=new T.Color(.058,.091,.16),rainFog=new T.Color(.039,.056,.084)
 const seaFog=new T.Color(.066,.081,.107),lowSun=new T.Color(.84,.53,.39)
 const nightHaze=new T.Color()
 const amber=new T.Color(1.,.435,.154),apricot=new T.Color(.67,.342,.242)
 const eveningSky=new T.Color(.566,.637,.965),stone=new T.Color(.868,.531,.385)
 const rose=new T.Color(.75,.46,.37),morning=new T.Color(1,.59,.337)
 const apricotHaze=new T.Color(),goldLight=new T.Color()
 function illuminate(){
  // Let sunlight reach the ridge. The shader supplies extinction below it.
  const bank=inversion.hydeBank.value.x
  const density=mist.value*(1-.89*bank), veil=cloud.value*(1-.88*bank)
  inversion.hydeLight.value.set(night.value,sunset.value,scene.userData.graphics?.name==='max'?1:1.67)
  const blend=cycleMix.value,arc=sunset.value
  const overhead=dayFactor.value=blend ? highSun.value : (noon?1:0)
  const fixed=blend?fixedArc.value:arc
  direction.lerpVectors(dayDirection,eveningDirection,fixed).normalize()
  if(blend)direction.lerp(solarDirection(cityHour.value,moving),blend).normalize()
  right.crossVectors(sun.up,direction).normalize()
  up.crossVectors(direction,right)
  // Keep the street readable under a cool open sky. Warm direct light
  // falls away under the marine layer before the lamps reach full power.
  const gold=arc*(1-veil)
  const day=(1-night.value)**2
  const dusk=4*night.value*(1-night.value)*(1-.75*overhead)*(1-veil)
  const moon=T.MathUtils.smoothstep(night.value,.49,.99)
  const sunlight=T.MathUtils.lerp(6.12,2.85,overhead)
  const ambient=T.MathUtils.lerp(.58,.645,overhead)
  const reflection=T.MathUtils.lerp(.556,.67,overhead)
  const horizon=T.MathUtils.lerp(1060,1150,overhead)
  // Interpolate extinction (inverse visibility), so the far bank recedes
  // smoothly and the first block remains navigable even in dense fog.
  scene.fog.near=12-10*density
  scene.fog.far=1/((1-density*density)/horizon+density*density/237)
  nightHaze.copy(nightFog).lerp(rainFog,veil).lerp(seaFog,density*density)
  apricotHaze.copy(apricot).lerp(rose,dawn.value)
  goldLight.copy(amber).lerp(morning,dawn.value)
  scene.fog.color.copy(clearFog).lerp(noonFog,overhead).lerp(lowSun,.43*dusk).lerp(grey,veil)
    .lerp(fog,density*density).lerp(nightHaze,1-day).lerp(apricotHaze,.61*gold)
  scene.environmentIntensity=T.MathUtils.lerp(.067,reflection,day)*(1-.21*veil)+.057*gold
  sun.color.copy(clearSun).lerp(noonSun,overhead).lerp(twilight,dusk).lerp(goldLight,arc).lerp(diffuseSun,veil).lerp(lunar,moon)
  sun.intensity=(sunlight*day+.35*moon+gold*(.95+1.25*overhead))*(1-.94*veil)
  fill.color.copy(clearFill).lerp(rainFill,veil).lerp(nightSky,1-day).lerp(eveningSky,gold)
  fill.groundColor.copy(clearBounce).lerp(rainBounce,veil).lerp(nightGround,1-day).lerp(stone,gold)
  fill.intensity=T.MathUtils.lerp(.247+.048*veil,ambient+1.52*veil,day)+.19*gold
 }
 illuminate()
 return (camera,p,time)=>{
  sky.position.copy(camera.position)
  sky.material.uniforms.t.value=time
  illuminate()
  sun.shadow.mapSize.setScalar(scene.userData.graphics.shadowSize)
  const size=2*extent/sun.shadow.mapSize.x
  sun.shadow.normalBias=.51*size
  sun.shadow.bias=-.31*size/sun.shadow.camera.far
  sun.shadow.radius=1.08+.025/size+cloud.value*1.55
  sun.target.position.copy(p)
  for(const axis of axes){
   const d=p.dot(axis)
   sun.target.position.addScaledVector(axis,Math.round(d/size)*size-d)
  }
  sun.position.copy(sun.target.position).addScaledVector(direction,104)
 }
}
