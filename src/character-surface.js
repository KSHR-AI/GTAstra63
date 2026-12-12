import * as T from 'three'
import {cafeX,cafeY,cafeZ} from './cafe-layout.js'

// Each part uses normalized bytes for roughness, fibre scatter, metalness
// and grain contrast. The scatter byte doubles as a unique surface tag.
export const surfaces={
  cotton:[.81,.58,0,.48],
  twill:[.80,.45,0,.51],
  knit:[.89,.63,0,.57],
  skin:[.55,.17,0,.12],
  ear:[.57,.18,0,.11],
  lip:[.42,.13,0,.18],
  eye:[.18,.01,0,.015],
  iris:[.14,.02,0,.055],
  brow:[.68,.33,0,.52],
  curl:[.61,.39,0,.56],
  hide:[.48,.21,0,.57],
  hardware:[.38,0,.62,.16],
  rubber:[.70,.04,0,.38]
}
const tag=kind=>Math.round(255*surfaces[kind][1])

// The cast and meshes are cached across range switches. Read the district
// uniforms through one stable binding even if the scene is reinitialized.
let district
export function syncCharacterWeather(weather){
  district=weather
}
const moisture={
  get value(){
    const rain=district?.rain?.value??0,wet=district?.wet?.value??0
    return Math.max(rain,wet*(.4+.6*wet))
  }
}

// Four independent, tileable fields in a single linear sample. The UVs
// repeat every 28 cm. At one metre the interlaced yarns are several pixels
// apart, while at walking distance their detail blends into the dyed pile.
function weaveMap(){
  const size=256
  const data=new Uint8Array(size*size*4)
  let seed=9341
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
  function noise(n,m=n){
    const grid=Float32Array.from({length:n*m},random)
    const tap=(x,y)=>grid[x%n+n*(y%m)]
    return (x,y)=>{
      const u=x*n/size,v=y*m/size,i=Math.floor(u),j=Math.floor(v)
      const mix=T.MathUtils.lerp
      return mix(mix(tap(i,j),tap(i+1,j),u-i),mix(tap(i,j+1),tap(i+1,j+1),u-i),v-j)
    }
  }
  const dye=noise(6),wear=noise(29),nap=noise(71),strand=noise(87,14)
  const byte=value=>Math.round(T.MathUtils.clamp(value+.5,0,1)*255)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=4*(y*size+x)
    const patch=dye(x,y), pile=nap(x,y), broken=wear(x,y)
    const fuzz=random()
    // Raised warp over two threads, weft over the next two. Offset each
    // row to form a twill rib, with small irregularities in the yarn.
    const a=Math.PI*.5*x+broken*.64,b=Math.PI*.5*y+patch*.8
    const rib=Math.cos(a-b+broken*.74)
    const yarn=Math.cos(a-b*.5)*.45+Math.cos(b+a*.5)*.55
    // Occasional thick warp yarns form longer streaks than the loose
    // fibres on top. Reuse the existing field to keep the pore, hair
    // and weather data and their deterministic sequence unchanged.
    const warp=strand(x,y)
    data[i]=byte(.145*rib+.12*yarn+.32*fuzz+.18*pile+.16*broken+.25*warp)
    // Fine pores, a few deeper pits, then directional strands in locks
    // of uneven width and a lower-frequency field for damp patches.
    const pore=random()
    data[i+1]=byte(.48*pore+.46*pile+.21*broken-(pore<-.42?.16:0))
    const lock=a+6.1*patch+3.5*broken+.79*pile
    data[i+2]=byte(.119*Math.sin(lock)+.085*Math.cos(.5*lock-3.1*patch)+.195*fuzz+.16*pile+.36*warp)
    data[i+3]=byte(.68*patch+.44*broken+.25*pile)
  }
  const map=new T.DataTexture(data,size,size)
  map.name='Cloth, pores, hair and dye'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

