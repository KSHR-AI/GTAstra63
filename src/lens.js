import * as T from 'three'

// Tour-only post processing. Reconstruct world positions from the actual depth
// buffer for contact shading and shutter blur during the downhill tracking shot.
export function lens(renderer){
 const size=renderer.getDrawingBufferSize(new T.Vector2())
 const target=new T.WebGLRenderTarget(size.x,size.y,{
  samples:2,depthTexture:new T.DepthTexture(size.x,size.y,T.UnsignedIntType)
 })
 const pass=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const uniforms={
  color:{value:target.texture},depth:{value:target.depthTexture},
  size:{value:size},shutter:{value:0},history:{value:new T.Matrix4()}
 }
 const previous=new T.Matrix4()
 const mat=new T.ShaderMaterial({
  uniforms,
  vertexShader:`varying vec2 coord;
   void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
  varying vec2 coord;
  uniform sampler2D color,depth;
  uniform vec2 size;
  uniform mat4 history;
  uniform float shutter;
  float distanceAt(vec2 uv){
   return .06 / (1. - texture2D(depth,uv).x*.99997);
  }
  void main(){
   vec2 uv=coord;
   float d=distanceAt(uv);
   float occ=0.;
   vec2 v=vec2(.92,.38);
   for(int i=0;i<6;i++){
    vec2 dir=v*min(24.,size.y*.31/max(d,1.))*(.21+.15*float(i))/size;
    float a=distanceAt(uv+dir),b=distanceAt(uv-dir);
    float gap=min(d-a,d-b);
    float delta=2.*d-a-b;
    occ+=smoothstep(.012,.24,delta)*smoothstep(-.24,0.,gap)*(1.-smoothstep(.4,1.8,delta));
    v=mat2(.36,.933,-.933,.36)*v;
   }
   vec3 c=texture2D(color,uv).rgb;
   if(shutter>0.){
    vec4 old=history*vec4(uv*2.-1.,texture2D(depth,uv).x*2.-1.,1.);
    vec2 motion=clamp((old.xy/old.w*.5+.5-uv)*shutter,vec2(-.04),vec2(.04));
    for(int i=1;i<=6;i++) c+=texture2D(color,uv+motion*(float(i)/6.-.5)).rgb;
    c/=7.;
   }
   c*=1.-occ*.088;
   // Warm highlights, cooler shadows, and a restrained lens falloff.
   c=mix(c,vec3(.88,.68,.52),.12*smoothstep(65.,520.,d)*(1.-step(1500.,d)));
   c=pow(max(c,vec3(.0001)),vec3(.96,1.,1.06));
   c=c*1.05+vec3(.002,.006,.012);
   vec2 off=uv-.5;
   c*=1.-.61*dot(off,off);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`
 })
 pass.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
 return (scene,camera,shutter)=>{
  renderer.getDrawingBufferSize(size)
  if(target.width!==size.x||target.height!==size.y)target.setSize(size.x,size.y)
  renderer.setRenderTarget(target)
  renderer.render(scene,camera)
  renderer.setRenderTarget(null)
  uniforms.shutter.value=shutter
  uniforms.history.value.copy(previous).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
  previous.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  renderer.render(pass,ortho)
 }
}
