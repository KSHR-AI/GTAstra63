import * as T from 'three'

// The sun, the moving shadows and ocean highlights share one azimuth.
const sunVector=new T.Vector3(-.65,.48,-.65).normalize()
export function atmosphere(scene){
 scene.fog=new T.Fog(0xffe9d3,80,1280)
 scene.add(new T.HemisphereLight(0xc5e0ff,0xe6c2b2,1.77))
 const sun=new T.DirectionalLight(0xffddb1,2.52)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-55,right:55,top:55,bottom:-55,near:1,far:240})
 sun.shadow.mapSize.set(2048,2048)
 sun.shadow.normalBias=.035;sun.shadow.bias=-.00012
 scene.add(sun,sun.target)
 const sky=new T.Mesh(new T.SphereGeometry(1500,32,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  uniforms:{sun:{value:sunVector},t:{value:0}},
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 v;
  uniform vec3 sun;
  uniform float t;
  float hash(vec2 p){
   vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
   q+=dot(q,q.yzx+33.33);
   return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p){
   vec2 i=floor(p),f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
    mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
  }
  float clouds(vec2 p){
   float s=0.,w=.53;
   for(int i=0;i<5;i++){
    s+=w*noise(p);
    p=mat2(1.62,1.22,-1.22,1.62)*p;
    w*=.49;
   }
   return s;
  }
  void main(){
   vec3 d=normalize(v);
   float y=max(0.,d.y);
   float l=max(0.,dot(d,sun));
   vec3 c=mix(vec3(1.,.89,.76),vec3(.29,.66,.89),smoothstep(-.1,.36,y));
   c=mix(c,vec3(.055,.28,.6),smoothstep(.22,1.,y));
   vec2 uv=d.xz/(y+.075)*vec2(1.22,2.05)+vec2(4.+t*.008,12.);
   float n=clouds(uv);
   float cloud=smoothstep(.49,.69,n)*smoothstep(.015,.21,y);
   c=mix(c,mix(vec3(1.,.96,.89),vec3(.73,.79,.86),smoothstep(.58,.82,n)),cloud*.85);
   c+=vec3(1.,.59,.25)*(.26*pow(l,7.)+.42*pow(l,80.)+1.9*pow(l,1700.));
   gl_FragColor=vec4(c,1.);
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
  const size=110/sun.shadow.mapSize.x
  sun.target.position.copy(p)
  for(const axis of [right,up]){
   const d=p.dot(axis)
   sun.target.position.addScaledVector(axis,Math.round(d/size)*size-d)
  }
  sun.position.copy(sun.target.position).addScaledVector(sunVector,118)
 }
}