const profile=`
  int kind = int(floor(vSurface.y*255.+.5));
  bool knit = kind==${tag('knit')};
  bool cloth = knit || kind==${tag('cotton')} || kind==${tag('twill')};
  bool hair = kind==${tag('curl')} || kind==${tag('brow')};
  bool ear = kind==${tag('ear')}, lip = kind==${tag('lip')};
  bool tissue = kind==${tag('skin')} || ear || lip;
  bool iris = kind==${tag('iris')};
  bool cornea = kind==${tag('eye')} || iris;
  // Brow fibres run toward the temple. Keep the projection fixed to
  // the rest pose, including on moving lids and the mouth.
  vec2 pattern = kind==${tag('brow')} ? vMapUv.yx : vMapUv;
  if (hair) pattern *= vec2(1.66,.77);
  vec2 mapDX = dFdx(pattern), mapDY = dFdy(pattern);
  vec4 grain = texture2D(map,pattern)-.5;
  float relief = cloth ? grain.r : (hair || lip ? grain.b : grain.g);
  if (knit) {
    // Count complete ribs around the cuff and waistband. Filter their
    // contrast by the angular footprint before the pixel grid aliases.
    // Differentiate the position, avoiding the wrap at +/- pi.
    float ribs = dot(vBand,vBand)>.01 ? 152. : 42.;
    vec2 tangent = vec2(-vBand.y,vBand.x)/max(.0001,dot(vBand,vBand));
    float footprint = dot(abs(tangent),fwidth(vBand))*ribs;
    float phase = atan(vBand.y,vBand.x+.00001)*ribs;
    relief += .46*cos(phase)*(1.-smoothstep(1.3,3.9,footprint));
  }
  float textureTone = relief+(cloth ? .17 : .36)*grain.a;
  diffuseColor.rgb *= 1.+textureTone*vSurface.w*(cloth ? 1.49 : 1.17);
  // Patchy loss of dye along the yarn, and lighter fibres exposed at
  // cracks in the leather. The shared mip chain softens both at distance.
  if (cloth) {
    // Fading follows exposed fibres, with less dye loss in the broad
    // low-frequency patches than along individual yarns.
    float worn = smoothstep(.04,.32,.47*grain.a+.79*grain.r+.24*grain.g);
    vec3 fibre = kind==${tag('twill')} ? vec3(.26,.23,.19) : vec3(.095,.25,.43);
    diffuseColor.rgb *= 1.+fibre*worn+.12*grain.a;
  } else if (kind==${tag('hide')}) {
    float worn = smoothstep(.09,.41,grain.a+.56*grain.r+.32*grain.g);
    diffuseColor.rgb *= 1.+vec3(.83,.68,.51)*worn+.37*grain.a;
  }
  if (iris) {
    // Radial pigment fibres stop short of the pupil and fade into the
    // limbal ring. Suppress them as they approach the pixel grid.
    float r = length(pattern);
    float angle = atan(pattern.y,pattern.x+.00001);
    float detail = 1.-smoothstep(.057,.19,max(length(mapDX),length(mapDY)));
    float spokes = cos(26.*angle+sin(9.*angle+2.*r));
    float ring = smoothstep(.73,.965,r);
    float pigment = smoothstep(.34,.48,r)*(1.-ring);
    float lid = smoothstep(-.28,.79,pattern.y);
    diffuseColor.rgb *= (1.-.27*ring+pigment*(.13+detail*(.23*spokes+.39*grain.g)))*(1.-.42*lid);
    diffuseColor.rgb += pigment*(1.-lid)*vec3(.024,.011,.003);
  }
  if (tissue) {
    // A little capillary mottling below the finer pore relief.
    diffuseColor.rgb *= 1.+grain.a*vec3(.092,-.083,-.103);
    // Sub-millimetre follicles break up the darker, rougher beard area.
    // Use the already filtered pore field so it fades at gameplay distance.
    float beard = smoothstep(.19,.32,vSurface.w);
    diffuseColor.rgb *= 1.-beard*.162*smoothstep(.108,.286,-grain.g);
  }
`

