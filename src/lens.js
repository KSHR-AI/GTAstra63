import * as T from 'three'
import {focusShader} from './portrait-optics.js'
import {night} from './daylight.js'
import {halation} from './halation.js'
import {contactLight,screenProjection} from './contact-light.js'

// Both display paths share the same exposure and highlight shoulder.
// Separate warm sunlit surfaces from cool shaded ones without tinting
// the blacks. Ease saturation as the emulsion approaches white.
const response=`
vec3 filmResponse(vec3 c){
 float y=dot(c,vec3(.2126,.7152,.0722));
 float middle=smoothstep(.012,.36,y);
 vec3 balance=mix(vec3(.963,.988,1.034),vec3(1.035,1.006,.978),middle);
 c*=balance*(.99+.17*middle);
 float white=smoothstep(.41,1.6,y);
 c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),.055+.12*white);
 vec3 bright=max(c-.58,0.);
 return min(c,vec3(.58))+bright/(1.+bright*2.38);
}
`

// Three's custom tone mapper is a shader hook for direct screen draws.
// Offscreen passes (including mirrors and the HDR photo buffer) stay
// linear. The Max fullscreen shader already applies the same response.
const standard=T.ShaderChunk.tonemapping_pars_fragment
const airProgram=standard.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',response+`
vec3 CustomToneMapping(vec3 color){
 return filmResponse(color*toneMappingExposure)+vec3(.0018,.0026,.0034);
}`)

export function presentAir(renderer,scene,camera){
 const chunks=T.ShaderChunk
 const previous=chunks.tonemapping_pars_fragment,mode=renderer.toneMapping
 try{
  chunks.tonemapping_pars_fragment=airProgram
  renderer.toneMapping=T.CustomToneMapping
  renderer.render(scene,camera)
 }finally{
  renderer.toneMapping=mode
  chunks.tonemapping_pars_fragment=previous
 }
}

// Max and tour post processing. Reconstruct world positions from the actual depth
// buffer for contact shading and shutter blur during the downhill tracking shot.
export function lens(renderer){
 const size=renderer.getDrawingBufferSize(new T.Vector2())
 const target=new T.WebGLRenderTarget(size.x,size.y,{
  type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
  samples:2,depthTexture:new T.DepthTexture(size.x,size.y,T.UnsignedIntType)
 })
 const pass=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const glow=halation(target,ortho)
 const uniforms={
  frustum:{value:new T.Vector4()},night,optics:{value:new T.Vector3()},bloom:{value:glow.texture},overcast:{value:0},
  color:{value:target.texture},depth:{value:target.depthTexture},
  size:{value:size},shutter:{value:0},history:{value:new T.Matrix4()}
 }
 const previous=new T.Matrix4()
 const mat=new T.ShaderMaterial({
  uniforms,toneMapped:false,
  vertexShader:`varying vec2 coord;
   void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
  varying vec2 coord;
  uniform sampler2D color,depth,bloom;
  uniform vec2 size;
  uniform mat4 history;
  uniform float shutter,overcast,night;
  ${response}
  ${contactLight}
  ${focusShader}
  // Reconstruct thin edges from the resolved HDR image. Filter along
  // the edge, keeping the grain in low-contrast pavement and clothing.
  vec3 resolveEdge(vec2 uv,vec3 rgb){
   vec2 px=.5/size;
   vec3 luma=vec3(.25,.65,.1);
   vec4 y=vec4(dot(texture2D(color,uv-px).rgb,luma),
     dot(texture2D(color,uv+vec2(px.x,-px.y)).rgb,luma),
     dot(texture2D(color,uv+vec2(-px.x,px.y)).rgb,luma),
     dot(texture2D(color,uv+px).rgb,luma));
   float m=dot(rgb,luma);
   float hi=max(m,max(max(y.x,y.y),max(y.z,y.w)));
   float lo=min(m,min(min(y.x,y.y),min(y.z,y.w)));
   float edge=smoothstep(.08,.28,(hi-lo)/(hi+.13));
   if(edge<.01)return rgb;
   vec2 tangent=vec2(y.x+y.y-y.z-y.w,y.y+y.w-y.x-y.z);
   vec2 d=tangent/(length(tangent)+.04)*px*1.36;
   vec3 line=(texture2D(color,uv-d).rgb+texture2D(color,uv+d).rgb)*.5;
   return mix(rgb,line,.59*edge);
  }
  void main(){
   vec2 uv=coord;
   float d=distanceAt(uv);
   float occ=contact(uv,d);
   vec3 c=texture2D(color,uv).rgb;
   if(shutter>0.){
    vec4 old=history*vec4(uv*2.-1.,texture2D(depth,uv).x*2.-1.,1.);
    vec2 motion=clamp((old.xy/old.w*.5+.5-uv)*shutter,vec2(-.04),vec2(.04));
    for(int i=1;i<=6;i++) c+=texture2D(color,uv+motion*(float(i)/6.-.5)).rgb;
    c/=7.;
   }else c=resolveEdge(uv,c);
   #ifdef PORTRAIT
    c=defocus(uv,c,d);
    occ*=1.-smoothstep(1.,6.,lensRadius(d));
   #endif
   // Preserve self-lit details and sunlight reflected in glass.
   float indirect=1.-smoothstep(.12,.72,dot(c,vec3(.2126,.7152,.0722)));
   c*=1.-occ*mix(.27,1.,indirect)*mix(.91,1.,overcast);
   c+=texture2D(bloom,uv).rgb*mix(.133,.206,night);
   c=filmResponse(c);
   // Warm highlights, cooler shadows, and a restrained lens falloff.
   c=mix(c,vec3(.88,.68,.52),.072*(1.-night)*(1.-overcast)*smoothstep(65.,520.,d)*(1.-step(1500.,d)));
   c=pow(max(c,vec3(.0001)),mix(vec3(.985,1.,1.008),vec3(1.022,1.007,.997),overcast));
   c=c*1.04+mix(vec3(.002,.003,.004),vec3(.0006,.001,.0016),night);
   vec2 off=uv-.5;
   c*=1.-.46*dot(off,off);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`
 })
 const screen=new T.Mesh(new T.PlaneGeometry(2,2),mat)
 pass.add(screen)
 let portrait
 function finish(scene,camera,shutter,focus){
  if(focus){
   // Only compile the wide-aperture variant for a still photograph.
   portrait??=new T.ShaderMaterial({uniforms,toneMapped:false,defines:{PORTRAIT:1},
    vertexShader:mat.vertexShader,fragmentShader:mat.fragmentShader})
   uniforms.optics.value.fromArray(focus)
  }
  screen.material=focus?portrait:mat
  renderer.getDrawingBufferSize(size)
  if(target.width!==size.x||target.height!==size.y)target.setSize(size.x,size.y)
  renderer.setRenderTarget(target)
  renderer.render(scene,camera)
  uniforms.overcast.value=scene.userData.weather?.cloud.value??0
  glow.draw(renderer,camera,scene.userData.sunDirection,uniforms.overcast.value)
  renderer.setRenderTarget(null)
  screenProjection(uniforms.frustum.value,camera)
  uniforms.shutter.value=shutter
  uniforms.history.value.copy(previous).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
  previous.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  renderer.render(pass,ortho)
 }
 finish.release=()=>{
  glow.dispose()
  target.dispose()
  portrait?.dispose()
  mat.dispose()
  pass.children[0].geometry.dispose()
 }
 return finish
}
