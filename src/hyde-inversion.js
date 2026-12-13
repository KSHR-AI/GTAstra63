import {MathUtils,Vector3} from 'three'

// Only the first bank in Coast. Keep its phase on the forecast clock so
// Hold, seeking, replay and old sky saves need no extra time or seed.
export function hydeFront(seconds,out=new Vector3()){
  const ease=MathUtils.smoothstep
  const strength=ease(seconds,8,28)*(1-ease(seconds,87,121))
  const inland=ease(seconds,8,73)*(1-ease(seconds,81,120))
  return out.set(strength,-755+789*inland,seconds)
}

// Optional local UI query in world metres (Y up). This is the smooth
// envelope, without the GPU-only turbulence. No readback or saved state.
// Example: marineLayerAt(weather, player.position, reusableResult).
export function marineLayerAt(weather,{x,y,z},out={}){
  const {x:strength,y:edge,z:seconds}=weather.bank.value
  const ease=MathUtils.smoothstep
  out.strength=strength
  out.frontZ=edge-.13*x
  out.ceilingY=24+ease(-z,280,640)*(16+29*ease(seconds,25,62))
  out.intensity=strength*ease(out.frontZ-z,-38,54)*ease(out.ceilingY-y,-11,14)
  return out
}

// One volume for streets, the span, the water and the sky. Distances are
// metres from the actual camera (including mirrors). Quadratically spaced
// intervals resolve the first block; only distant rays pay for the rest.
// Sample the same intervals on either side of a silhouette. Clip the last
// one at the surface so an object cannot receive fog from behind it.
export const inversionShader=field=>`
uniform vec3 hydeBank,hydeSun,hydeLight;
vec3 throughHyde(vec3 color,vec3 delta){
  if(hydeBank.x<=0.)return color;
  float range=length(delta);
  if(range<=9.)return color;
  vec3 ray=delta/range;
  float clock=hydeBank.z;
  float nearEdge=9.;
  float transmission=1.,lit=0.;
  float stride=hydeLight.z;
  for(int i=1;i<=10;i++){
    float stepIndex=float(i)*stride;
    float end=min(range,9.+stepIndex*(12.+10.*stepIndex));
    float mid=.5*(nearEdge+end);
    vec3 p=cameraPosition+ray*mid;
    float sea=smoothstep(280.,640.,-p.z);
    float roof=24.+sea*(16.+29.*smoothstep(25.,62.,clock));
    float inland=hydeBank.y-p.z-.13*p.x;
    if(inland> -100. && p.y<roof+29.){
      vec2 uv=(p.xz+vec2(.43,1.5)*p.y-vec2(1.8,3.7)*clock)*vec2(.0019,.0026);
      float roll=textureLod(${field},uv,.001*mid).r-.48;
      float curl=textureLod(${field},uv*2.83+vec2(.19-.009*p.y,clock*.003),.002*mid).r-.48;
      float billow=roll+.44*curl;
      float top=roof+34.*billow-p.y;
      float front=inland+121.*billow;
      float mass=smoothstep(-38.,54.,front)*smoothstep(-11.,14.,top);
      float column=mass*(end-nearEdge)*clamp(.94+1.68*billow,.38,1.38);
      float rim=1.-smoothstep(-5.,23.,min(top,.29*front));
      float absorbed=transmission*(1.-exp(-.021*column));
      lit+=absorbed*clamp(.16+.56*rim+.65*curl+.12*sea,0.,1.);
      transmission-=absorbed;
    }
    if(end>=range || end>=1128. || transmission<.004)break;
    nearEdge=end;
  }
  if(transmission>=1.)return color;
  float light=lit/(1.-transmission);
  float forward=1./(1.+12.*max(0.,1.-dot(ray,hydeSun)));
  float dusk=hydeLight.y;
  vec3 shadow=mix(vec3(.294,.378,.478),vec3(.256,.192,.258),dusk);
  vec3 pearl=mix(vec3(.798,.856,.934),vec3(1.,.558,.299),dusk);
  vec3 mist=mix(shadow,pearl,light)+forward*(.056+.22*light)*vec3(1.,.797,.544);
  mist=mix(mist,mix(vec3(.033,.052,.091),vec3(.098,.121,.173),light),hydeLight.x);
  // Keep the first car lengths legible, including lit signs at night.
  float opacity=(1.-transmission)*smoothstep(0.,38.,range-9.);
  return mix(color,linearToOutputTexel(vec4(mist,1.)).rgb,hydeBank.x*opacity);
}
`

// Run after the individual material hooks. Reuse the district / bay cloud
// sampler when present, particularly on the two-probe car paint shader.
export function installInversion(scene,root=scene){
  const {inversion,cloudField}=scene.userData
  if(!inversion)return
  const materials=new Set()
  root.traverse(object=>{
    if(!object.material)return
    for(const m of [object.material].flat()){
      if(m.fog&&!m.isShaderMaterial)materials.add(m)
    }
  })
  for(const m of materials){
    const compile=m.onBeforeCompile,key=m.customProgramCacheKey()
    // A late passenger shares clothing with the existing street crowd.
    if(key.split(':').includes('hyde'))continue
    m.customProgramCacheKey=()=>key+':hyde'
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer)
      Object.assign(shader.uniforms,inversion)
      const shared=shader.uniforms.marineField
      if(!shared)shader.uniforms.hydeField={value:cloudField}
      const field=shared?'marineField':'hydeField'
      shader.vertexShader='varying vec3 hydeRay;\n'+shader.vertexShader.replace('#include <fog_vertex>',`
        #include <fog_vertex>
        hydeRay=mvPosition.xyz*mat3(viewMatrix);
      `)
      shader.fragmentShader='varying vec3 hydeRay;\n'+(shared?'':'uniform sampler2D hydeField;\n')+
        shader.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n'+inversionShader(field))
        .replace('#include <lights_fragment_end>',`
          #include <lights_fragment_end>
          // The bank screens direct sun below the inversion. Keep ambient
          // bounce, lamps and emissive windows independent of the shadow.
          if(hydeBank.x>0.){
            vec3 site=cameraPosition+hydeRay;
            float shade=hydeBank.x*(1.-hydeLight.x)*smoothstep(-40.,60.,hydeBank.y-site.z-.13*site.x)
              *(1.-smoothstep(6.,37.,site.y));
            reflectedLight.directDiffuse*=1.-.91*shade;
            reflectedLight.directSpecular*=1.-.96*shade;
            reflectedLight.indirectDiffuse+=shade*diffuseColor.rgb*vec3(.092,.134,.18);
          }
        `)
        .replace('#include <premultiplied_alpha_fragment>',`
          gl_FragColor.rgb=throughHyde(gl_FragColor.rgb,hydeRay);
          #include <premultiplied_alpha_fragment>
        `)
    }
  }
}
