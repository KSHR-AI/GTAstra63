import {inversionShader} from './hyde-inversion.js'
import * as T from 'three'
import { waterLevel } from './water-reflection.js'
import { harbor } from './harbor.js'
import { headlands } from './headlands.js'
import { peninsula } from './peninsula.js'
import { bayLights,cableHeight,channelFog } from './bay-lights.js'
import {night,sunset} from './daylight.js'
import {cycleMix,dawn} from './city-time.js'

// The open channel lies just west of the street's sightline. Project the
// reflected span in the same coordinate frame as the steelwork.
const bridgeCenter = new T.Vector3(-202,0,-707)
const bridgeScale = new T.Vector3(.68,.464,.65)

const bridgeYaw=-.246
const bridgeNormal=new T.Vector2(Math.sin(bridgeYaw),Math.cos(bridgeYaw))

// Use the same low-angle scattering colours above and below the waterline.
// The morning bank picks up violet skylight opposite a rose/apricot sun.
// At dusk the narrow amber aureole falls away to a deeper red.
const coastalTwilight=`
  ${channelFog}
  vec3 coastalLight(float alignment) {
    vec3 shade=mix(vec3(.192,.139,.255),vec3(.167,.16,.325),dawn);
    vec3 rose=mix(vec3(.467,.203,.222),vec3(.531,.25,.352),dawn);
    vec3 gold=mix(vec3(.803,.348,.162),vec3(.91,.435,.28),dawn);
    vec3 glow=mix(vec3(.419,.282,.135),vec3(.524,.412,.226),dawn);
    vec3 air=mix(shade,rose,smoothstep(-.9,.83,alignment));
    air=mix(air,gold,smoothstep(.76,.985,alignment));
    return air+glow*smoothstep(.961,1.,alignment);
  }
`

// Match the city's sea-level extinction. In rain a sightline above the
// low cloud still resolves the ridge and tips of the towers. Dense
// coastal fog fills that gap too.
const weatherFog=height=>`
  vec3 marineClear=gl_FragColor.rgb;
  #include <fog_fragment>
  float aboveLayer=smoothstep(9.,81.,cameraPosition.y*.76+${height}*.64);
  float clearing=aboveLayer*bayRain*(1.-smoothstep(.61,1.,bayMist));
  float summit=smoothstep(76.,173.,${height});
  gl_FragColor.rgb*=1.-smoothstep(.18,.6,bayMist)*.21*summit;
  gl_FragColor.rgb=mix(marineClear,gl_FragColor.rgb,smoothstep(0.,.6,bayMist)*(1.-.26*clearing));
`
const dayFactor=scene=>scene.userData.dayFactor??{value:scene.userData.noon?1:0}
function marineWeather(scene){
  const weather=scene.userData.weather
  return {
    night,sunset,dawn,
    sun:{value:scene.userData.sunDirection ?? new T.Vector3(0,1,0)},
    bayCloud:weather?.cloud??{value:0},bayMist:weather?.mist??{value:0},
    bayRain:weather?.rain??{value:0},bayWet:weather?.wet??{value:0},
    bayTime:weather?.time??scene.userData.skyClock??{value:0}
  }
}

