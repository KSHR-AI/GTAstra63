import * as T from 'three'
import {streetLight} from "./streetLight.js"

// Bake tileable turbulence once. Mipmapping keeps the cloud banks steady at
// the horizon where a single pixel can span many kilometres of the layer.
function cloudField(){
 const size=512,field=new Float32Array(size*size)
 let seed=2731,weight=.41
 const smooth=x=>x*x*(3-2*x)
 for(let n=8;n<=256;n*=2){
  const grid=new Float32Array(n*n)
  for(let i=0;i<grid.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   grid[i]=seed/4294967296
  }
  for(let y=0;y<size;y++){
   const v=y*n/size,row=Math.floor(v),a=row*n,b=((row+1)%n)*n
   const fy=smooth(v-row)
   for(let x=0;x<size;x++){
    const u=x*n/size,i=Math.floor(u),j=(i+1)%n,fx=smooth(u-i)
    const lo=grid[a+i]+fx*(grid[a+j]-grid[a+i])
    const hi=grid[b+i]+fx*(grid[b+j]-grid[b+i])
    field[y*size+x]+=weight*(lo+fy*(hi-lo))
   }
  }
  weight*=.61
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
 const direction = (noon ? new T.Vector3(.18,.94,.29) : new T.Vector3(-.57,.36,-.74)).normalize()
 scene.userData.sunDirection = direction
 scene.userData.noon = noon
 scene.userData.streetEnv = scene.environment = streetLight(direction,noon)
 scene.environmentIntensity = noon ? .67 : .54
 scene.fog = new T.Fog(noon ? 0xc3d5e3 : 0xd6d3d4, 12, noon ? 1150 : 990)
 // The filtered panorama already supplies diffuse light. Add only a small
 // residual sky and warm bounce to hold detail on the shaded side of the street.
 scene.add(new T.HemisphereLight(0xc6deff,0xffd9c1, noon ? .6 : .49))
 const sun = new T.DirectionalLight(noon ? 0xfff2e0 : 0xffd6a5, noon ? 2.79 : 4.27)
 sun.castShadow = true
 const extent = 44
 Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:210})
 sun.shadow.camera.updateProjectionMatrix()
 scene.add(sun,sun.target)
 const field = cloudField()
 scene.userData.cloudField = field
 scene.userData.skyClock = {value:0}
 const sky=new T.Mesh(new T.SphereGeometry(1500,32,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  uniforms:{sun:{value:direction},t:scene.userData.skyClock,field:{value:field},day:{value:noon?1:0}},
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 v;
  uniform vec3 sun;
  uniform float t,day;
  uniform sampler2D field;
  void main(){
   vec3 d=normalize(v);
   float y=max(0.,d.y);
   float angle=max(0.,1.-dot(d,sun));
   float glow=1./(1.+angle*7.);
   // Work in linear light. The warm forward lobe is strongest just above
   // the marine layer, and falls away towards the antisolar horizon.
   vec3 mist=mix(vec3(.69,.68,.72),vec3(.58,.70,.8),day);
   vec3 blue=mix(vec3(.052,.185,.423),vec3(.026,.162,.414),day);
   vec3 core=mix(vec3(1.,.69,.39),vec3(1.,.93,.8),day);
   vec3 c=mix(blue,mist,exp(-2.9*y));
   c+=.36*glow*glow*core;

   // Advection in two thin layers. Stretch the upper wisps across the wind
   // and sample towards the light to separate warm cloud rims and blue cores.
   vec2 p=d.xz/(y+.075);
   vec2 uv=p*vec2(.14,.16)+vec2(.5+t*.00072,.34);
   float warp=texture2D(field,uv*2.3).r-.5;
   uv+=vec2(.046,.067)*warp;
   float n=texture2D(field,uv).r;
   float lit=texture2D(field,uv+sun.xz*vec2(.017,.025)).r;
   float wisp=texture2D(field,p*vec2(.19,.9)+vec2(.21+t*.001,warp*.2)).r;
   float bank=smoothstep(.55,.73,n+.33*(wisp-.5));
   float veil=smoothstep(.53,.79,wisp);
   float shade=clamp(2.35*(lit-n)+smoothstep(.64,.85,n),0.,1.);
   vec3 rim=mix(vec3(.97,.95,.93),core,glow*.51);
   vec3 cloud=mix(rim,vec3(.38,.46,.59),shade*.98);
   c=mix(c,rim,.36*veil*smoothstep(.023,.18,y));
   c=mix(c,cloud,.89*bank*smoothstep(.01,.12,y));

   float halo=.58/(1.+angle*54.)+2./(1.+angle*1260.);
   float disc=1.-smoothstep(.00001,.00003,angle);
   c+=core*(halo+disc*8.)*(1.-bank*.61);
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 }))
 sky.renderOrder=1000
 scene.add(sky)
 // Quantize the light in shadow-map pixels to prevent crawling during movement.
 const right=new T.Vector3().crossVectors(sun.up,direction).normalize()
 const up=new T.Vector3().crossVectors(direction,right)
 return (camera,p,time)=>{
  sky.position.copy(camera.position)
  sky.material.uniforms.t.value=time
  sun.shadow.mapSize.setScalar(scene.userData.graphics.shadowSize)
  const size=2*extent/sun.shadow.mapSize.x
  sun.shadow.normalBias=.51*size
  sun.shadow.bias=-.31*size/sun.shadow.camera.far
  sun.shadow.radius=.96+.023/size
  sun.target.position.copy(p)
  for(const axis of [right,up]){
   const d=p.dot(axis)
   sun.target.position.addScaledVector(axis,Math.round(d/size)*size-d)
  }
  sun.position.copy(sun.target.position).addScaledVector(direction,104)
 }
}
