// One corner shop per 60 m block. Pack its two outward planes followed by
// the three clear openings on each face. The Waterworks slot stays zero.
const blocks=4*3, stride=7

export function displayLighting(sidewalk){
  if(!sidewalk)return
  const panes=new Float32Array(blocks*stride*4)
  const original=sidewalk.onBeforeCompile,key=sidewalk.customProgramCacheKey()
  sidewalk.customProgramCacheKey=()=>key+':displays'
  sidewalk.onBeforeCompile=(shader,renderer)=>{
    original.call(sidewalk,shader,renderer)
    shader.uniforms.displays={value:panes}
    shader.fragmentShader=aperture+shader.fragmentShader.replace('#include <opaque_fragment>',spill)
  }
  return (face,i,[a,b,c])=>{
    const block=Math.floor(a[0]/60)+2+4*(Math.floor(a[2]/60)-5)
    const k=4*stride*block
    // The front runs along X and the return along Z. Winding gives
    // the exterior half-space, including on the mirrored corner lots.
    const axis=face*2
    if(face===0){
      panes[k+1]=a[2]
      panes[k+3]=Math.sign(b[0]-a[0])
    }else{
      panes[k]=a[0]
      panes[k+2]=Math.sign(a[2]-b[2])
    }
    panes.set([Math.min(a[axis],b[axis]),Math.max(a[axis],b[axis]),a[1],c[1]],
      k+4*(1+face*3+i))
  }
}

// Approximate irradiance from vertical rectangles. Integrate the cosine
// falloff from sill to head, then limit it by the apparent span of the
// opening. The jambs leave a narrower penumbra near the foot of the wall.
const aperture=`
uniform vec4 displays[${blocks*stride}];
float displayFace(int start,float d,float along,float y){
  if(d<=0. || d>=5.8)return 0.;
  float sum=0.;
  for(int i=0;i<3;i++){
    vec4 pane=displays[start+i];
    vec2 rise=max(pane.zw-y,vec2(.16));
    vec2 inv=inversesqrt(rise*rise+d*d);
    vec2 edge=pane.xy-along;
    vec2 span=edge*inversesqrt(edge*edge+.09+.49*d*d);
    float beyond=max(edge.x,-edge.y);
    float visible=1.-smoothstep(.45+.35*d,1.35+.72*d,beyond);
    sum+=visible*(span.y-span.x)*d*(inv.x-inv.y);
  }
  return sum*(1.-smoothstep(3.6,5.8,d));
}
`

// Use the district's world position and window fade on the existing
// concrete. Wet paving has already darkened the diffuse reflectance.
// Leave specular highlights and the reflection buffer to the rain pass.
const spill=`
  if(afterDark>.001 && districtPoint.z>300. && districtPoint.z<480. && abs(districtPoint.x)<120.){
    vec2 cell=floor(districtPoint.xz/60.)+vec2(2.,-5.);
    int k=${stride}*int(cell.x+4.*cell.y);
    vec4 wall=displays[k];
    vec2 d=(districtPoint.xz-wall.xy)*wall.zw;
    float light=displayFace(k+1,d.y,districtPoint.x,districtPoint.y)
               +displayFace(k+4,d.x,districtPoint.z,districtPoint.y);
    outgoingLight+=afterDark*light*diffuseColor.rgb*vec3(.45,.24,.096);
  }
  #include <opaque_fragment>
`
