import * as T from 'three'
import {streetLight} from "./streetLight.js"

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
  // Rotating alternate octaves breaks up the square lattice. The 3:4:5
  // rotation still tiles exactly because each grid is a multiple of five.
  const rotate=n===20||n===80||n===320
  const c=(rotate?.6:1)*n/size,s=(rotate?.8:0)*n/size
  for(let y=0;y<size;y++){
   for(let x=0;x<size;x++){
    const u=c*x-s*y+n,v=s*x+c*y
    const i=Math.floor(u)%n,j=(i+1)%n,fx=smooth(u-Math.floor(u))
    const row=Math.floor(v)%n,a=row*n,b=((row+1)%n)*n,fy=smooth(v-Math.floor(v))
    const lo=grid[a+i]+fx*(grid[a+j]-grid[a+i])
    const hi=grid[b+i]+fx*(grid[b+j]-grid[b+i])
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
export function atmosphere(scene){
 const noon = new URLSearchParams(globalThis.location?.search).get('light') === 'noon'
 const direction = (noon ? new T.Vector3(.18,.94,.29) : new T.Vector3(-.46,.305,-.84)).normalize()
 const {weather}=scene.userData
 const cloud=weather?.cloud??{value:0},mist=weather?.mist??{value:0}
 scene.userData.sunDirection = direction
 scene.userData.noon = noon
 scene.userData.streetEnv = scene.environment = streetLight(direction,noon)
 scene.environmentIntensity = noon ? .67 : .556
 scene.fog = new T.Fog(noon ? 0xc3d5e3 : 0xc4d1e0, 12, noon ? 1150 : 990)
 // The filtered panorama already supplies diffuse light. Add only a small
 // residual sky and warm bounce to hold detail on the shaded side of the street.
 const fill=new T.HemisphereLight(0xcde1ff,0xffdfc6, noon ? .6 : .58)
 scene.add(fill)
 const sun = new T.DirectionalLight(noon ? 0xfff2e0 : 0xffd2a0, noon ? 2.79 : 5.55)
 sun.castShadow = true
 const extent = 44
 Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:210})
 sun.shadow.camera.updateProjectionMatrix()
 scene.add(sun,sun.target)
 const field = cloudField()
 scene.userData.cloudField = field
 scene.userData.skyClock = weather?.time??{value:0}
 const sky=new T.Mesh(new T.SphereGeometry(1500,32,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,fog:true,
  uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),sun:{value:direction},t:scene.userData.skyClock,field:{value:field},day:{value:noon?1:0},
   cover:cloud,marine:mist},
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 v;
  uniform vec3 sun,fogColor;
  uniform float t,day,cover,marine;
  uniform sampler2D field;
  void main(){
   vec3 d=normalize(v);
   float y=max(0.,d.y);
   float angle=max(0.,1.-dot(d,sun));
   float glow=1./(1.+angle*7.);
   // Work in linear light. The warm forward lobe is strongest just above
   // the marine layer, and falls away towards the antisolar horizon.
   vec3 mist=mix(vec3(.64,.706,.79),vec3(.56,.71,.84),day);
   vec3 blue=mix(vec3(.041,.209,.534),vec3(.024,.159,.46),day);
   vec3 core=mix(vec3(1.,.699,.41),vec3(1.,.93,.8),day);
   vec3 c=mix(blue,mist,exp(-mix(3.4,3.45,day)*y));
   c+=.28*glow*glow*core;

   // Advection in two thin layers. Stretch the upper wisps across the wind
   // and sample towards the light to separate warm cloud rims and blue cores.
   vec2 p=d.xz/(y+.12);
   vec2 uv=p*vec2(.28,.18)+vec2(.5+t*.00072,.34);
   float warp=texture2D(field,uv*.83).r-.5;
   uv+=vec2(.097,.121)*warp;
   float n=texture2D(field,uv).r;
   float lit=texture2D(field,uv+sun.xz*vec2(.011,.015)).r;
   float wisp=texture2D(field,p*vec2(.32,.52)+vec2(.21+t*.001,warp*.18)).r;
   float bank=smoothstep(.507,.68,n+.34*(wisp-.5)-.026*day);
   float veil=smoothstep(.51,.76,wisp+.23*warp);
   float shade=clamp(2.7*(lit-n)+smoothstep(.62,.83,n),0.,1.);
   vec3 rim=mix(vec3(1.,.973,.955),core,glow*.47);
   float rimLight=clamp((n-lit)*3.,0.,1.)*glow;
   vec3 cloud=mix(rim,vec3(.39,.46,.58),shade*.92)+core*rimLight*.75;
   c=mix(c,rim,.50*veil*smoothstep(.023,.18,y));
   c=mix(c,cloud,.91*bank*smoothstep(.018,.094,y));

   float halo=.72/(1.+angle*70.)+2./(1.+angle*1260.);
   float disc=1.-smoothstep(.00001,.00003,angle);
   c+=core*(halo+disc*8.)*(1.-bank*.61);
   if(cover>0.){
    // A fast, low deck moves in from the water below the bright upper layer.
    // Cloud bases lose contrast as the sightline approaches the sea fog.
    vec2 low=d.xz/(y+.24)*vec2(.142,.187)+vec2(-.0017,.00069)*t;
    float sheet=texture2D(field,low+warp*.082).r;
    float broken=texture2D(field,low*1.76+sheet*.13).r;
    float thickness=smoothstep(.39,.755,sheet+.37*(broken-.44)+.23*(n-.48));
    float brightness=.35+.18*glow-.16*thickness-.042*shade;
    vec3 overcast=vec3(.72,.828,.975)*brightness;
    vec3 horizon=mix(vec3(.437,.503,.588),vec3(.533,.584,.626),marine);
    overcast=mix(overcast,horizon,exp(-3.*y));
    float opacity=cover*(1.+.245*marine+.09*(broken-.5));
    c=mix(c,overcast,clamp(opacity,0.,1.));
   }
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   // Use the same colour space and extinction as the far silhouettes.
   float lowHaze=smoothstep(.43,.96,marine)*(1.-smoothstep(.155,.35,y));
   gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,lowHaze);
  }`
 }))
 sky.name='Marine sky'
 sky.renderOrder=1000
 scene.add(sky)
 // Quantize the light in shadow-map pixels to prevent crawling during movement.
 const right=new T.Vector3().crossVectors(sun.up,direction).normalize()
 const up=new T.Vector3().crossVectors(direction,right)
 const clearFog=scene.fog.color.clone(),grey=new T.Color(0xb1c1cb),fog=new T.Color(0xc5cdd1)
 const clearSun=sun.color.clone(),diffuseSun=new T.Color(0xe7f0fe)
 const clearFill=fill.color.clone(),rainFill=new T.Color(0xc1d0e2)
 const clearBounce=fill.groundColor.clone(),rainBounce=new T.Color(0xa2afbd)
 const sunlight=sun.intensity,ambient=fill.intensity,reflection=scene.environmentIntensity
 const horizon=scene.fog.far
 return (camera,p,time)=>{
  sky.position.copy(camera.position)
  sky.material.uniforms.t.value=time
  const density=mist.value, veil=cloud.value
  // Interpolate extinction (inverse visibility), so the far bank recedes
  // smoothly and the first block remains navigable even in dense fog.
  scene.fog.near=12-10*density
  scene.fog.far=1/((1-density*density)/horizon+density*density/237)
  scene.fog.color.copy(clearFog).lerp(grey,veil).lerp(fog,density*density)
  scene.environmentIntensity=reflection*(1-.21*veil)
  sun.color.copy(clearSun).lerp(diffuseSun,veil)
  sun.intensity=sunlight*(1-.94*veil)
  fill.color.copy(clearFill).lerp(rainFill,veil)
  fill.groundColor.copy(clearBounce).lerp(rainBounce,veil)
  fill.intensity=ambient+1.52*veil
  sun.shadow.mapSize.setScalar(scene.userData.graphics.shadowSize)
  const size=2*extent/sun.shadow.mapSize.x
  sun.shadow.normalBias=.51*size
  sun.shadow.bias=-.31*size/sun.shadow.camera.far
  sun.shadow.radius=1.08+.025/size+veil*1.55
  sun.target.position.copy(p)
  for(const axis of [right,up]){
   const d=p.dot(axis)
   sun.target.position.addScaledVector(axis,Math.round(d/size)*size-d)
  }
  sun.position.copy(sun.target.position).addScaledVector(direction,104)
 }
}
