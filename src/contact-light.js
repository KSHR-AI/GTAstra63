// Reconstruct view space from the actual lens for a perspective depth texture.
// An axial step towards a foreground object can be metres, even when its
// screen projection is one pixel. Pick tangents on the receiver's side.
export const contactLight=`
  uniform vec4 frustum;
  float distanceAt(vec2 uv){
    return frustum.z/(frustum.w-texture2D(depth,uv).x);
  }
  vec3 sampleOffset(vec2 uv,vec3 ray,float d,vec2 delta){
    float hit=distanceAt(uv+delta);
    return ray*(hit-d)+vec3(delta*frustum.xy*hit,0.);
  }
  vec3 tangentAt(vec2 uv,vec3 ray,float d,vec2 delta){
    vec3 a=sampleOffset(uv,ray,d,delta);
    vec3 b=-sampleOffset(uv,ray,d,-delta);
    return abs(a.z)<abs(b.z)?a:b;
  }
  float blocked(vec2 uv,vec3 ray,float d,vec3 n,vec2 offset){
    vec3 diff=sampleOffset(uv,ray,d,offset);
    float lengthSq=dot(diff,diff);
    // Ignore near-coplanar surfaces, and reject samples beyond the
    // reach of a nearby object. This keeps silhouettes free of a halo.
    float cone=max(0.,dot(n,diff)*inversesqrt(lengthSq+.000034)-.088);
    return cone*(1.-smoothstep(.025,.46,lengthSq));
  }
  float contact(vec2 uv,float d){
    if(d>=65.)return 0.;
    vec2 pixel=1./size;
    vec3 ray=vec3((uv-.5)*frustum.xy,-1.);
    vec3 dx=tangentAt(uv,ray,d,vec2(pixel.x,0.));
    vec3 dy=tangentAt(uv,ray,d,vec2(0.,pixel.y));
    vec3 axis=cross(dx,dy);
    vec3 n=axis*inversesqrt(max(1.e-24,dot(axis,axis)));
    // Use opposed samples and a fixed spiral with a short inner radius.
    // Snap to texel centres to avoid false ridges on steep, smooth grades.
    float reach=clamp(.46*size.y/(d*frustum.y),3.,36.);
    vec2 v=vec2(.803,.596);
    float sum=0.;
    for(int i=0;i<6;i++){
      float t=(float(i)+.5)/6.;
      vec2 offset=floor(.5+v*(1.6+reach*t*t))*pixel;
      sum+=blocked(uv,ray,d,n,offset)+blocked(uv,ray,d,n,-offset);
      v=mat2(.36236,.93204,-.93204,.36236)*v;
    }
    return min(.47,sum*.118)*(1.-smoothstep(25.,65.,d));
  }
`

// For an OpenGL perspective projection, window depth is a+b/z. Obtain
// both coefficients and the angular span without a per-pixel matrix inverse.
export function screenProjection(out, camera){
  const e=camera.projectionMatrix.elements
  return out.set(2/e[0],2/e[5],-e[14]*.5,(1-e[10])*.5)
}
