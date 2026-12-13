import {inversionShader} from './hyde-inversion.js'
import * as T from 'three'

// Extend a noise octave across the edges of a rotated square. In lattice
// space the two repeat vectors are (3,4) and (-4,3) times n/5. Wrapping
// each coordinate at n instead leaves a seam through the wisps. Map the
// border samples back along whole repeat vectors, retaining all interior
// samples and the original random sequence. The rotated tile, including
// its bilinear neighbours, fits in a 2n square with origin at (n,0).
export function rotatedCloudGrid(grid,n){
  const stride=2*n,extended=new Float32Array(stride*stride)
  const unit=n/5
  for(let j=0;j<stride;j++){
    for(let i=0;i<stride;i++){
      const x=Math.floor((3*(i-n)+4*j)/(5*n))
      const y=Math.floor((3*j-4*(i-n))/(5*n))
      const u=(i+4*n-(3*x-4*y)*unit)%n
      const v=(j+4*n-(4*x+3*y)*unit)%n
      extended[j*stride+i]=grid[v*n+u]
    }
  }
  return extended
}

// An original lunar albedo map. Reuse the marine turbulence at two scales
// to break up the edges of the basalt plains. Stamp small impact bowls and
// their sunward rims into the same map, including at the day/night boundary.
export function lunarRelief(field){
  const size=192,n=field.image.width,noise=field.image.data
  const bytes=new Uint8Array(size*size)
  const plains=[[-.38,.38,.36,.19],[-.5,.13,.17,.34],[.06,.33,.18,.17],
    [.34,.12,.26,.16],[.47,-.1,.13,.19],[.7,.29,.099,.116],[-.36,-.28,.11,.125]]
  let seed=817
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=2*i/size-1,y=2*j/size-1
    const coarse=noise[2*i+n*j]/255-.48
    const fine=noise[(7*j%n)*n+11*i%n]/255-.48
    let basin=8
    for(const [u,v,w,h] of plains){
      const a=(x-u)/w,b=(y-v)/h
      basin=Math.min(basin,a*a+b*b)
    }
    const mare=1-T.MathUtils.smoothstep(basin+3*coarse+1.6*fine,.68,1.35)
    bytes[j*size+i]=T.MathUtils.clamp(197-83*mare+coarse*112+fine*136+39*(random()-.5),40,251)
  }
  for(let i=0;i<220;i++){
    const x=random()*size,y=random()*size,r=1.05+random()**5*7
    for(let j=Math.max(0,Math.floor(y-r));j<=Math.min(size-1,y+r);j++){
      for(let k=Math.max(0,Math.floor(x-r));k<=Math.min(size-1,x+r);k++){
        const u=(k-x)/r,v=(j-y)/r,d=u*u+v*v
        if(d>1)continue
        const shade=d>.59?20+39*(v-u):-26+42*(u-v)
        bytes[j*size+k]=T.MathUtils.clamp(bytes[j*size+k]+shade,29,255)
      }
    }
  }
  const map=new T.DataTexture(bytes,size,size,T.RedFormat)
  map.name='Lunar highlands and maria'
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export const marineSky=`
  varying vec3 v;
  uniform vec3 sun,fogColor;
  uniform float t,day,cover,marine,night,sunset;
  uniform float dawn,cityHour,cycleMix;
  uniform sampler2D field,lunar;
  ${inversionShader('field')}

  vec3 starSeed(vec2 uv) {
    vec3 h = fract(floor(uv).xyx*vec3(.1031,.103,.0973));
    h += dot(h,h.yzx+33.33);
    return fract((h.xxy+h.yzz)*h.zyx);
  }

  // Stereographic coordinates keep points fixed to the celestial sphere
  // across pans and through the seam in an equirectangular projection.
  float stars(vec3 d,float pixel) {
    vec2 uv = d.xz*(96./(1.+max(0.,d.y)));
    vec3 h = starSeed(uv);
    vec2 delta = fract(uv)-.5+.69*(h.xy-.5);
    // Unresolved stars stay subpixel even at the longest photo focal
    // length. Fade to their integrated brightness in a small reflection.
    float width = max(.0001,pixel*96./(1.+max(0.,d.y)));
    float radius = min(.074,width)*(.56+.65*smoothstep(.994,1.,h.z));
    float footprint = min(.105,.63*width);
    float point = 1.-smoothstep(max(0.,radius-footprint),radius+footprint,length(delta));
    return point*smoothstep(.955,1.,h.z)*min(1.,radius/footprint)*smoothstep(.19,.66,d.y);
  }

  // Project about the north celestial pole at the latitude of the bay.
  // The opposite pole is safely below the horizon. A single rotation in
  // this plane carries the whole sky from east to west across midnight.
  vec3 turningStars(vec3 d,float pixel,float angle,float city) {
    const vec2 pole=vec2(.61265,-.79035);
    float span=max(.2,1.+dot(d.yz,pole));
    vec2 chart=vec2(d.x,dot(d.yz,vec2(-pole.y,pole.x)));
    float phase=cityHour*.261799388; // 15 degrees per city hour
    float s=sin(phase),c=cos(phase);
    vec2 uv=mat2(c,-s,s,c)*chart*(96./span);
    vec3 seed=starSeed(uv);
    // Each cell subtends a different solid angle. Thin the field towards
    // the south and keep the whole filtered point inside its own cell.
    float power=smoothstep(1.-.016*span*span,1.,seed.z);
    float width=pixel*96./span;
    float radius=min(.098,width*(.55+.32*power));
    float filterWidth=min(.104,.72*width);
    vec2 delta=fract(uv)-.5+.568*(seed.xy-.5);
    float point=1.-smoothstep(max(0.,radius-filterWidth),radius+filterWidth,length(delta));
    float energy=min(1.,.116/width)*power;
    // Only the brightest points survive the amber city glow, the marine
    // haze and forward scattering near the lunar disc.
    float clarity=smoothstep(.046,.528,d.y)*(1.-.46*city)*angle/(angle+.014);
    float tint=fract(dot(seed.xy,vec2(13.64,7.71)));
    vec3 light=mix(vec3(.115,.164,.226),vec3(.216,.165,.122),tint*tint);
    return light*(point*energy*energy*clarity);
  }

  vec3 moon(vec3 d,float separation,float pixel) {
    // Two angular scales of aerosol scattering outside the limb.
    vec3 c = vec3(.56,.82,1.)*(.045/(1.+separation*63.)+.127/(1.+separation*1640.));
    if(separation<.00036){
      vec3 east = normalize(cross(sun,vec3(0.,1.,0.)));
      vec2 local = vec2(dot(d,east),dot(d,cross(east,sun)))/.014;
      float r = length(local);
      float span = clamp(pixel/.022,.003,1.);
      float disc = 1.-smoothstep(1.-span,1.+span,r);
      vec3 n = vec3(local,sqrt(max(0.,1.-r*r)));
      float phase = dot(n,vec3(-.554,.19,.81));
      float albedo = textureLod(lunar,.5+.5*local,max(0.,log2(pixel*6857.))).r;
      float light = .05+1.22*smoothstep(-.06,.19,phase)*(.61+.39*phase);
      c = mix(c,vec3(.93,.955,1.)*light*albedo,disc);
    }
    return c;
  }

  // The long path through the marine layer removes blue from the direct
  // beam first. Keep the length finite where the eye grazes the horizon.
  vec3 eveningAir(float y,float facing,float glow){
    float column=inversesqrt(y*y+.009);
    vec3 extinction=exp(-vec3(.12,.235,.435)*column);
    vec3 scatter=vec3(.032,.065,.217)+vec3(.24,.31,.406)*(1.-extinction);
    float low=exp(-4.78*y);
    vec3 horizon=mix(vec3(.305,.203,.33),vec3(.987,.289,.081),facing*facing);
    vec3 air=mix(horizon,scatter,extinction);
    // Backscattered pink light above the blue-grey anti-solar horizon.
    float rose=(1.-facing)*smoothstep(.005,.135,y)*low;
    air+=vec3(.842,.202,.151)*rose;
    air+=vec3(.573,.225,.076)*glow*low;
    air=mix(air,vec3(.045,.093,.283),.94*smoothstep(.04,.517,y));
    return air;
  }

  // First light catches a band of suspended moisture above the dark
  // western horizon. Towards the sun the same band turns pale gold.
  vec3 morningAir(float y,float facing,float glow,float aerosol){
    vec3 horizon=mix(vec3(.225,.235,.409),vec3(1.09,.379,.151),facing*facing);
    vec3 air=mix(vec3(.029,.126,.327),horizon,aerosol);
    vec3 rose=mix(vec3(.612,.188,.092),vec3(.293,.172,.105),facing);
    air+=rose*smoothstep(.003,.154,y)*aerosol;
    air+=vec3(.386,.195,.058)*glow*aerosol;
    return air;
  }

  void main(){
    vec3 d=normalize(v);
    float pixel=max(.000001,length(dFdy(d)));
    float y=max(0.,d.y);
    float angle=max(0.,1.-dot(d,sun));
    float glow=1./(1.+angle*8.);
    float noon=day;
    float daylight=(1.-night)*(1.-night);
    float twilight=4.*night*(1.-night);
    float dusk=twilight*(1.-noon*.75);
    float aerosol=exp(-y*(4.78+1.77*y));
    vec3 source=mix(vec3(1.,.584,.274),vec3(1.,.917,.785),noon);
    vec3 blue=mix(vec3(.037,.158,.364),vec3(.022,.146,.367),noon);
    vec3 coast=mix(vec3(.513,.625,.736),vec3(.528,.682,.819),noon);
    vec3 air=mix(blue,coast,aerosol);
    air+=vec3(1.,.819,.643)*(.127*glow*glow*glow+.125*glow*exp(-8.*y));
    air+=vec3(.148,.112,.065)*glow*glow*glow*glow*(1.-noon)*(1.-cover);
    air+=vec3(.36,.116,.036)*glow*dusk;

    // The north bay stays cool. A low amber light dome rises over the
    // denser streets to the south and downtown, visible under the clouds.
    float city=smoothstep(-.37,.86,.69*d.x+.74*d.z);
    vec3 shore=vec3(.058,.091,.16)+city*vec3(.073,.024,.001);
    // Keep some cool skylight above the line of the far headlands.
    vec3 dark=mix(vec3(.003,.009,.024),shore,exp(-vec3(7.3,5.9,4.63)*y));
    dark+=vec3(.22,.063,.024)*dusk*glow*exp(-6.*y);
    vec3 c=mix(dark,air,daylight);
    float sunDisc=1.-smoothstep(.0045-.62*pixel,.0045+.62*pixel,sqrt(2.*angle));
    float halo=.94/(1.+angle*263.)+2.42/(1.+angle*2130.);
    vec3 body=source*daylight*(halo+10.*sunDisc);
    float facing=0.;
    float predawn=0.;
    if(sunset>0.){
      facing=1./(1.+angle*1.8);
      // A warm aerosol aureole surrounds the much smaller, brighter limb.
      // Smooth over a pixel even in the low-resolution vehicle reflections.
      float disc=1.-smoothstep(.0064-.62*pixel,.0064+.62*pixel,length(d-sun));
      vec3 horizon=vec3(0.),limb=vec3(0.);
      if(dawn<1.){
        horizon=eveningAir(y,facing,glow);
        vec3 corona=vec3(1.,.573,.232)*(.364/(1.+angle*170.)+1.09/(1.+angle*2780.));
        limb=corona+vec3(6.4,4.45,1.96)*disc;
      }
      if(dawn>0.){
        // Indigo and rose recede as the first direct beam comes through.
        predawn=smoothstep(.35,.756,night);
        vec3 early=vec3(.478,.344,.55)+vec3(.197,.037,.024)*aerosol;
        vec3 morning=morningAir(y,facing,glow,aerosol)*mix(vec3(1.),early,predawn);
        horizon=mix(horizon,morning,dawn);
        vec3 mist=vec3(1.,.735,.406)*(.286/(1.+angle*177.)+.91/(1.+angle*2190.));
        limb=mix(limb,mist+vec3(6.7,5.51,3.58)*disc,dawn);
      }
      c=mix(c,horizon,sunset);
      body=mix(body,limb,sunset);
    }
    // The light direction moves back up to the moon during blue hour.
    // Extinguish the solar disc before revealing the larger lunar limb.
    body*=1.-smoothstep(.39,.64,night);
    if(night>.71){
      float moonlight=night*smoothstep(.71,.951,night);
      vec3 points=vec3(0.);
      if(cycleMix<1.)points=stars(d,pixel)*vec3(.124,.147,.178);
      if(cycleMix>0.)points=mix(points,turningStars(d,pixel,angle,city),cycleMix);
      body=(moon(d,angle,pixel)+points)*moonlight*moonlight;
    }

    // The inversion follows the low cloud field reflected in the bay.
    vec2 p=d.xz/(y+.12);
    vec2 uv=p*vec2(.28,.18)+vec2(.5+t*.00072,.34);
    float warp=texture2D(field,uv*.83).r-.48;
    float direct=daylight*(1.-sunset);

    // Cirrus fallstreaks. Stretch the ice along the prevailing westerly,
    // bending the fine filaments through the wider folds above the coast.
    vec2 high=d.xz/(.24+y)*vec2(.157,.424)+vec2(.21+t*.00039,warp*.063);
    float wisp=texture2D(field,high).r;
    vec2 shear=high*vec2(1.73,2.81)+.069*wisp;
    float strands=texture2D(field,shear).r;
    float veil=smoothstep(.475,.716,wisp+.38*(strands-.48))*smoothstep(.013,.17,y);
    vec3 silk=mix(vec3(.029,.057,.112),mix(vec3(.88,.925,1.),vec3(1.1,.88,.72),glow),daylight);
    float streak=0.;
    if(daylight>0.||sunset>0.){
      vec2 wind=d.xz/(.173+y)*vec2(.173,.987)+vec2(.083+t*.00054,.034*warp);
      streak=texture2D(field,wind+vec2(.09*(wisp-.48),.068*(strands-.48))).r;
    }
    if(direct>0.){
      float fibers=.48*wisp+.33*(strands-.48)+.74*(streak-.48);
      float plume=smoothstep(.226,.578,fibers)*smoothstep(.031,.274,y);
      veil=mix(veil,plume*(.61+.11*glow),direct);
      silk=mix(silk,mix(vec3(.693,.804,.945),vec3(1.24,.929,.711),glow*(1.-.67*noon)),direct);
    }
    if(sunset>0.){
      // High streamers catch direct light above the cooler bank.
      float curls=smoothstep(.452,.718,streak+.225*(strands-.48)+.124*(wisp-.48));
      vec3 feather=mix(vec3(.74,.301,.393),vec3(1.31,.533,.214),facing);
      vec3 plume=mix(feather,vec3(.461,.344,.49),smoothstep(.11,.63,y));
      if(dawn>0.){
        float fibers=.359*streak+.641*strands+.41*(wisp-.48);
        curls=mix(curls,smoothstep(.454,.719,fibers),dawn);
        vec3 pearl=mix(vec3(.968,.413,.438),vec3(1.34,.737,.387),facing);
        pearl=mix(pearl,vec3(.492,.524,.724),smoothstep(.135,.716,y));
        plume=mix(plume,pearl*mix(vec3(1.),vec3(.712,.343,.44),predawn),dawn);
      }
      veil=mix(veil,(1.25*curls+.23*veil)*smoothstep(.017,.128,y),sunset);
      silk=mix(silk,plume,sunset);
    }
    c=mix(c,silk,veil*.43);

    uv+=vec2(.056,.052)*warp;
    float n=texture2D(field,uv).r;
    float lace=texture2D(field,uv*vec2(3.11,3.82)+vec2(warp*.048,t*.00041)).r-.48;
    float mass=n+(.27+.26*direct)*lace+.14*(strands-.48)-.023*noon-.019*daylight;
    float bank=smoothstep(.491,.664,mass)*smoothstep(.014,.112,y);
    // The up-sun density at two distances approximates occlusion inside
    // the bank, separating cool, thick bases from sunlit shoulders.
    vec2 offset=sun.xz*vec2(.016,.013);
    float nearMass=texture2D(field,uv+offset).r;
    float farMass=textureLod(field,uv+offset*3.1,3.75).r;
    float depth=clamp(.22+3.14*(nearMass-n)+1.21*(farMass-.49)+.67*smoothstep(.57,.76,mass),0.,1.);
    float edge=clamp(3.57*(n-nearMass)+.64*lace,0.,1.);

    // Foreground tufts cast soft shadows on the layer underneath. At
    // grazing angles, the long path through the air subdues the contrast.
    float tuft=smoothstep(.45,.706,mass);
    float reach=1.-aerosol*aerosol;
    bank=mix(bank,tuft*reach*(.925-.26*smoothstep(.12,.56,y)),direct);
    float shadow=clamp(.107+2.1*(nearMass-n)+1.18*(farMass-.48)+.64*tuft,0.,1.);
    float scatter=smoothstep(-.084,.223,n-nearMass+.63*lace);
    float silver=scatter*(1.-shadow*.82);
    vec3 rim=mix(vec3(1.,.977,.982),vec3(1.52,1.08,.697),glow*(1.-.74*noon));
    vec3 base=mix(vec3(.32,.401,.552),vec3(.548,.501,.492),glow);
    vec3 cumulus=mix(rim,base,shadow)+source*silver*(.39+.91*glow);
    vec3 moonlit=mix(vec3(.036,.072,.144),vec3(.009,.018,.046),depth);
    moonlit+=vec3(.076,.105,.161)*edge*glow+city*vec3(.038,.014,.004)*depth;
    vec3 cloud=mix(moonlit,cumulus,daylight)+vec3(.147,.042,.019)*dusk*(1.-depth)*glow;
    if(sunset>0.){
      // On the sunward face the thin folds transmit amber. Broader layers
      // absorb it, leaving the underside lit by the violet upper sky.
      float loft=smoothstep(.116,.608,y);
      vec3 shade=mix(vec3(.212,.116,.161),vec3(.092,.106,.199),loft);
      shade+=vec3(.21,.056,.022)*glow;
      vec3 peach=mix(vec3(.806,.328,.301),vec3(1.51,.511,.133),facing);
      peach=mix(peach,vec3(.514,.264,.322),loft*.89);
      float lit=1.-smoothstep(.033,.768,depth);
      vec3 sunsetCloud=mix(shade,peach,lit);
      sunsetCloud+=vec3(.74,.389,.136)*edge*(.47+glow);
      if(dawn>0.){
        // The inversion stays in blue shadow while the fine windward
        // folds catch pink light, grading to cream close to the sun.
        vec3 slate=mix(vec3(.234,.182,.278),vec3(.106,.159,.29),loft);
        slate+=vec3(.235,.142,.056)*glow;
        vec3 blush=mix(vec3(.86,.407,.409),vec3(1.31,.751,.386),facing);
        blush=mix(blush,vec3(.516,.401,.532),loft*.86);
        vec3 bankLight=mix(slate,blush,lit)+vec3(.859,.561,.287)*edge*(.46+glow);
        sunsetCloud=mix(sunsetCloud,bankLight*mix(vec3(1.),vec3(.537,.349,.488),predawn),dawn);
      }
      cloud=mix(cloud,sunsetCloud,sunset);
    }
    c=mix(c,cloud,bank*.92);
    c+=body*(1.-veil*.43)*(1.-bank*(.86+.129*sunset*depth));

    if(cover>0.){
      // A lower fast-moving stratus deck catches light from the city
      // below. Leave texture above the marine inversion in dense fog.
      vec2 low=d.xz/(y+.24)*vec2(.142,.187)+vec2(-.0017,.00069)*t;
      float sheet=texture2D(field,low+warp*.082).r;
      float broken=texture2D(field,low*1.76+sheet*.13).r;
      float thickness=smoothstep(.38,.72,sheet+.37*(broken-.44)+.23*(n-.48));
      float brightness=.389+.16*glow-.22*thickness-.048*depth;
      vec3 overcast=mix(vec3(.72,.828,.975)*brightness,vec3(.466,.53,.606),exp(-4.*y));
      vec3 lowNight=mix(vec3(.022,.037,.079),vec3(.003,.008,.019),thickness);
      lowNight+=vec3(.029,.041,.079)*glow*(1.-thickness)*(1.-depth*.59);
      lowNight+=vec3(.042,.021,.009)*(.3+.7*city)*thickness;
      lowNight=mix(lowNight,shore*.68,exp(-5.*y));
      float opacity=cover*(1.-.88*hydeBank.x)*(1.+.245*marine+.09*(broken-.5));
      c=mix(c,mix(lowNight,overcast,daylight),clamp(opacity,0.,1.));
    }
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // fogColor has already been transformed to the destination colour
    // space by Three. Blend only after the same transform on the sky.
    float lowHaze=(1.-hydeBank.x)*smoothstep(.43,.96,marine)*(1.-smoothstep(.114,.338,y));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,lowHaze);
    gl_FragColor.rgb=throughHyde(gl_FragColor.rgb,v);
  }
`
