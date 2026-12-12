import * as T from 'three'
import {weathering} from './street-grit.js'
import {night} from './daylight.js'

// Two scales of surface hollows. The smaller channel also breaks up
// reflections in the thin film between puddles. Shared by every finish.
export function drainageMap(){
  let seed=37421
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const size=512
  const basin=weathering(size,rand,[[64,68],[32,50],[16,35],[8,24],[4,18],[2,11]])
  const grain=weathering(size,rand,[[16,46],[8,37],[4,32],[2,26]])
  const data=new Uint8ClampedArray(size*size*2)
  for(let i=0;i<basin.length;i++){
    data[2*i]=128+basin[i]
    data[2*i+1]=128+grain[i]+(rand()-.5)*52
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),size,size,T.RGFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

const declarations=`
uniform float pavingWet, pavingRain, pavingTime, pavingNight, pavingAbsorption;
uniform sampler2D hollows, streetMirror;
uniform mat4 streetProjection;
uniform vec4 streetPlane;
uniform float mirrorStrength;

// An impact expands to two rings over a fraction of a second. Each drop
// gets a new location each cycle. Its envelope dies inside its own cell.
vec2 impact(vec2 position) {
  vec2 cell=floor(position);
  vec2 seed=fract(cell*vec2(.327,.719));
  float phase=pavingTime*1.71+fract((3.37+seed.x)*(1.91+seed.y));
  vec3 h=fract(vec3(cell,floor(phase))*vec3(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);
  vec2 drop=fract((h.xx+h.yz)*h.zy);
  vec2 delta=fract(position)-.5-(drop-.5)*.32;
  float age=fract(phase);
  float r=length(delta);
  float x=r-age*.267;
  float envelope=(1.-smoothstep(.007,.067,abs(x)))*(1.-age)*smoothstep(0.,.055,age);
  return delta/max(r,.012)*sin(106.*x)*envelope;
}
`

// Evaluated after the normal and bump maps, before lighting. Road paint,
// asphalt, trench edges and inset drainage channels all share world space.
const waterFilm=`
  float film=0., pool=0.;
  vec3 pavedPoint=vec3(0.);
  float pavedRange=0.;
  if(pavingWet>0.) {
    pavedPoint=cameraPosition-vViewPosition*mat3(viewMatrix);
    pavedRange=length(vViewPosition);
    vec2 groundXZ=pavedPoint.xz;
    vec2 wide=texture2D(hollows,mat2(.039,.022,-.022,.039)*groundXZ).rg;
    vec2 fine=texture2D(hollows,mat2(.083,-.059,.059,.083)*groundXZ).rg;
    float depth=.73*wide.r+.27*fine.r+.21*(fine.g-.5);
    float upness=abs(dot(nonPerturbedNormal,viewMatrix[1].xyz));
    float level=smoothstep(.959,.998,upness);
    float tracks=0.;
    #ifdef STREET_RUNOFF
      vec2 blockOffset=abs(mod(groundXZ+30.,60.)-30.);
      float across=min(blockOffset.x,blockOffset.y);
      float along=max(blockOffset.x,blockOffset.y);
      // The street falls towards both kerbs. Leave a local drawdown at
      // each grate, and favour the lower stretches beside the gutter.
      float bank=smoothstep(6.3,7.92,across)*smoothstep(7.9,9.7,along);
      float drain=1.-smoothstep(.18,1.15,abs(along-15.));
      depth+=bank*(.19+.55*(wide.g-.5)-.28*drain);
      float rut=min(abs(across-2.1),abs(across-3.75))+.07*(wide.g-.5);
      tracks=1.-smoothstep(.065,.205,rut);
      depth+=.07*(1.-smoothstep(.11,.46,rut))-.155*tracks;
    #else
      depth-=.042;
    #endif

    // Deep pooling recedes on the steep grades. Wetness persists after
    // rainfall stops, but the rings cease immediately.
    film=pavingWet*clamp(.91+.64*(depth-.5),.54,1.);
    pool=smoothstep(.786,.896,depth+.302*pavingWet)*pavingWet*(.26+.74*level);
    pool*=1.-.69*smoothstep(29.,98.,pavedRange);
    float saturation=max(pool,film);
    diffuseColor.rgb*=1.-saturation*pavingAbsorption-.087*pool;
    float glaze=clamp(.163+.34*roughnessFactor-.072*tracks,.2,.52);
    roughnessFactor=mix(mix(roughnessFactor,glaze,film),.095+.067*wide.g,pool);
    vec2 waves=(vec2(wide.g,fine.g)-.5)*(.044*film+.013*pool);
    if(pavingRain>0. && pool>.01 && pavedRange<17.) {
      mat2 rotation=mat2(.875,.484,-.484,.875);
      vec2 ripples=impact(rotation*groundXZ*2.86)*rotation;
      waves+=ripples*(.049*pavingRain*pool*(1.-smoothstep(5.,17.,pavedRange)));
    }
    vec3 wetSlope=mat3(viewMatrix)*vec3(waves.x,0.,waves.y);
    normal=normalize(mix(normal,nonPerturbedNormal,.27*film+pool*(.97-.27*film))+wetSlope);
  }
  #include <lights_physical_fragment>
  // The built-in filtered environment supplies the entire reflection on
  // Air. Keep its Fresnel response for distant and off-camera areas too.
  float sheenWater=max(.61*film,pool);
  material.specularF90=mix(material.specularF90,.97,sheenWater);
  material.specularColor=mix(material.specularColor,vec3(.023),sheenWater);
  material.specularColorBlended=mix(material.specularColorBlended,vec3(.023),sheenWater);
`

// Replace only the reflected environment. Direct highlights, shadows and
// the original aggregate colour continue through the physical lighting.
const reflection=`
  // Outside the mirror and on Air, the sky is a dimmed daylight probe.
  // Reduce its warm horizon in water while preserving direct lamp glints.
  reflectedLight.indirectSpecular*=mix(vec3(1.),vec3(.45,.58,.74),pavingNight*film);
  if(mirrorStrength>0. && film>0. && pavedRange<50.) {
    vec4 point=vec4(pavedPoint,1.);
    vec4 clip=streetProjection*point;
    vec2 screen=.5+.5*clip.xy/max(clip.w,.001);
    vec2 warp=(normal-nonPerturbedNormal).xy;
    screen+=clamp(warp*vec2(.089,.17),vec2(-.046),vec2(.046));
    vec2 margin=min(screen,1.-screen);
    float mask=smoothstep(.004,.095,min(margin.x,margin.y))*step(.001,clip.w);
    mask*=1.-smoothstep(.15,.85,abs(dot(point,streetPlane)));
    mask*=1.-smoothstep(25.,50.,pavedRange);
    if(mask>0.) {
      float lod=clamp(material.roughness*9.-.94,0.,4.3);
      vec3 localScene=textureLod(streetMirror,screen,lod).rgb;
      if(pavingNight>0. && pavingWet>.4){
        // Rough wet asphalt scatters small light sources into broken
        // streaks. Follow projected world-up even when the road banks.
        vec4 vertical=streetProjection[1];
        vec2 axis=vertical.xy-vertical.w*clip.xy/clip.w;
        axis/=max(.125,length(axis));
        vec2 spread=axis*mix(.012,.004,pool);
        float blur=max(lod,2.35);
        vec3 spill=.5*(textureLod(streetMirror,screen-spread,blur).rgb+
                       textureLod(streetMirror,screen+spread,blur).rgb);
        localScene+=max(spill-.063,vec3(0.))*(.59-.31*pool)*pavingNight;
      }
      float fresnel=.023+.85*pow(1.-saturate(dot(normal,normalize(vViewPosition))),5.);
      float weight=mirrorStrength*mask*mix(.61*film*film,1.,pool);
      reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,localScene*fresnel,weight);
    }
  }
  #include <aomap_fragment>
`

const trim=`
  diffuseColor.rgb*=1.-pavingWet*.28;
  roughnessFactor=mix(roughnessFactor,max(.14,roughnessFactor*.54),pavingWet);
  #include <lights_physical_fragment>
`

export function wetPaving(materials,weather){
  if(!weather?.wet)return materials
  const hollows={value:drainageMap()}
  weather.hollows=hollows
  const defaults={value:0}
  // Narrow raised trim sheds water. Keep it dark and glossy without
  // calculating the large-surface pooling and projected reflections.
  for(const [kind,material] of Object.entries(materials)){
    if(kind==='grass')continue
    const paving=['asphalt','white','yellow','patch','gutter','sidewalk','brick'].includes(kind)
    const previous=material.onBeforeCompile
    const key=material.customProgramCacheKey()
    if(paving && kind!=='sidewalk' && kind!=='brick')material.defines.STREET_RUNOFF=1
    // The pier's concrete clone copies this callback but Three resets its
    // custom defines. Keep the absorption value with the shader uniforms.
    const paint=kind==='white'||kind==='yellow'
    const absorption=paint ? .26 : kind==='sidewalk' ? .43 : .57
    material.customProgramCacheKey=()=>key+(paving?':pools':':wet-trim')
    material.onBeforeCompile=(shader,renderer)=>{
      previous.call(material,shader,renderer)
      shader.uniforms.pavingWet=weather.wet
      if(!paving){
        shader.fragmentShader='uniform float pavingWet;\n'+shader.fragmentShader.replace('#include <lights_physical_fragment>',trim)
        return
      }
      const mirror=weather.pavement
      Object.assign(shader.uniforms,{
        hollows,pavingRain:weather.rain??defaults,pavingTime:weather.time??defaults,pavingNight:night,
        pavingAbsorption:{value:absorption},
        streetMirror:mirror?.image??{value:null},streetProjection:mirror?.projection??{value:new T.Matrix4()},
        streetPlane:mirror?.plane??{value:new T.Vector4(0,1,0,0)},mirrorStrength:mirror?.strength??defaults
      })
      shader.fragmentShader=declarations+shader.fragmentShader
        .replace('#include <lights_physical_fragment>',waterFilm)
        .replace('#include <aomap_fragment>',reflection)
    }
  }
  return materials
}
