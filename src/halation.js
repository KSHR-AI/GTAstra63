import {night} from './daylight.js'
import * as T from 'three'

// Two short filters at quarter resolution spread bright sky and glints into
// the surrounding image. The radial component samples only open sky in the
// actual depth buffer, so roofs and tree crowns break up the afternoon light.
const vs = `varying vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`
const extract = `
uniform sampler2D image,depth;
uniform vec2 pixel;
uniform vec3 sun;
uniform float night;
varying vec2 coord;

vec3 highlights(vec2 uv){
 vec3 c=texture2D(image,uv).rgb;
 float y=dot(c,vec3(.25,.65,.10));
 return min(c,vec3(4.))*smoothstep(.6,1.35,y*(1.+1.92*night));
}

void main(){
 vec2 offset=pixel*.25;
 vec3 sum=highlights(coord+offset)+highlights(coord-offset);
 offset.x=-offset.x;
 sum+=highlights(coord+offset)+highlights(coord-offset);
 vec2 delta=sun.xy-coord;
 float aspect=pixel.y/pixel.x;
 float r=length(delta*vec2(aspect,1.));
 vec3 scatter=vec3(0.);
 if(sun.z>0. && r<.74){
   // Integrate towards the light source. Stop at the viewport border and
   // taper the scatter before the sun leaves the frame.
   float sky=0.;
   // The sun can be just above the top of the frame. Integrate to
   // the last visible sky texel instead of stretching the edge sample.
   vec2 edge=(mix(vec2(.003),vec2(.997),step(0.,delta))-coord) /
     (delta+mix(vec2(-.00001),vec2(.00001),step(0.,delta)));
   float reach=clamp(min(edge.x,edge.y),0.,1.);
   vec2 uv=coord;
   for(int i=0;i<12;i++){
     uv+=delta*(.076*reach);
     sky+=smoothstep(.99987,.99997,texture2D(depth,uv).x);
   }
   float veil=sky/12.*sun.z*(1.-smoothstep(.065,.7,r))/(1.+30.*r*r);
   scatter=vec3(1.,.654,.331)*veil;
 }
 gl_FragColor=vec4(sum*.25+scatter*1.25,1.);
}`
const blur = `
uniform sampler2D image;
uniform vec2 stepUV;
varying vec2 coord;
void main(){
 vec3 c=texture2D(image,coord).rgb*.215;
 for(int i=1;i<=4;i++){
   vec2 d=stepUV*(2.*float(i)-.5);
   float w=i==1?.18:i==2?.119:i==3?.066:.0275;
   c+=(texture2D(image,coord+d).rgb+texture2D(image,coord-d).rgb)*w;
 }
 gl_FragColor=vec4(c,1.);
}`

export function halation(target,ortho) {
 const buffers=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{type:target.texture.type,depthBuffer:false}))
 const pass=new T.Scene()
 const sun=new T.Vector3(), pixel=new T.Vector2(), stepUV=new T.Vector2()
 const input=new T.Uniform(null)
 const threshold=new T.ShaderMaterial({vertexShader:vs,fragmentShader:extract,uniforms:{
   night,image:{value:target.texture},depth:{value:target.depthTexture},sun:{value:sun},pixel:{value:pixel}
 }})
 const filter=new T.ShaderMaterial({vertexShader:vs,fragmentShader:blur,uniforms:{
   image:input,stepUV:{value:stepUV}
 }})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),threshold)
 pass.add(quad)
 function draw(renderer,camera,direction,cloud=0){
   const w=Math.ceil(target.width/4),h=Math.ceil(target.height/4)
   for(const b of buffers)b.setSize(w,h)
   pixel.set(1/w,1/h)
   sun.copy(direction).transformDirection(camera.matrixWorldInverse)
   if(sun.z<-.01){
     sun.applyMatrix4(camera.projectionMatrix).multiplyScalar(.5).addScalar(.5)
     const border=Math.max(Math.abs(sun.x-.5)*w/h-w/h*.5,Math.abs(sun.y-.5)-.5)
     sun.z=(1-night.value)*(1-cloud)*(1-T.MathUtils.smoothstep(border,.03,.29))
   }else sun.z=0
   quad.material=threshold
   renderer.setRenderTarget(buffers[0])
   renderer.render(pass,ortho)
   quad.material=filter
   for(let i=0;i<2;i++){
     input.value=buffers[i].texture
     stepUV.set(i?0:1.04/w,i?1.04/h:0)
     renderer.setRenderTarget(buffers[1-i])
     renderer.render(pass,ortho)
   }
 }
 function dispose(){
   for(const b of buffers)b.dispose()
   threshold.dispose()
   filter.dispose()
   quad.geometry.dispose()
 }
 return {draw,dispose,texture:buffers[0].texture}
}