// Periodic heightfield slopes, sampled at different headings for crossing wave trains.
function windRipples() {
  const n = 128
  const data = new Uint8Array(n*n*4)
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const a = x*Math.PI*2/n, b = y*Math.PI*2/n
    let dx=0, dy=0
    for (let i=1; i<=24; i++) {
      const k=i*7%19-9, l=i*13%23-11
      const wave = Math.cos(a*k + b*l + Math.sin(i*27)*6) / Math.hypot(k,l)
      dx += k*wave
      dy += l*wave
    }
    const pack = v => Math.round(T.MathUtils.clamp(128+19*v,0,255))
    // Store E[|slope|²] alongside E[slope]. Mip filtering can then turn
    // unresolved facets into roughness instead of a distant flat mirror.
    const r=pack(dx), g=pack(dy)
    const energy=Math.round(2*((r-128)**2+(g-128)**2)/255)
    data.set([r,g,Math.min(255,energy),255],4*(x+y*n))
  }
  const map = new T.DataTexture(data,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function ocean(scene, waves) {
  const material = new T.ShaderMaterial({
    fog:true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      ...marineWeather(scene),...scene.userData.inversion,
      clock: scene.userData.skyClock ?? {value:0}, waves: {value:waves},
      clouds: {value:scene.userData.cloudField ?? waves},
      waterProjection: {value:new T.Matrix4()}, waterImage: {value:null},
      waterReflection: scene.userData.waterReflection??={value:0},
      bridgeCenter: {value:bridgeCenter},
      bridgeScale: {value:bridgeScale}, bridgeNormal: {value:bridgeNormal},
      day: dayFactor(scene)
    },
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position,1.)).xyz;
        vec4 mvPosition = viewMatrix * vec4(world,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float bayCloud,bayRain,bayTime;
      uniform vec2 bridgeNormal;
      varying vec3 world;
      uniform float clock,day,waterReflection,night;
      uniform mat4 waterProjection;
      uniform sampler2D waterImage;
      uniform vec3 sun,bridgeCenter,bridgeScale;
      uniform sampler2D waves,clouds;
      ${inversionShader('clouds')}
      ${coastalTwilight}
      vec2 slopes(vec2 uv,float lod,float amplitude,inout float variance) {
        vec3 field=textureLod(waves,uv,lod).rgb;
        vec2 slope=field.rg-128./255.;
        variance+=amplitude*amplitude*max(0.,.5*field.b-dot(slope,slope));
        return slope;
      }
      float spanLine(float distanceToLine,float radius,float blur){
        float width=.42*radius+blur;
        return (1.-smoothstep(max(0.,radius-width),radius+width,distanceToLine))*min(1.,2.*radius/(radius+width));
      }
      void main() {
        float distanceToEye=length(world-cameraPosition);
        vec3 ray = (world-cameraPosition)/distanceToEye;
        vec2 p = world.xz;
        // A grazing pixel spans metres along a sightline but only centimetres
        // across it. Filter by projected area to retain crosswind detail.
        vec2 dx=dFdx(p), dy=dFdy(p);
        float area=abs(dx.x*dy.y-dx.y*dy.x);
        // At the horizon one pixel can cover a whole wave train. Limit
        // the anisotropy of the footprint before sampling the slope mips.
        float longest=max(dot(dx,dx),dot(dy,dy));
        float footprint=max(area,.016*longest);
        float lod=log2(max(.01,sqrt(footprint)*float(textureSize(waves,0).x)))+.16;
        float variance=0.;
        float chopWeight=.116+.105*bayRain;
        vec2 swell = slopes(p*.013 + vec2(.012,.007)*clock,lod+log2(.013),.123,variance);
        vec2 ripple = slopes(p*.049 - vec2(.02,.031)*clock + .032*swell,lod+log2(.049),.164,variance);
        vec2 chop = slopes(p.yx*.14 + vec2(.01,-.067)*clock + .021*ripple,lod+log2(.14),chopWeight,variance);
        vec2 tilt = swell*.123 + ripple*.164 + chop.yx*chopWeight;
        if(distanceToEye<40.) {
          float weight=(.054+.16*bayRain)*(1.-smoothstep(12.,40.,distanceToEye));
          tilt += weight*slopes(p*.78+vec2(.099,.111)*bayTime+.035*chop,lod+log2(.78),weight,variance);
        }
        float roughness=sqrt(variance);
        vec3 n = normalize(vec3(tilt.x,1.,tilt.y));
        vec3 r = reflect(ray,n);
        // Schlick Fresnel for water, with masking of back-facing crests.
        float facing=clamp(mix(-dot(ray,n),-ray.y,.27)+.46*roughness,0.,1.);
        float fresnel=.0204+.9796*pow(1.-facing,5.);
        float towardSun=clamp(dot(sun,r),0.,1.);
        float horizontal=length(sun.xz);
        vec2 heading=horizontal>.0001?sun.xz/horizontal:vec2(1.,0.);
        float along=dot(heading,ray.xz)*inversesqrt(max(.0001,dot(ray.xz,ray.xz)));
        vec3 blue = mix(vec3(.008,.069,.088),vec3(.021,.167,.196),.5+swell.y);
        blue=mix(blue,vec3(.049,.092,.105),bayCloud*.72);
        // A low ridge breaks up the surface reflection below the cloud layer.
        vec2 cloudUv=r.xz/(abs(r.y)+.12)*vec2(.28,.18)+vec2(.5+clock*.00072,.34);
        float veilCloud=smoothstep(.49,.73,textureLod(clouds,cloudUv,2.6).r);
        float horizon=.072+.039*sin(13.*r.x+4.*r.z)+.021*sin(25.*r.x-19.*r.z);
        // Without a filtered camera image the sky/ridge transition needs
        // a wider angular blend, especially at the broken grazing horizon.
        float analytic=1.-waterReflection;
        float ridgeBlur=roughness+analytic*(.052+.58*roughness);
        float aboveHills=smoothstep(horizon-.04-ridgeBlur,horizon+.10+ridgeBlur+.024*analytic,r.y);
        vec3 skyLight=mix(vec3(.036,.145,.337),vec3(.42,.53,.68),exp(-3.*max(r.y,0.)));
        skyLight=mix(skyLight,vec3(.74,.74,.73),veilCloud*.5);
        vec3 haze=mix(vec3(.075,.118,.152),skyLight,aboveHills*(1.-.14*analytic));
        haze=mix(haze,vec3(.271,.35,.401)-.109*bayRain,bayCloud*.78);
        float sunlight=1.-smoothstep(.08,.94,bayCloud);
        float dark=night*(2.-night);
        float dusk=4.*night*(1.-night)*(1.-day*.75)*sunlight*(1.-sunset);
        vec3 solar=mix(mix(vec3(1.,.7,.4),vec3(1.,.93,.81),day),vec3(1.,.36,.112),dusk);
        vec3 warmth = mix(solar,vec3(.58,.76,1.),smoothstep(.49,.99,night))*sunlight;
        haze=mix(haze,vec3(.56,.294,.194),.51*dusk);
        haze += .24*warmth*pow(towardSun,10.)*aboveHills;
        // Moonlight follows the shared sky direction. The low marine layer
        // returns a trace of sodium light over the eastern waterfront.
        vec3 nightSky=mix(vec3(.004,.011,.026),vec3(.044,.075,.137),exp(-4.*max(0.,r.y)));
        nightSky+=vec3(.064,.028,.013)*smoothstep(.18,.86,r.x)*exp(-5.*abs(r.y));
        nightSky=mix(nightSky,vec3(.046,.059,.085),.64*bayCloud+.19*veilCloud);
        nightSky+=.081*warmth*pow(towardSun,17.);
        haze=mix(haze,mix(vec3(.006,.013,.024),nightSky,aboveHills),dark);
        blue=mix(blue,vec3(.002,.013,.022)*(.76+.52*swell.y),dark);
        float twilight=sunset*(1.-.9*bayCloud)*(1.-.85*bayMist);
        vec3 horizonLight=vec3(0.);
        if(twilight>0.){
          // Beyond the pier the reflected low sky loses some brightness
          // to the marine layer. Keep the silver crests distinct from it.
          horizonLight=coastalLight(along)*(1.-.16*smoothstep(160.,520.,distanceToEye));
          vec3 highSky=mix(vec3(.098,.114,.241),vec3(.238,.157,.266),veilCloud);
          highSky+=dawn*vec3(.024,.044,.094);
          vec3 lowSky=mix(horizonLight,highSky,smoothstep(.07,.59,r.y));
          vec3 land=vec3(.024,.032,.067)+horizonLight*.086;
          haze=mix(haze,mix(land,lowSky,aboveHills*(1.-.16*veilCloud)),twilight);
          vec3 deep=mix(vec3(.014,.04,.069),vec3(.018,.056,.095),dawn);
          blue=mix(blue,deep*(.91+.47*swell.y),twilight);
        }

        // Shoreline reflections share the geometric camera with the actual
        // hulls. The projection remains valid on frames between captures.
        float strength=0.,coverage=0.;
        if(waterReflection>0.) {
          vec4 clip=waterProjection*vec4(world,1.);
          vec2 right=normalize(vec2(waterProjection[0][0],waterProjection[2][0]));
          vec2 plane=vec2(dot(right,tilt),dot(vec2(right.y,-right.x),tilt));
          vec2 lookup=.5+.5*clip.xy/max(clip.w,.01);
          lookup+=vec2(.117,.293)*plane*mix(.33,1.,smoothstep(1.,28.,distanceToEye));
          vec2 margin=min(lookup,1.-lookup);
          strength=waterReflection*smoothstep(0.,.052,min(margin.x,margin.y))*step(.01,clip.w);
          // The mirror clears to transparent black. Filtered RGB therefore
          // already carries coverage at roof edges and between the masts.
          vec2 texel=lookup*vec2(textureSize(waterImage,0));
          float blur=max(length(dFdx(texel)),length(dFdy(texel)));
          vec4 image=textureLod(waterImage,lookup,min(2.35,log2(1.+.63*blur+23.*roughness)));
          coverage=image.a*strength;
          haze=haze*(1.-coverage)+image.rgb*strength*vec3(.81,.895,.95);
        }
        vec3 color=mix(blue,haze,fresnel);
        // Intersect a rippled reflection ray with a silhouette of the span.
        float approach=dot(r.xz,bridgeNormal);
        float t = dot((bridgeCenter-world).xz,bridgeNormal) / min(-.01,approach);
        vec3 span=world-bridgeCenter+r*t;
        vec2 uv = vec2(dot(span.xz,vec2(bridgeNormal.y,-bridgeNormal.x)),span.y)/bridgeScale.xy;
        if(strength<1. && t>0. && approach<0. && abs(uv.x)<640. && uv.y>0.) {
          float spread=min(28.,.86*t*roughness);
          float tower=spanLine(abs(abs(uv.x)-160.),11.,.45*spread)*(1.-smoothstep(155.,180.,uv.y))*smoothstep(0.,15.,uv.y);
          float road=spanLine(abs(uv.y-40.),6.,spread);
          float x = abs(uv.x);
          float sag = x<160. ? 56.+112.*pow(x/160.,2.) : 48.+120.*pow(max(0.,(370.-x)/210.),2.);
          float cable=spanLine(abs(uv.y-sag),2.,spread)*step(x,370.);
          vec3 steel=mix(vec3(.207,.054,.031),vec3(.065,.011,.006),night);
          steel+=vec3(.23,.059,.027)*max(0.,dot(sun.xz,bridgeNormal))*twilight*dawn;
          float spanMask=max(max(tower,road),cable)*(1.-strength)*(1.-smoothstep(.04,.57,bayMist));
          color=mix(color,steel,spanMask*.81*fresnel);
          coverage+=spanMask;
        }
        // Fine crests flash as they pass through the broad sun path, even
        // beyond the range at which individual short waves can be resolved.
        vec2 facets = textureLod(waves,p*vec2(.062,.023)+clock*vec2(.011,.027)+swell*.063,lod+log2(.032)).rg-.502;
        float glint=smoothstep(.157,.502,abs(facets.x+.43*facets.y+.28*ripple.y));
        float path=pow(max(along,0.),8.);
        // Measure reflection error in the meridian of the sun and across
        // it. At grazing angles the same slope spreads the reflection much
        // farther vertically than sideways, making a long, thin sun path.
        vec2 delta=vec2(dot(heading,r.xz)*sun.y-r.y*horizontal,
                        dot(vec2(-heading.y,heading.x),r.xz));
        vec2 gx=dFdx(delta),gy=dFdy(delta);
        vec2 disc=mix(vec2(.00118,.00098),vec2(.00069,.00023),sunset);
        vec2 width=disc+2.2*variance*vec2(1.,max(.048,facing*facing));
        // Integrate the moving footprint as a box filter (variance 1/12).
        // Broaden unresolved crests and reduce their peak by the same area.
        width+=min(vec2(.012,.004),(gx*gx+gy*gy)/12.);
        float gloss=sqrt((disc.x*disc.y)/(width.x*width.y));
        float error=dot(delta*delta,1./width);
        float core=exp2(-.72135*error)*gloss*smoothstep(.45,.85,towardSun);
        float halo=pow(towardSun,86.)*mix(.151,.057,night);
        float sparkle=mix(.014,.002,night)+mix(.34*(1.-day)*path,.16*path*path*path,night);
        vec3 edgeLight=mix(warmth,mix(vec3(1.,.412,.144),vec3(1.,.556,.352),dawn)*sunlight,sunset);
        vec3 crestLight=mix(warmth,mix(vec3(1.,.816,.539),vec3(1.,.886,.712),dawn)*sunlight,sunset);
        float reflected=core*mix(2.31,.88,night)*(1.+sunset*(.34+.54*glint));
        float glitter=halo+glint*glint*sparkle;
        if(sunset>0.){
          float trail=exp2(-.133*error)*smoothstep(.52,.9,towardSun);
          glitter+=sunset*trail*(.086+.47*glint);
        }
        // Match the two disc exposures in the sky. During blue hour the
        // shared direction moves between bodies with no visible glint.
        float moon=night*smoothstep(.71,.951,night);
        vec3 glints=(crestLight*reflected+edgeLight*glitter)*(1.-smoothstep(.39,.64,night));
        glints+=vec3(.58,.76,1.)*sunlight*(reflected+glitter)*moon*moon;
        color+=glints*(1.-.76*coverage);
        color += vec3(.102,.142,.15)*(1.-.84*night)*smoothstep(.4,.62,ripple.y+.32*chop.x);

        // Tide wash along the seawall and beneath the boardwalk.
        float shore = max(abs(p.x),abs(p.y))-300.;
        float pier = max(abs(p.x)-8.,abs(p.y+335.)-35.);
        float edge = min(shore,pier)+.4*ripple.y+.21*swell.x;
        color *= mix(.41,1.,smoothstep(-.38,2.6,edge));
        // Wash gathers around each pair of outer pilings. Leave the gaps
        // sheltered instead of outlining the entire deck with white water.
        if(edge<2.6){
          float pair=clamp(round((-302.5-p.y)/14.85),0.,4.);
          vec2 delta=vec2(abs(p.x)-8.54,abs(p.y+302.5+14.85*pair)-.27);
          float wash=min(shore,length(delta)-.26)+.22*ripple.y+.09*chop.x;
          float foam=(1.-smoothstep(.03,.61,abs(wash)))*smoothstep(-.19,.29,chop.y+.5*ripple.x);
          color+=vec3(.26,.36,.374)*(1.-.9*night)*foam*(1.-smoothstep(.18,1.,max(length(dx),length(dy))));
        }
        // A low horizontal sightline passes through less mist over the water
        // than the stock scene fog assumes. Preserve the channel's blue.
        float veil = .16*smoothstep(90.,510.,distanceToEye)+.84*smoothstep(180.,1540.,distanceToEye);
        vec3 distant=mix(vec3(.43,.55,.66),vec3(.54,.67,.79),day);
        distant=mix(distant,vec3(.035,.055,.096),dark);
        veil+=.19*morningBank(world,distanceToEye)*(1.-veil);
        color=mix(color,mix(distant,horizonLight*.58,twilight),veil);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${weatherFog('world.y')}
        gl_FragColor.rgb=throughHyde(gl_FragColor.rgb,world-cameraPosition);
      }`
  })
  const water = new T.Mesh(new T.PlaneGeometry(3600,3600),material)
  water.name = 'Bay water'
  water.position.y = waterLevel
  water.rotation.x = -Math.PI / 2
  water.renderOrder = 1
  return water
}

// Thin moving banks roll through the bridge deck and dissolve below the
// headlands. World coordinates keep the wisps anchored during camera pans.
function marineHaze(scene, options, kind) {
  const material = new T.MeshLambertMaterial(options)
  const {cloudField, skyClock} = scene.userData
  if (!cloudField) return material
  if (kind) material.defines = {[kind]:1}
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,marineWeather(scene))
    shader.uniforms.marineField = {value:cloudField}
    shader.uniforms.marineTime = skyClock
    shader.uniforms.marineNoon = dayFactor(scene)
    shader.uniforms.cycleMix = cycleMix
    if(kind==='BRIDGE'){
      shader.vertexShader='varying vec3 steel;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        steel=(instanceMatrix*vec4(position,1.)).xyz;
      `)
    }
    if(kind==='BAYSIDE'){
      // The tower boxes are axis-aligned. Keep the entire face in metres
      // so reveals and panel joints can terminate exactly at its corners.
      shader.vertexShader='varying vec4 bayFace;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        bayFace=vec4(0.);
        #ifdef USE_INSTANCING
          vec3 site=instanceMatrix[3].xyz;
          if(site.x>355. && abs(site.z)<320. && site.y>3.){
            vec2 span=vec2(abs(normal.x)>.5 ? instanceMatrix[2].z : instanceMatrix[0].x,instanceMatrix[1].y);
            bayFace=vec4(vec2(abs(normal.x)>.5 ? position.z : position.x,position.y)+.5,span);
            if(abs(normal.y)>.5)bayFace.w=-1.; // Unlit top and bottom of each ribbon.
          }
        #endif
      `)
    }
    shader.fragmentShader = `
      uniform sampler2D marineField;
      uniform float marineTime,marineNoon,bayCloud,bayRain,bayWet,night,cycleMix;
      uniform vec3 sun;
      ${coastalTwilight}
      #ifdef BRIDGE
        varying vec3 steel;
      #endif
      #ifdef BAYSIDE
        varying vec4 bayFace;
      #endif
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 coast = cameraPosition - vViewPosition * mat3(viewMatrix);
      float rangeToCoast = length(vViewPosition);
      #ifdef GLAZED
        // Floor bands and mullions on the curved glass. Filter the grid
        // into a single tone when it becomes smaller than a pixel.
        vec2 pane=vec2(atan(coast.z-100.,coast.x-480.)*8.91268,coast.y/4.14);
        vec2 edge=abs(fract(pane)-.5);
        vec2 aa=clamp(fwidth(pane),.01,.65);
        vec2 frame=smoothstep(vec2(.445,.368)-aa,vec2(.445,.368)+aa,edge);
        float tint=.5+.5*sin(7.*floor(pane.x)+2.*floor(pane.y));
        vec3 glazing=vec3(.092,.153,.193)+.084*tint;
        glazing+=.134*smoothstep(.28,.96,abs(normal.x));
        vec3 glassRay=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        float alignment=dot(glassRay,sun);
        glazing=mix(glazing,.64*coastalLight(alignment),cycleMix*sunset*(1.-bayCloud));
        float lit=smoothstep(.68,.79,tint);
        glazing=mix(glazing,vec3(.009,.019,.031)+lit*vec3(.64,.36,.143),night);
        outgoingLight=mix(glazing,outgoingLight*.61,max(frame.x,frame.y));
      #endif
      #ifdef BAYSIDE
        bool windowBand=diffuseColor.b>1.54*diffuseColor.r;
        vec2 extent=bayFace.zw;
        vec2 metric=bayFace.xy*extent;
        vec2 footprint=max(fwidth(metric),vec2(.015));
        if(extent.y>0.){
          vec3 axis=normalize(vNormal*mat3(viewMatrix));
          float sunAcross=dot(sun.xz,abs(axis.zx));
          float sunFace=max(0.,dot(sun,axis));
          float beam=smoothstep(.02,.33,sunFace)*(1.-bayCloud)*(1.-night);
          float courtyard=smoothstep(4.,74.,coast.y);
          float closeUp=1.-smoothstep(.19,.73,max(footprint.x,footprint.y));
          float lateral=dot(coast.xz,abs(axis.zx));
          float above=extent.y-metric.y;
          // At normal incidence neither jamb casts a lateral shadow.
          // Shrink the old shadow before the opposite edge takes over.
          float oblique=smoothstep(0.,.11,abs(sunAcross));
          float flank=sunAcross>0. ? extent.x-metric.x : metric.x;
          float corner=min(metric.x,extent.x-metric.x);
          float shadow=oblique*(1.-smoothstep(.0,.94,flank));
          outgoingLight*=.47+.44*courtyard;
          if(windowBand){
            // Fit complete bays between piers. Meter-wide panels of glass
            // pick up a continuous reflection across several office suites.
            float module=extent.y<2.6 ? 2.17 : extent.y<3.1 ? 1.77 : extent.y<3.3 ? 2.31 : 1.68;
            float count=max(1.,floor(extent.x/module+.5));
            float pane=bayFace.x*count;
            float x=fract(pane);
            float px=footprint.x*count/extent.x;
            float visibility=1.-smoothstep(.16,.64,px);
            float floorId=floor(coast.y/4.5);
            float suite=floor(pane/3.)+floorId*23.+floor((coast.x+coast.z-metric.x)/17.)*71.;
            // No temporal seed. Suites share occupancy but individual
            // blinds stop at different heights.
            float id=fract(sin(suite*.879)*117.39);
            float blind=fract(sin(floor(pane)*5.71+floorId*8.917)*235.37);
            float shade=step(.43,blind)*(1.-smoothstep(.0,footprint.y,above-2.75*(blind-.4)));
            float jamb=min(x,1.-x);
            float bar=smoothstep(.034-px*.54,.034+px*.54,jamb);
            float rail=abs(above-.55);
            float frame=bar*smoothstep(.052-.54*footprint.y,.052+.54*footprint.y,rail);
            float reveal=smoothstep(.03,.41,above)*smoothstep(.02,.21,metric.y);
            float inset=smoothstep(.0,.26,(sunAcross>0.?1.-x:x)*module);
            float glass=mix(.84,frame*reveal*(1.-.32*oblique*(1.-inset)),visibility);

            // Reflect a band of opposing rooftops below the sky. Attaching
            // the projection to the street leaves parallax as the eye moves.
            vec3 ray=reflect((coast-cameraPosition)/max(.1,rangeToCoast),axis);
            float facing=max(.28,dot(ray,axis));
            float reach=(coast.x<404. ? 85. : 38.)/facing;
            float aim=dot(ray.xz,abs(axis.zx));
            vec2 opposite=vec2(lateral,coast.y)+reach*vec2(aim,ray.y);
            float block=opposite.x*.054;
            vec2 roof=fract(sin(4.817*(floor(block)+vec2(0.,1.)))*33.84);
            float ridge=16.+21.*mix(roof.x,roof.y,smoothstep(.93,1.,fract(block)));
            float skyline=smoothstep(ridge-2.,ridge+2.,opposite.y+(blind-.5)*3.*visibility);
            float alignment=dot(ray,sun);
            vec3 sky=mix(vec3(.163,.263,.375),vec3(.319,.419,.534),smoothstep(-.08,.12,ray.y));
            sky=mix(sky,coastalLight(alignment),sunset);
            sky=mix(sky,vec3(.16,.21,.25),bayCloud);
            vec3 reflected=mix(vec3(.055,.082,.113),sky,.13+.79*skyline);
            reflected+=vec3(1.,.69,.33)*smoothstep(.922,1.,alignment)*beam;
            reflected*=mix(.27,.79,courtyard)*(.85+.38*(1.-facing));
            vec3 glazing=outgoingLight*.42+reflected*(1.-night);
            glazing*=1.+visibility*(.43*(id-.5)+.15*(blind-.5));
            glazing+=vec3(.16,.132,.099)*shade*visibility*(.39+.61*beam)*(1.-night);
            glazing*=1.-.37*shadow*beam;
            vec3 trim=mix(vec3(.024,.027,.029),vec3(.19,.167,.139),bar*beam);
            outgoingLight=mix(trim*(1.-.92*night),glazing,glass);
            float occupancy=step(.57,id)*(.41+.59*blind)*(1.-.43*shade)*glass;
            // At dusk the back of each suite falls into shadow below its
            // ceiling fixtures. Low partitions sit behind the outer glass.
            float insetX=abs(fract(pane+.34*aim/facing)-.5);
            float desk=(1.-smoothstep(.20,.32+px,insetX))*(1.-smoothstep(.52,.86+footprint.y,metric.y));
            occupancy*=.69+.47*smoothstep(.19,1.91,metric.y)-.48*desk;
            vec3 lamps=mix(vec3(.79,.399,.157),vec3(.41,.49,.59),step(.88,id));
            outgoingLight+=mix(vec3(.154,.104,.066),lamps*occupancy,visibility)*(.041+night*.92);
            outgoingLight+=vec3(.006,.012,.021)*night*glass*skyline;
          }else{
            // Dressed stone and precast panels. Recessed bed joints, a
            // narrow sunlit arris, and weather streaks beneath the coping.
            vec2 panel=vec2(metric.x,coast.y)/vec2(2.34,1.5);
            vec2 mortar=abs(fract(panel+.5)-.5)*vec2(2.34,1.5);
            vec2 joint=1.-smoothstep(vec2(.012),vec2(.04)+footprint*.62,mortar);
            float fleck=texture2D(marineField,vec2(lateral*.098,coast.y*.024)).r;
            float grain=texture2D(marineField,vec2(lateral,coast.y)*.32).r;
            float stone=fract(sin(dot(floor(panel),vec2(5.72,8.13)))*87.39);
            float lip=1.-smoothstep(.04,.42,above);
            float arris=1.-smoothstep(.03,.19,corner);
            float seam=max(joint.x*step(2.5,extent.x),joint.y);
            float relief=1.+closeUp*(.51*(fleck-.5)+.56*(grain-.5)+.117*(stone-.5)-.23*seam+.22*arris);
            float returnShade=1.-smoothstep(.0,.5,metric.y);
            outgoingLight*=relief*(1.-.32*returnShade+.29*lip*beam);
            float limestone=smoothstep(.46,.77,diffuseColor.r);
            outgoingLight*=1.+vec3(.097,.01,-.108)*limestone*beam;
            outgoingLight*=1.-.33*beam*shadow;
          }
        }else if(extent.y==0. && windowBand && coast.y>3.){
          // Cottage and shed windows retain their original scale and light.
          vec2 pane=vec2((coast.x+coast.z)/2.79,coast.y/4.5);
          vec2 pixel=clamp(fwidth(pane),.006,.74);
          float id=fract(sin(dot(floor(pane),vec2(7.61,13.447)))*569.721);
          float paneWidth=1.-smoothstep(.401-pixel.x*.56,.469+pixel.x*.56,abs(fract(pane.x)-.5));
          float illuminated=mix(.42,step(.57,id)*paneWidth,1.-smoothstep(.26,.72,max(pixel.x,pixel.y)));
          vec3 windowTint=mix(vec3(.66,.326,.107),vec3(.37,.46,.56),step(.854,id));
          outgoingLight+=windowTint*(.038+night*.83)*illuminated;
        }
      #endif
      #ifdef BRIDGE
        float tower=1.-smoothstep(4.,9.,abs(abs(steel.x)-160.));
        float deck=1.-smoothstep(1.,17.,abs(steel.y-46.));
        // Broad grazers at the stepped joints light up the ribbed steel.
        float ribs=fract((steel.y-7.)/33.);
        float flood=tower*(.18+.64*(1.-ribs)*(1.-ribs));
        // Reflected warmth follows the paint value on each flange. Keep
        // the recessed webs and the underside of the road in shade.
        float litSteel=smoothstep(.062,.237,diffuseColor.r-diffuseColor.g);
        litSteel*=min(1.13,.24+1.27*diffuseColor.r);
        vec3 orange=vec3(1.,.146,.046);
        // The east-facing ribs clear the fog first. Light the flange that
        // faces the moving sun while preserving the underside of the road.
        float incidence=max(0.,dot(normal*mat3(viewMatrix),sun));
        float direct=mix(1.,.53+1.48*incidence,cycleMix);
        vec3 enamel=mix(orange,vec3(1.,.265,.112),dawn*sunset);
        outgoingLight+=enamel*(.041+.086*tower+.018*deck)*litSteel*direct*(1.-night)*(1.-.72*bayCloud);
        outgoingLight+=night*(orange*(flood+.12*deck+.058)*litSteel+
          vec3(.22,.091,.03)*deck*(.48+.52*cos(steel.x*.19635)));
      #endif
      #ifdef HEADLANDS
        // Stagger warm grass and wooded gullies over the lit contours.
        // Keep the striation grain fine enough to survive a low viewing angle.
        // Project in the direction of the rise. A north-facing hillside
        // and the slope across the opposite inlet climb in opposite Z.
        float south=smoothstep(280.,410.,coast.z);
        float west=smoothstep(350.,414.,-coast.x)*smoothstep(-495.,-372.,coast.z);
        vec2 rise=mix(vec2(-.31,-.69),vec2(-.13,.82),south);
        rise=mix(rise,vec2(-.82,.175),west*(1.-south));
        vec2 slope=coast.xz+rise*coast.y;
        float brush=texture2D(marineField,slope*.0037).r;
        float grain=texture2D(marineField,slope*.022).r;
        // The patch boundary meanders down each spur. Small outcrops
        // follow the steepest faces rather than running across the ridge.
        vec3 slopeNormal=normalize(vNormal*mat3(viewMatrix));
        vec2 warped=slope+vec2(brush,grain)*9.;
        float crown=texture2D(marineField,warped*.063).r;
        float scrub=smoothstep(.41,.62,brush+.65*(grain-.5)+.57*(crown-.5));
        float stone=smoothstep(.19,.5,1.-slopeNormal.y+.61*(grain-.45));
        vec3 canopy=mix(vec3(.39,.6,.63),vec3(1.32,1.22,.88),scrub);
        float exposure=mix(-slopeNormal.x-.25*slopeNormal.z,dot(slopeNormal,sun),cycleMix);
        float shaft=smoothstep(-.09,.58,exposure+.5*brush-.24);
        outgoingLight*=canopy*(.26+.89*grain+.69*crown);
        outgoingLight+=vec3(.107,.078,.027)*shaft*scrub*(1.-night)*(1.-bayCloud);
        // A finer canopy layer is resolvable from the three lookouts.
        // Fade the broad gold scrub into cool, broken eucalyptus stands.
        float nearRange=max(south,west);
        float shoots=texture2D(marineField,warped*.283).r;
        float grove=smoothstep(.355,.581,.64*grain+.48*crown+.47*(shoots-.66));
        vec3 understory=mix(vec3(.47,.685,.836),vec3(.944,.984,.973),grove);
        outgoingLight*=mix(vec3(1.),understory*(.47+1.09*shoots),nearRange);
        outgoingLight+=nearRange*vec3(.011,.017,.017)*(1.-night);
        vec3 stoneTone=vec3(.113,.095,.079)*(.19+1.44*crown+.74*shaft);
        // Preserve the pale, salt-weathered outcrops in the steep rock mix.
        stoneTone*=1.+2.5*smoothstep(.48,.86,diffuseColor.b);
        outgoingLight=mix(outgoingLight,stoneTone*(1.-.91*night),stone*.83);
        float moonSlope=mix(-slopeNormal.x,dot(slopeNormal.xz,sun.xz),cycleMix);
        float rim=smoothstep(.23,.83,slopeNormal.y+.55*moonSlope);
        float ridge=smoothstep(42.,130.,coast.y);
        outgoingLight+=vec3(.016,.027,.049)*ridge*(.34+1.26*crown)*rim*night;
        float tideline=1.-smoothstep(.4,6.,coast.y+10.*(brush-.5));
        outgoingLight=mix(outgoingLight,vec3(.092,.078,.067)*(.19+1.43*grain)*(1.-.91*night),tideline);
        float surf=1.-smoothstep(-.8,1.1,coast.y+.61*sin(marineTime*1.4+.47*coast.x));
        outgoingLight+=vec3(.32,.49,.56)*surf*smoothstep(.36,.65,crown)*(1.-.88*night);
        outgoingLight*=1.-.24*bayWet;
      #else
        // Warm bounce on the steel's shadow side keeps the red tower distinct.
        outgoingLight+=diffuseColor.rgb*.134*(1.-.64*bayCloud)*(1.-.91*night);
      #endif
      vec2 marineUV=vec2(coast.x+.39*coast.z+marineTime*1.06,coast.y*3.17+coast.z*.21)*.00093;
      float density=texture2D(marineField,marineUV).r;
      float streak=texture2D(marineField,marineUV*2.74+vec2(0.,.16)).r;
      float altitude=coast.y+39.*(.5-density)+16.*(.5-streak);
      float plume=1.-smoothstep(2.,42.,abs(altitude-23.));
      float bank=plume*smoothstep(.39,.71,density+.33*(streak-.5));
      float air=1.-exp(-max(0.,rangeToCoast-75.)*mix(.00039,.00036,marineNoon));
      vec3 scatter=mix(vec3(.362,.46,.59),vec3(.39,.54,.69),marineNoon);
      #ifdef HEADLANDS
        air*=mix(.82,1.31,smoothstep(425.,1050.,rangeToCoast));
        air+=.12*(1.-smoothstep(2.,57.,coast.y))+.21*smoothstep(920.,1120.,-coast.z);
        air+=.136*nearRange*smoothstep(655.,953.,max(-coast.x,coast.z));
        scatter=mix(scatter,vec3(.55,.615,.705),smoothstep(910.,1280.,-coast.z));
      #endif
      float dark=night*(2.-night);
      scatter=mix(scatter,vec3(.022,.046,.095),dark);
      float groundFog=(.036*plume+.21*bank)*smoothstep(165.,730.,rangeToCoast);
      vec3 veil=mix(vec3(.704,.717,.744),vec3(.057,.082,.143),dark);
      // Horizontal wisps skim the foot of the hills. Use the same wind
      // field as the marine layer to keep their reflection in step.
      float daylight=(1.-dark)*(1.-bayCloud)*(1.-marineNoon)*(1.-sunset);
      float strand=1.-smoothstep(3.,24.,abs(altitude-14.-12.*streak));
      float curl=smoothstep(.24,.68,density+.26*(streak-.5));
      float wisp=daylight*strand*curl*smoothstep(245.,740.,rangeToCoast);
      #ifdef BRIDGE
        wisp*=.52;
      #endif
      groundFog+=.41*wisp;
      veil+=vec3(.235,.171,.111)*wisp;
      // The same directional haze colours the bridge, distant slopes and
      // their mirrored silhouettes. Cloud cover mutes the warm backlight.
      if(sunset>0.){
        float facingSun=dot(coast-cameraPosition,sun)/max(.01,rangeToCoast);
        vec3 glow=coastalLight(facingSun);
        float gold=sunset*(1.-.9*bayCloud)*(1.-.85*bayMist);
        scatter=mix(scatter,glow*.77,gold);
        // Dense ribbons collect under the deck before the inversion lifts.
        // The same wind field displaces them in the reflected view.
        groundFog+=morningBank(coast,rangeToCoast)*(.14+.34*strand*curl);
        glow+=dawn*vec3(.15,.114,.082)*strand;
        veil=mix(veil,glow,gold);
        #ifdef BRIDGE
          // Keep the span in front of the thicker bank over the hills.
          float separation=gold*smoothstep(300.,790.,rangeToCoast);
          air*=1.-.24*separation;
          groundFog*=1.-.15*separation;
        #endif
      }
      outgoingLight=mix(outgoingLight,scatter,min(.85,air));
      outgoingLight=mix(outgoingLight,veil,groundFog*mix(1.,.53,marineNoon));
      #include <opaque_fragment>
    `).replace('#include <fog_fragment>',weatherFog('coast.y'))
  }
  return material
}

export function bay(scene) {
  let seed = 870534708
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const boxes = [], up = new T.Vector3(0,1,0)
  function box(x,y,z,w,h,d,color,rotation = new T.Quaternion()) {
    boxes.push([new T.Matrix4().compose(new T.Vector3(x,y,z),rotation,new T.Vector3(w,h,d)),color])
  }
  function bar(a,b,width,color,depth=width) {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a))
    const center = new T.Vector3(...a).addScaledVector(v,.5)
    // Overlap by a few centimetres so bends don't show daylight through
    // the square-cut ends when seen against a bright sky.
    box(...center,width,v.length()+.11,depth,color,new T.Quaternion().setFromUnitVectors(up,v.normalize()))
  }

  // Oxide primer in the recesses, warmer enamel on the fins. All pieces
  // share one box draw, including the approaches and cable clamps.
  const red=0xcd4126,light=0xe9653d,rust=0x963222,dark=0x65271e
  const shadow=0x51211e,pierStone=0xa39785
  box(0,44,0,1280,2,25,0x494950)
  box(0,37,0,1280,1,26,shadow)
  for (const s of [-1,1]) {
    const x = s * 160
    // Dark tide mark, battered concrete base, pale coping and bearing pads.
    box(x,-1.61,0,35.8,5.4,57.8,0x5e5b55)
    box(x,3.69,0,35,5.21,57,pierStone)
    box(x,6.37,0,35.48,.86,57.48,0xd4bf9e)
    box(x,7.32,0,26,1.08,52,0x85796b)
    for (const [y,w,h] of [[18,15,6],[40,12,7],[72,11,5],[102,10,5],[132,9,5],[159,8,5]]) {
      const tier=Math.floor((y-7)/33)
      const half=19-tier*.82-(7.35-tier*.648)/2
      box(x,y,0,w*.54,h,2*half+.55,rust)
      box(x,y+h*.5,0,w*.63,.91,2*half+.84,light)
      box(x,y-h*.5,0,w*.64,1.06,2*half+.84,dark)
      // Short knees carry the sill into the tower legs.
      for(const side of [-1,1])bar([x,y-h/2-2.62,half*side],
        [x,y-h/2,(half-3.14)*side],w*.49,0xaf3722,1.61)
    }
    for(const side of [-1,1]) {
      box(x,8.4,side*19,11,1.17,11.2,0xbfaf99)
      box(x,9.44,side*19,9.21,1.32,9.47,dark)
      for(let i=0;i<5;i++) {
        const y=7+i*33, w=7.35-i*.648, z=side*(19-i*.82)
        box(x,y+16.5,z,w,33,w,[rust,0xad3723,0xb53a21,0xb94026,0xc04429][i])
        for (const f of [-1,1]) {
          for(const offset of f>0?[-.37,0,.37]:[-.37,.37])
            box(x+offset*w,y+16.5,z+f*w/2,offset===0?.84:1.05,33,.77,offset===0?red:light)
          for(const offset of [-.35,.35])
            box(x+f*w/2,y+16.5,z+offset*w,.81,33,.98,f<0?red:0xb5472c)
        }
        box(x,y+31.86,z,w+1.08,1.66,w+1.08,dark)
        box(x,y+32.89,z,w+1.21,.81,w+1.21,red)
      }
      // Saddle housing and the beacon's plinth.
      box(x,168,side*14,7.65,2.84,3.58,red)
      box(x,173,side*15.7,4.81,3,4.81,red)
      box(x,175,side*15.7,3.04,1.34,3.04,rust)
      box(x,176.61,side*15.7,1.76,2.19,1.76,0xffd38c)
    }
    // The two exposed approach bents have open bracing below the deck.
    // The next bent on either side is completely embedded in the hill.
    for(const station of [280,340]) {
      const p=s*station
      if(p< -300)continue
      box(p,1,0,10,10,25,pierStone)
      box(p,34.75,0,7.48,4.15,25.65,rust)
      box(p,32.78,0,7.8,1.03,26.1,dark)
      for(const side of [-1,1]){
        box(p,19.5,side*9.7,5.52,28,4.51,red)
        box(p,19.5,side*11.96,4.43,28,.48,rust)
        bar([p,6,side*9],[p,33,-side*9],2.34,rust,1.79)
      }
    }
    // Cable anchorages flank the traffic lanes, with the road passing
    // between the two sloping cheeks of each concrete block.
    box(s*363,20,0,33,45,32,pierStone)
    box(s*363,42.83,0,33.21,1.36,32.8,0x65594e)
    box(s*363,44.06,0,33.56,1.39,33.11,0xc2b6a4)
    for(const side of [-1,1]){
      box(s*365,47.36,side*13.75,15,5.9,4.34,0x8c7e6e)
      bar([s*356.99,48.77,side*13.75],[s*372.31,51.05,side*13.75],1.89,0xc6b99f,4.72)
    }
    const z=s*13.44
    box(0,43.61,z,1280,3.14,1.95,red)
    box(0,45.35,z,1280,.68,2.13,light)
    box(0,42.02,z,1280,.76,2.21,shadow)
    box(0,37,z,1280,1.38,1.95,rust)
    // Both approaches disappear underground. The western hill rises
    // across the deck before the cable itself vanishes into the ridge.
    for(let i=-304;i<384;i+=8) {
      const upright=i%16===0
      bar([i,upright?37:43,z],[i+8,upright?43:37,z],.97,upright?red:rust,1.14)
      if(!upright && (s>0 || (i-8)%32===0))box(i,39.86,z,.93,5.91,1.19,dark)
    }
    for(let i=-368;i<368;i+=8){
      const h=cableHeight(i)
      bar([i,h,s*14],[i+8,cableHeight(i+8),s*14],1.91,red,1.73)
      if(Math.abs(i)<=344 && Math.abs(i)!==160){
        // A slightly wider, muted section keeps a stable silhouette at
        // subpixel sizes without changing cable station or sag.
        box(i,(44+h)/2,s*14,.94,h-44,.74,s>0?0xae4631:0x773326)
        if(i%32===0)box(i,h+.19,s*14,1.64,2.57,2.08,rust)
      }
    }
    for(let i=-384;i<=384;i+=32){
      box(i,49.49,s*12,.76,10.75,.76,dark)
      box(i,54.65,s*11.74,1.04,.85,2.11,light)
    }
  }

  const bridgeParts = boxes.length

  // Downtown peninsula. Stagger parapets and façades to break up the horizon.
  box(595,0,0,490,5,650,0xb6a992)
  peninsula(box,random)
  const concrete=0xe4dac7
  for(let i=0;i<52;i++) {
    const w=47-i*.88
    box(429,3+i*4,-150,w,4,w,concrete)
    if(i<41) box(429,3+i*4,-150,w+.4,1.5,w+.4,0x6a7377)
  }
  for(const side of [-1,1]) box(429,117,-150+side*14,8,59,8,concrete)
  box(429,213,-150,1,12,1,concrete)
  // Rounded glass tower
  const tower = new T.Mesh(new T.CylinderGeometry(15,24,219,24), marineHaze(scene,{color:0x7999ac},'GLAZED'))
  tower.position.set(480,110,100)
  scene.add(tower)
  const crown = new T.Mesh(new T.CylinderGeometry(13,15,16,24),marineHaze(scene,{color:0xb1c6ce}))
  crown.position.set(480,227,100)
  scene.add(crown)

  const waves=windRipples()
  harbor(scene,random,waves)
  scene.add(ocean(scene,waves))
  const bridge = batch(boxes.slice(0,bridgeParts),marineHaze(scene,{vertexColors:true},'BRIDGE'))
  // Relief on all members, stored just once on the shared 24-vertex box.
  // Shade the steel returns below the flange and catch light on the top
  // shoulder. Leave the night grazers and the moving sky to the material.
  const {position,normal}=bridge.geometry.attributes
  const finish=[]
  for(let i=0;i<position.count;i++){
    const x=normal.getX(i),y=normal.getY(i)
    const value=y>0?1.16:y<0?.39:
      .93-.19*Math.max(x,0)+.19*position.getY(i)-.14*position.getX(i)
    finish.push(value,.94*value+.06,.84*value+.16)
  }
  bridge.geometry.setAttribute('color',new T.Float32BufferAttribute(finish,3))
  bridge.name = 'Suspension bridge'
  bridge.position.copy(bridgeCenter)
  bridge.scale.copy(bridgeScale)
  bridge.rotation.y=bridgeYaw
  const lights=bayLights(scene,waves,bridge)
  const land = new T.Mesh(headlands(box,lights.windowLight),marineHaze(scene,{vertexColors:true,side:T.DoubleSide},'HEADLANDS'))
  land.name='Bay headlands'
  scene.add(land)
  // Projecting waterfront sheds step down from the office blocks to the
  // tide. Both exposed faces have a battered timber sea wall at their foot.
  box(550,.3,-326,456,5,65,0x4e4b42)
  box(550,3,-325,456,1,65,0xbaa78e)
  box(342,.1,-4,39,5,647,0x5a5046)
  box(342,2.8,-4,39,1.2,647,0xb9ae96)
  for(let i=0;i<27;i++){
    const west=i<15
    const x=west?341:364+(i-15)*36, z=west?-308+i*42:-337
    const w=west?20:28, d=west?31:21, h=7+random()*7
    const paint=[0xab6242,0xe2cfb2,0x829797,0xb1ada0][i%4]
    box(x,3+h/2,z,w,h,d,paint)
    box(x,3+h,z,w+1.2,.7,d+1.2,0x44494a)
    box(x,4+h,z,w*.74,1.8,d*.78,0x666763)
    if(i%3===0)box(x,6+h,z,2.6,5,2.6,0x804836)
    for(const k of [-1,0,1]){
      box(x-w/2,2+h,z+k*7,.34,1.9,4.8,0x293543)
      box(x+k*6,2+h,z-d/2,4.5,1.9,.34,0x293543)
    }
  }
  for(let x=324;x<778;x+=6)box(x,1,-359,1.5,6,1.4,0x35291e)
  for(let z=-355;z<319;z+=6)box(322,1,z,1.4,6,1.5,0x35291e)
  for(const x of [338,417,512,553]){
    box(x,2.1,-369,16,1.5,26,0x5e5447)
    for(let j=0;j<4;j++)for(const side of [-1,1])
      box(x+7*side,.1,-361-6*j,1.5,5.3,1.5,0x292825)
  }
  function batch(parts,material) {
    const structures = new T.InstancedMesh(new T.BoxGeometry(),material,parts.length)
    parts.forEach(([matrix,color],index)=>{
      structures.setMatrixAt(index,matrix)
      structures.setColorAt(index,new T.Color(color))
    })
    scene.add(structures)
    return structures
  }
  const coast=boxes.slice(bridgeParts)
  const waterfront=batch(coast,marineHaze(scene,{},'BAYSIDE'))
  waterfront.name='Bayside buildings'
  // Roof edges, chimney pots and sashes are subpixel in the water.
  waterfront.userData.baySilhouette=coast.filter(([m])=>m.elements[5]>=4&&m.elements[0]>=3)
  lights.install()
}
