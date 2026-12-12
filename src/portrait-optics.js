// Use the lens' 35 mm equivalent, with a small in-focus region covering the
// subject. On a close framing both eyes should stay sharp as the head turns.
// The last term bounds the cost and radius on very narrow fields of view.
export function focusSettings(camera,frame,vehicle){
 const f=camera.getFocalLength()*.001
 const distance=Math.max(.16,frame.focus??(frame.distance-(vehicle ? .6 : .08)))
 const aperture=vehicle?1.55:2.35
 const radius=.5*f*f/(aperture*.035*Math.max(distance-f,.05))
 return [distance,frame.sharp??(vehicle?1.76:.13),Math.min(radius,.011)]
}

export const focusShader=`
 #ifdef PORTRAIT
  uniform vec3 optics;
  float lensRadius(float d){
   float defocus=max(0.,abs(d-optics.x)-optics.y)/max(d,.06);
   return min(1.,defocus)*size.x*optics.z;
  }
  // Gather on a disk with a golden-angle spiral. Exclude foreground samples
  // that could not reach this pixel, especially around hair and chrome.
  vec3 defocus(vec2 uv,vec3 original,float d){
   float radius=lensRadius(d);
   if(radius<.72)return original;
   float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
   float theta=seed*6.283185;
   vec2 unit=vec2(cos(theta),sin(theta));
   vec3 sum=original;
   float weight=1.;

   for(int i=0;i<64;i++){
    float r=sqrt((float(i)+.5)/64.)*radius;
    vec2 p=uv+r*unit/size;
    float source=distanceAt(p);
    float spread=lensRadius(source);
    // Two equally defocused surfaces blend fully, including silhouettes
    // against the sky. Keep edges near the focal plane opaque.
    float cover=smoothstep(r-1.,r+.32,spread);
    float nearer=smoothstep(1.,radius*.74+1.01,radius-spread)*step(source,d);
    vec3 light=texture2D(color,p).rgb;
    float highlight=smoothstep(.56,2.1,dot(light,vec3(.25,.65,.1)));
    float w=mix(1.,cover,nearer)*(1.+highlight*1.18);
    sum+=light*w;
    weight+=w;
    unit=mat2(-.737369,.67549,-.67549,-.737369)*unit;
   }
   return mix(original,sum/weight,smoothstep(.72,1.6,radius));
  }
 #endif
`
