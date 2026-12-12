import * as T from 'three'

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

// The sun, the moving shadows and ocean highlights share one azimuth.
const sunVector=new T.Vector3(-.65,.48,-.65).normalize()
export function atmosphere(scene){
 scene.fog=new T.Fog(0xf9dfcb,48,1160)
 scene.add(new T.HemisphereLight(0xbddcff,0xeac7b8,1.84))
 const sun=new T.DirectionalLight(0xffd39b,2.87)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-55,right:55,top:55,bottom:-55,near:1,far:240})
 sun.shadow.normalBias=.035;sun.shadow.bias=-.00012
 scene.add(sun,sun.target)
 const sky=new T.Mesh(new T.SphereGeometry(1500,32,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  uniforms:{sun:{value:sunVector},t:{value:0},field:{value:cloudField()}},
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 v;
  uniform vec3 sun;
  uniform float t;
  uniform sampler2D field;
  void main(){
   vec3 d=normalize(v);
   float y=max(0.,d.y);
   float angle=max(0.,1.-dot(d,sun));
   float glow=1./(1.+angle*6.);
   vec3 haze=mix(vec3(.85,.85,.88),vec3(1.,.81,.61),glow);
   vec3 blue=mix(vec3(.35,.66,.84),vec3(.072,.32,.58),smoothstep(.17,.96,y));
   vec3 c=mix(haze,blue,1.-exp(-5.3*y));
   c=mix(c,vec3(1.,.78,.5),glow*glow*.73);

   // A streaky high veil and a lower bank. Sample toward the sun to
   // distinguish illuminated rims from the cooler, denser cloud cores.
   vec2 p=d.xz/(y+.085);
   vec2 uv=p*vec2(.13,.19)+vec2(.5+t*.00072,.34);
   float warp=texture2D(field,uv*2.3).r-.5;
   uv+=vec2(.036,.063)*warp;
   float n=texture2D(field,uv).r;
   float lit=texture2D(field,uv+sun.xz*vec2(.012,.018)).r;
   float wisp=texture2D(field,p*vec2(.14,.62)+vec2(.21+t*.001,warp*.14)).r;
   float bank=smoothstep(.49,.69,n+.23*(wisp-.5));
   float veil=smoothstep(.51,.78,wisp);
   float shade=clamp(1.55*(lit-n)+smoothstep(.55,.81,n),0.,1.);
   vec3 rim=mix(vec3(.99,.94,.89),vec3(1.,.85,.64),glow);
   vec3 cloud=mix(rim,vec3(.58,.65,.76),shade*.82);
   c=mix(c,rim,.37*veil*smoothstep(.06,.34,y));
   c=mix(c,cloud,.91*bank*smoothstep(.018,.18,y));

   // Forward scattering, a soft inner halo and a distinct solar disc.
   float halo=.42/(1.+angle*58.)+.43/(1.+angle*1400.);
   c=mix(c,vec3(1.,.961,.81),halo*(1.-bank*.5));
   c+=vec3(.16,.082,.025)*glow*glow;
   c=mix(c,vec3(1.,1.,.97),1.-smoothstep(.000042,.00008,angle));
   gl_FragColor=vec4(sRGBTransferEOTF(vec4(c,1.)).rgb,1.);
   #include <colorspace_fragment>
  }`
 }))
 sky.renderOrder=1000
 scene.add(sky)
 // Quantize the light in shadow-map pixels to prevent crawling during movement.
 const right=new T.Vector3().crossVectors(sun.up,sunVector).normalize()
 const up=new T.Vector3().crossVectors(sunVector,right)
 return (camera,p,time)=>{
  sky.position.copy(camera.position)
  sky.material.uniforms.t.value=time
  sun.shadow.mapSize.setScalar(scene.userData.graphics.shadowSize)
  const size=110/sun.shadow.mapSize.x
  sun.target.position.copy(p)
  for(const axis of [right,up]){
   const d=p.dot(axis)
   sun.target.position.addScaledVector(axis,Math.round(d/size)*size-d)
  }
  sun.position.copy(sun.target.position).addScaledVector(sunVector,118)
 }
}