const detail=`
  // Differential height in metres. Use the deformed surface to obtain
  // the gradient, so the bump follows both joint and facial motion.
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  vec3 tx = cross(dy,normal), ty = cross(normal,dx);
  vec2 across = vec2(mapDX.x,mapDY.x);
  float det = dot(dx,tx);
  float depth = cornea ? 0. : (tissue ? .00019 : .00136*vSurface.w);
  vec3 grad = (tx*dFdx(relief)+ty*dFdy(relief))*depth*sign(det)/max(1e-10,abs(det));
  normal = normalize(normal-grad*inversesqrt(max(1.,11.*dot(grad,grad))));

  // Rain collects on upward-facing seams, shoulders and the hood.
  // Evaluate exposure before the fibre normal so it stays stable in motion.
  float up = dot(nonPerturbedNormal,viewMatrix[1].xyz);
  float damp = 0.;
  vec3 shopPoint=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz-vec3(${cafeX},${cafeY},${cafeZ});
  bool sheltered=shopPoint.x>.0 && shopPoint.x<8.7 && abs(shopPoint.z)<4.82;
  if (characterMoisture>.001 && !cornea && !sheltered) {
    float exposure = smoothstep(-.29,.83,up+.47*grain.a);
    damp = characterMoisture*(.32+.68*exposure);
    float absorb = cloth ? .37 : (hair ? .26 : (tissue ? .045 : .12));
    diffuseColor.rgb *= 1.-absorb*damp;
    roughnessFactor *= 1.-damp*(cloth ? .41 : .24);
  }
`

const response=`
  // Adjust dielectric reflectance before the BRDF and environment lookup.
  // The tear film is smoother than skin. Limit the slope contribution on
  // the tiny iris so the sky reflection survives at conversational distance.
  if (cornea || tissue) {
    material.specularColor = vec3(cornea ? .021 : (lip ? .03 : .028));
    material.specularColorBlended = material.specularColor;
    if (cornea) material.roughness = clamp(vSurface.x+.39*geometryRoughness,.21,.41);
  }
  if (cloth) {
    // The dry pile breaks up the broad specular lobe. A water film
    // restores the dielectric reflection as exposed panels saturate.
    material.specularColor = vec3(mix(.021,.039,damp));
    material.specularColorBlended = material.specularColor;
  }
`

const scatter=`
  // The eyelids shield the steepest reflections from direct sunlight.
  // Keep some directionality, but avoid a bright flash in just one eye.
  if(cornea)outgoingLight-=.73*reflectedLight.directSpecular+.23*reflectedLight.directDiffuse;
  // The counter is shaded by the upstairs floor. The broad shop window
  // fills the face and a brass pendant leaves a warmer, sharper catchlight.
  if(sheltered){
    vec3 key=normalize(vec3(5.22,2.68,2.58*round(shopPoint.z/2.58))-shopPoint);
    vec3 n=(vec4(normal,0.)*viewMatrix).xyz;
    vec3 v=(vec4(geometryViewDir,0.)*viewMatrix).xyz;
    float facing=max(.0,dot(n,key));
    float hot=max(.0,dot(normalize(v+key),n));
    vec3 warm=vec3(1.,.765,.508);
    vec3 soft=vec3(.48,.506,.545)*max(.0,.32-.68*n.x);
    outgoingLight+=diffuseColor.rgb*(soft+warm*(1.38*facing+.16));
    outgoingLight+=warm*(cornea?.96:tissue?.037:.019)*pow(hot,cornea?125.:35.);
    outgoingLight+=vec3(.13,.067,.037)*pow(max(.0,n.x),3.)*saturate(.68-dot(n,v));
  }
  // The scene has one directional sun. Three has applied its shadow to
  // directLight.color already, including the penumbra. Reuse that result
  // so wrapped light does not leak through a hat or a building.
  #if NUM_DIR_LIGHTS > 0
    float nl = dot(nonPerturbedNormal,directLight.direction);
    float edge = 1.-saturate(dot(nonPerturbedNormal,geometryViewDir));
    float behind = saturate(-dot(directLight.direction,geometryViewDir));
    if (tissue) {
      // Broaden the diffuse terminator furthest in red. The transmission
      // lobe is narrow on a cheek, much wider across thin ear cartilage.
      vec3 width = vec3(.38,.19,.106);
      vec3 wrapped = saturate((nl+width)/(1.+width));
      vec3 pigment = max(diffuseColor.rgb,vec3(0.));
      vec3 scatter = (wrapped-max(nl,0.))*pigment*.195;
      float thin = ear ? .96 : (.075+.31*edge*edge);
      float transmission = thin*behind*smoothstep(.04,.79,-nl);
      scatter += sqrt(pigment)*vec3(.067,.014,.007)*transmission;
      outgoingLight += directLight.color*scatter;
    } else if (cloth) {
      // Light grazes the nap near the silhouette. The dye filters light
      // scattered back through the yarn. Damp cloth flattens the pile.
      vec3 threads = sqrt(max(diffuseColor.rgb,vec3(0.)));
      float nap = vSurface.y*(.81+.41*relief)*(1.-.77*damp);
      float grazing = smoothstep(-.47,.31,nl)*behind*edge;
      outgoingLight += directLight.color*nap*grazing*(.25+.75*edge)*(.068+.24*threads);
    } else if (hair) {
      float facing = smoothstep(-.56,.26,nl);
      float nap = vSurface.y*(.77+relief*.63+grain.a*.31)*(1.-.72*damp);
      outgoingLight += directLight.color*facing*behind*nap*edge*edge*vec3(.24,.161,.096);
    }
    if (hair) {
      // The broad specular band runs across the fibres. Reduce glints
      // along their length, keeping the actual shadowed GGX highlights.
      vec3 tangent = dy*across.x-dx*across.y;
      tangent *= inversesqrt(max(1e-18,dot(tangent,tangent)));
      float axial = dot(tangent,geometryViewDir+directLight.direction);
      float band = 1.-smoothstep(.02,.63,abs(axial));
      outgoingLight += reflectedLight.directSpecular*(band*.68-.39);
    }
  #endif
  #if NUM_HEMI_LIGHTS > 0
    if (cornea) {
      // A soft opening in the sky above the street, separate from the
      // tight solar highlight. Filter the footprint on distant eyes.
      vec3 ray = reflect(-geometryViewDir,normal);
      float sky = dot(ray,hemisphereLights[0].direction);
      float spot = smoothstep(.924-.19*geometryRoughness,1.,sky);
      float reflection = .15*spot/(1.+4.*geometryRoughness);
      if(iris){
        // A small window of sky reflected in the tear film. Its position
        // shifts with the view, and the highlight widens with the pixel
        // footprint instead of flickering on and off between samples.
        vec2 delta=pattern-vec2(.26,.33)+vec2(-.17,.16)*ray.xy;
        float width=.015+.13*max(dot(mapDX,mapDX),dot(mapDY,mapDY));
        reflection+=.013*exp(-dot(delta,delta)/width)/width;
      }
      outgoingLight+=hemisphereLights[0].skyColor*(reflection+.27*diffuseColor.rgb);
    }
  #endif
`

let shared
export function jacketMaterial(){
  if(shared)return shared
  const material=new T.MeshStandardMaterial({map:weaveMap(),vertexColors:true})
  material.onBeforeCompile=shader=>{
    shader.uniforms.characterMoisture=moisture
    const varying='varying vec4 vSurface;\nvarying vec2 vBand;\n'
    shader.vertexShader='attribute vec4 surface;\n'+varying+shader.vertexShader.replace(
      '#include <color_vertex>','#include <color_vertex>\n  vSurface=surface;\n  vBand=position.xz;')
    shader.fragmentShader='uniform float characterMoisture;\n'+varying+shader.fragmentShader
      .replace('#include <map_fragment>',profile)
      .replace('#include <roughnessmap_fragment>',`
        float variation = cloth ? .21 : (tissue ? .23 : .36);
        float roughnessFactor = clamp(vSurface.x+variation*(grain.a+.53*relief),.15,.97);
      `)
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=vSurface.z;')
      .replace('#include <normal_fragment_maps>',detail)
      .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n'+response)
      .replace('#include <opaque_fragment>',scatter+'\n#include <opaque_fragment>')
  }
  shared=material
  return material
}
