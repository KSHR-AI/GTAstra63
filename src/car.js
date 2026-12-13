import * as T from 'three'
import { night } from './daylight.js'
import { staticView } from './visibility.js'
import { exteriorPaint } from './vehicle-directory.js'
import { roadWear, tailOptics, headOptics, sportFinish, wheelInserts } from './coach-paint.js'
import { panelWear } from './panel-damage.js'
import { carWeather, lampControl, roadLamps, waterFilm } from './rain-car.js'
import { axle, bodywork, distantBody, doorFront, hinge, radius, seat, track, wheelGeometry } from './car-model.js'

// Six rows of five bits fit in a single integer per character. Traffic can
// therefore share both the body geometry and the shader without a texture or
// an extra draw per registration. The original coupe keeps its raised lettering.
const letters='BCDFGHJKLMNPRSTV'
const masks={
  0:[14,17,17,17,17,14], 1:[4,12,4,4,4,14], 2:[14,17,1,6,8,31],
  3:[30,1,6,1,17,14], 4:[2,6,10,18,31,2], 5:[31,16,30,1,17,14],
  6:[14,16,30,17,17,14], 7:[31,1,2,4,8,8], 8:[14,17,14,17,17,14], 9:[14,17,17,15,1,14],
  B:[30,17,30,17,17,30], C:[15,16,16,16,16,15], D:[30,17,17,17,17,30],
  F:[31,16,30,16,16,16], G:[15,16,16,23,17,14], H:[17,17,31,17,17,17],
  J:[7,2,2,2,18,12], K:[17,18,28,20,18,17], L:[16,16,16,16,16,31],
  M:[17,27,21,17,17,17], N:[17,25,21,19,17,17], P:[30,17,17,30,16,16],
  R:[30,17,17,30,18,17], S:[15,16,14,1,1,30], T:[31,4,4,4,4,4], V:[17,17,17,17,10,4]
}
function registration(id) {
  // A permutation of 16^3 * 1000 plates, stable across spawns and reloads.
  const n=(id*797399+617639)%(4096*1000)
  return letters[n&15]+letters[(n>>4)&15]+letters[(n>>8)&15]+String(n>>12).padStart(3,'0')
}

// The two opaque LODs have no separate window draw. Sample the same street
// panorama as the close material, filtered to the footprint of the panel.
// Both use the same finish tags so the highlights survive a level switch.
const fleetCabin=`
  // A soft ellipsoid per front headrest in the same position as the
  // upholstered bucket. The silhouettes move behind the glass as the
  // sight line swings from a side window to the windscreen.
  float headrest(vec3 origin,vec3 ray,float aa){
    vec3 offset=origin-ray*min(0.,dot(origin,ray));
    return 1.-smoothstep(1.-aa,1.+aa,dot(offset,offset));
  }
`
const fleetLighting=`
  vec3 eye=normalize(vViewPosition);
  float grazing=1.-clamp(dot(normal,eye),0.,1.);
  float edge=grazing*grazing;
  float pixel=clamp(length(fwidth(vPanel))*.57,.003,.18);
  bool pane=vFinish.z< -8.5 && vFinish.z> -9.5;
  bool wheel=vFinish.z< -9.5;
  bool metal=vFinish.y>.6;
  bool beam=vPanel.z< -1.98 && vFinish.z>.25 && diffuseColor.b>.18;
  vec2 spoke=vec2(abs(vPanel.z)-${axle},vPanel.y-${radius});
  float r=length(spoke);
  vec3 mirror=vec3(0.);
  if(fleetScale>0. && (pane || enamel || metal || wheel || beam)){
    vec3 direction=reflect(-eye,normal)*mat3(viewMatrix);
    float lod=clamp(log2(1.+pixel*82.+normalSpread*52.),1.75,5.1);
    mirror=textureLod(fleetSky,equirectUv(direction),lod).rgb*fleetScale;
    mirror*=mix(vec3(1.),vec3(.49,.62,.87),lampNight);
  }
  if(pane){
    // The tinted dashboard return fades up into a cooler reflected sky.
    // A little absorption at the pillars helps retain the A-post contour.
    #ifdef ASTRA_ESTATE
      float height=smoothstep(.948,1.53,vPanel.y);
    #else
      float height=smoothstep(.868,1.397,vPanel.y);
    #endif
    vec3 direction=normalize(vCabinRay);
    vec3 scale=vec3(5.8,9.7,11.);
    vec3 ray=normalize(direction*scale);
    vec3 origin=vPanel-vec3(0.,1.126,.426);
    float aa=min(1.,.28+pixel*8.);
    float seat=max(headrest((origin-vec3(.4,0.,0.))*scale,ray,aa),
                   headrest((origin+vec3(.4,0.,0.))*scale,ray,aa));
    float through=vPanel.y+1.17*direction.y;
    float open=smoothstep(.875,1.09,through)*(1.-smoothstep(1.24,1.46,through));
    float border=.58+.42*smoothstep(.0,.16,min(height,1.-height));
    vec3 cabin=outgoingLight*(.49+.46*height);
    cabin+=vec3(.102,.125,.149)*fleetScale*open;
    cabin=mix(cabin,vec3(.036,.026,.023)*fleetScale,seat*.88);
    outgoingLight=border*(cabin*(1.-edge)+mirror*(.145+.58*edge)*(.71+.4*height));
  }else if(enamel){
    float shade=.43+.57*smoothstep(.152,.634,vPanel.y);
    if(abs(vPanel.x)>.82 && r<.48)shade*=.19+.81*smoothstep(.34,.416,r);
    float coat=.103+.53*edge*edge;
    #ifdef ASTRA_WEATHER
      coat+=.055*max(carMist,carRain);
    #endif
    // Phong has no diffuse environment term. Put the cool sky bounce
    // back on the shaded flank and retain the metallic basecoat tint.
    vec3 bounce=diffuseColor.rgb*vec3(.145,.16,.18)*fleetScale;
    vec3 paintReturn=mirror*(coat+.144*diffuseColor.rgb);
    outgoingLight=((outgoingLight+bounce)*(.795-.21*edge)+paintReturn)*shade;
  }else if(wheel){
    // Resolve the bright rolled lip separately from the hub. Integrate the
    // holes between spokes towards their mean as they shrink below a pixel.
    #ifdef ASTRA_ESTATE
      float rimRadius=.198;
    #else
      float rimRadius=.221;
    #endif
    float rim=1.-smoothstep(rimRadius-pixel,rimRadius+pixel,r);
    float lip=1.-smoothstep(.0,.023+pixel,abs(r-rimRadius+.009));
    float spokes=cos(5.*atan(spoke.y,spoke.x+.00001));
    #ifdef ASTRA_COUPE
      spokes=1.-abs(spokes-.61)*2.9;
    #elif defined(ASTRA_ESTATE)
      spokes=1.-1.6*smoothstep(.095,.147,r);
    #else
      spokes=cos(5.*atan(spoke.y,spoke.x+.00001)+r*10.);
    #endif
    float blade=mix(smoothstep(.08,.62,spokes),.43,smoothstep(.021,.079,pixel));
    float face=max(blade,1.-smoothstep(.039,.078+pixel,r));
    float seal=(.12+.88*smoothstep(.0,.165,vPanel.y))*(1.-.65*smoothstep(.48,.71,vPanel.y));
    float roll=.97+.46*spoke.y;
    vec3 alloy=outgoingLight*(.057+.52*face)+mirror*(.083+.77*face);
    alloy+=lip*(.38*outgoingLight+.62*mirror)*(.026/(.026+pixel));
    vec3 rubber=outgoingLight*.036+mirror*.019;
    #ifdef ASTRA_ESTATE
      float whitewall=1.-smoothstep(.0,.016+pixel,abs(r-.263));
      rubber+=(outgoingLight+mirror)*whitewall*(.013/(.016+pixel));
    #endif
    outgoingLight=mix(rubber,alloy*roll*wheelTint,rim)*seal;
  }else if(beam){
    // Upper shade of the lens hood and a curved lower reflector. Retain
    // the actual dipped-beam intensity as the lights come on.
    #ifdef ASTRA_COUPE
      float aperture=.558;
    #else
      float aperture=.65;
    #endif
    float y=vPanel.y-aperture;
    float glint=1.-smoothstep(.009,.05+.44*pixel,abs(y+.021));
    outgoingLight*=1.-.52*(1.-lampPower)*smoothstep(.0,.062,y);
    outgoingLight+=mirror*(.23+glint);
    #ifdef ASTRA_COUPE
      float lens=length(vec2(abs(abs(vPanel.x)-.604)-.1,y));
      outgoingLight*=1.-.84*smoothstep(.063-.42*pixel,.086+.42*pixel,lens);
    #endif
  }else if(metal){
    outgoingLight=outgoingLight*.28+mirror*(.74+.52*edge);
    if(abs(vPanel.z)>2.09 && vPanel.y<.49){
      float roll=smoothstep(.301,.444,vPanel.y);
      outgoingLight*=.35+.91*roll;
    }
  }else if(stopLight){
    float y=abs(vPanel.y-.59);
    outgoingLight*=.76+.46*(1.-smoothstep(.01,.091,y));
  }
`

// Work in the spinning wheel's frame. The Y row of its instance matrix
// gives the normal of the road in this frame, even on a bank or at full
// lock. The axle already sits at the loaded radius above the road.
const tireShape=`
  vec3 up = vec3(instanceMatrix[0].y, instanceMatrix[1].y, instanceMatrix[2].y);
  vec3 tireOffset = vec3(0.);
  float r = length(position.yz);
  if (r > .231 && dot(position,up) < -.61*r) {
    vec3 radial = vec3(0.,position.yz/r);
    float y = dot(radial,up);
    // Use the crown at this angle as the stop for the entire section.
    // Clipping each vertex separately would fill in the drainage grooves.
    float rise = max(0.,${radius}*(1.+y));
    vec3 dRise = (${radius}/r)*(up-y*radial);
    float sink = tireSink[gl_InstanceID];
    float h = clamp(rise/.133,0.,1.);
    float sag = sink*(1.-h*h*(3.-2.*h));
    vec3 dSag = -sink*6.*h*(1.-h)/.133*dRise;
    // A smooth minimum gives a flat footprint with a round entry and exit.
    float t = clamp(.5+(rise-sag)/sink,0.,1.);
    float drop = mix(rise,sag,t)-.5*sink*t*(1.-t);
    vec3 dDrop = mix(dRise,dSag,t);

    // Anchor the bead on the rim. The belt follows the tread, while the
    // rubber between them bows out on both sides of the casing.
    float q = clamp((r-.231)/.103,0.,1.);
    float belt = q*q*(3.-2.*q);
    vec3 dBelt = 6.*q*(1.-q)/.103*radial;
    float bow = sign(position.x)*1.9*belt*(1.-belt);
    tireOffset = vec3(bow*sag,0.,0.)-up*(belt*drop);

    // Inverse transpose of the two displacements. Keep the shoulder
    // highlights on the flexed rubber as the tread rolls through the patch.
    #ifdef ASTRA_WHEEL
      vec3 dx = bow*dSag + sign(position.x)*1.9*sag*(1.-2.*belt)*dBelt;
      vec3 dy = belt*dDrop + drop*dBelt;
      objectNormal -= objectNormal.x*dx;
      objectNormal = normalize(objectNormal + dy*dot(up,objectNormal)/(1.-dot(up,dy)));
    #endif
  }
`

// Pack material properties into the mesh so the entire opaque body, including
// the cabin and lenses, needs one draw. Each car has its own paint and lamp
// uniforms while all the cars of each variant share geometry and programs.
function finish(color,brake,distant=false,plate,weather,lamps,sport=false) {
  const Material=distant?T.MeshPhongMaterial:T.MeshStandardMaterial
  const surface=new Material({vertexColors:true,side:T.DoubleSide})
  surface.shadowSide=T.BackSide
  if(distant)surface.shininess=63
  if(weather)surface.defines={...surface.defines,ASTRA_WEATHER:1}
  const pigment=new T.Color(color),wheelTint=new T.Color()
  surface.userData.refinish=(base,wheel)=>{pigment.setHex(base);wheelTint.setHex(wheel)}
  surface.onBeforeCompile=shader=>{
    if(weather)Object.assign(shader.uniforms,weather)
    if(distant)Object.assign(shader.uniforms,surface.userData.street??{fleetSky:{value:null},fleetScale:{value:0}})
    shader.uniforms.paint={value:pigment}
    shader.uniforms.sport={value:sport}
    shader.uniforms.wheelTint={value:wheelTint}
    shader.uniforms.brake=brake
    shader.uniforms.lampNight=night
    shader.uniforms.lampPower=lamps?.power||{value:0}
    shader.uniforms.lampRun=lamps?.run||{value:0}
    shader.uniforms.hazard=lamps?.hazard||{value:0}
    shader.uniforms.rightSignal=lamps?.signal||{value:0}
    shader.uniforms.registration={value:plate || new Int32Array(6)}
    const viewRay=distant || (surface.defines.ASTRA_COUPE && !surface.defines.ASTRA_WHEEL)
    const varying='varying vec3 vFinish; varying vec3 vPanel; varying float vClearance; uniform int registration[6];\n'+
      (viewRay?'varying vec3 vCabinRay;\n':'')
    const tire=surface.userData.tireSink
    if(tire)shader.uniforms.tireSink=tire
    shader.vertexShader=(tire?'uniform vec4 tireSink;\n':'')+'attribute vec3 finish; '+varying+
      shader.vertexShader.replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        ${tire?tireShape:''}
        #if defined(STANDARD) && !defined(ASTRA_WHEEL)
          // A few tenths of a degree of springback in the stamped panels.
          // Vary the slope in part space so highlights stay anchored when
          // a door swings out or the car rolls under cornering load.
          #ifndef ASTRA_GOLD
          if (finish.z == -1.) {
            vec3 crown = sin(position.zxy * vec3(5.3,6.1,8.) + position.yzx * vec3(2.,3.2,2.3));
            #ifdef ASTRA_COUPE
              // Keep a slightly bowed centre on the long door skins.
              float door = 1.-smoothstep(.08,.14,abs(position.x));
              if (position.y<.89) {
                objectNormal.z += door*.039*(position.z-.78);
                objectNormal.y += .043*sin(10.*position.y+1.8*position.z);
              }
            #endif
            objectNormal = normalize(objectNormal + crown * vec3(.011,.014,.008));
          }
          #endif
          #ifdef ASTRA_COUPE
            // Continue the curvature of the folded bumper across its broad
            // face so it reflects the horizon above the darker road return.
            if (finish.y>.9 && abs(position.z)>2.09 && position.y>.36 && position.y<.48) {
              float roll = clamp((position.y-.416)*3.1,-.14,.14);
              objectNormal.y += abs(objectNormal.z)*roll;
              objectNormal = normalize(objectNormal);
            }
          #endif
        #endif
      `).replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vFinish = finish;
        vPanel = position;
        vClearance = 1.;
        // Rigid vehicle frame. Keep parallax valid in rear-view cameras.
        ${viewRay?'vCabinRay=position-(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);':''}
        // Hide the cast BAY63 letters on other coupes behind the plate face.
        if (finish.z < -3.5 && finish.z > -4.5 && registration[0]!=0) transformed.z -= .015;
        #ifdef ASTRA_WHEEL
          transformed += tireOffset;
          vClearance = dot(up,transformed) + ${radius};
        #endif
      `)
    const rain=weather ? lampControl+(distant?'':waterFilm) : ''
    const fleet=distant?'uniform sampler2D fleetSky; uniform float fleetScale;\n'+fleetCabin:''
    const grain=distant?'':`
      // Hash each XY slice together. Adjacent cells share their corners,
      // even across the origin of the hinged panels.
      vec4 panelSlice(uvec4 h) {
        h = (h ^ (h >> 16u)) * 0x7feb352du;
        h = (h ^ (h >> 15u)) * 0x846ca68bu;
        return vec4(h) * (1. / 4294967296.);
      }
      float panelGrain(vec3 p) {
        vec3 f = smoothstep(vec3(0.),vec3(1.),fract(p));
        uvec3 cell = uvec3(ivec3(floor(p)));
        const uvec3 stride = uvec3(73856093u,19349663u,83492791u);
        uvec3 id = cell * stride;
        uvec4 xy = id.x + id.y + id.z + uvec4(0u,stride.x,stride.y,stride.x+stride.y);
        vec4 plane = mix(panelSlice(xy),panelSlice(xy+stride.z),f.z);
        vec2 row = mix(plane.xy,plane.zw,f.y);
        return mix(row.x,row.y,f.x);
      }
    `
    if(distant){
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_phong_fragment>',`
        #include <lights_phong_fragment>
        // Roll off concentrated sun highlights on narrow, curved panels
        // before the reflection footprint falls below one pixel.
        float normalSpread=length(fwidth(normal));
        if(enamel || vFinish.y>.6 || vFinish.z< -8.5){
          material.specularShininess=110./(1.+14.*normalSpread);
          material.specularColor=vec3(.026)+.038*diffuseColor.rgb;
        }
      `)
    }else{
      // Screen-space PCF rotation shows up as diagonal stripes over the
      // paint in close-ups. Use a fixed five-tap disk on the detailed cars.
      shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',
        T.ShaderChunk.shadowmap_pars_fragment.replace('interleavedGradientNoise( gl_FragCoord.xy ) * PI2','0.'))
    }
    shader.fragmentShader=fleet+rain+grain+'uniform bool sport; uniform vec3 paint, wheelTint; uniform float brake, lampPower, lampNight, lampRun, rightSignal, hazard;\n'+varying+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        bool enamel = vFinish.z < -.5 && vFinish.z > -1.5;
        if (enamel) {
          diffuseColor.rgb *= paint;
          #ifdef ASTRA_COUPE
            // Lift the secondary pigment in the metallic ground. Preserve
            // achromatic finishes and the same colour through LOD changes.
            float chroma = max(max(paint.r,paint.g),paint.b)-min(min(paint.r,paint.g),paint.b);
            diffuseColor.rgb *= 1.+.39*chroma*(1.-paint)*(1.-paint);
            ${sportFinish}
          #endif
        }
        bool stopLight = vFinish.z < -1.5 && vFinish.z > -3.5;
        float glow = stopLight ? .33 + 2.5 * brake : max(vFinish.z, 0.);
        bool lampPanel = abs(vPanel.z)>1.96;
        // Classify the clear lens before darkening its recessed facets.
        bool clearLens = vPanel.z< -1.96 && vFinish.z>.25 && diffuseColor.b>.18;
        #ifdef STANDARD
          // Reflect the lattice off-axis to avoid rows along the door.
          // Resolve the fine aluminium flecks only at macro distances,
          // then transition to broader variations in the pigment.
          float footprint = length(fwidth(vPanel));
          float fine = 1. - smoothstep(.005,.018,footprint);
          float grain = .5;
          if (fine > 0.) {
            vec3 panel = vPanel - dot(vPanel,vec3(2./3.));
            float detail = 1.-smoothstep(.0013,.0036,footprint);
            float fleck = 1.-smoothstep(.004,.011,footprint);
            if (fleck > 0.) grain = mix(.5,panelGrain(panel*101.),fleck);
            if (detail > 0.) grain = mix(grain,panelGrain(panel*328.),.82*detail);
          }
          float dirt = 0.;
          float occlusion = 1.;
          #ifdef ASTRA_WHEEL
            float r = length(vPanel.yz);
            if(r<.222) diffuseColor.rgb *= wheelTint;
            float angle = atan(vPanel.y,vPanel.z);
            // Block light under the arch, behind the spokes and down in
            // the contact patch. Apply this to specular highlights too.
            occlusion = mix(.28,1.,smoothstep(.002,.113,vClearance))
              * (1.-.71*smoothstep(.42,.69,vClearance))
              * mix(.32,1.,smoothstep(.065,.111,vPanel.x));
            if (r > .228) {
              // Herringbone grooves continue over the edge into the shoulder.
              float grooves = cos(64.*angle + 79.*abs(vPanel.x));
              float rubber = 1. + (.53*grain-.22)*fine;
              float tread = smoothstep(.292,.335,r);
              float fade = 1.-smoothstep(.009,.03,footprint);
              rubber *= 1. - .64*smoothstep(.61,.97,grooves)*tread*fade;
              float ridge = abs(r-.27);
              rubber += (.38*cos(461.*r)+.14*cos(103.*angle))*fade*(1.-smoothstep(.009,.03,ridge));
              diffuseColor.rgb *= rubber;
              diffuseColor.rgb += vec3(.042,.025,.013)*tread*(.21+grain*fine);
              #ifdef ASTRA_COUPE
                // Two raised bands in the shoulder mould, fine
                // radial ribs at the bead, and a dusty contact surface.
                float bead = 1.-smoothstep(.001,.004,abs(abs(r-.274)-.021));
                float ribs = .5+.5*cos(110.*angle);
                float block = smoothstep(-.45,-.27,cos(4.*angle));
                float band = 1.-smoothstep(.007,.011,abs(r-.274));
                float mould = .42*bead + band*block*(.54*ribs-.15);
                diffuseColor.rgb *= 1.+mould*fade;
                diffuseColor.rgb *= 1.-.47*tread*smoothstep(.32,.34,r);
                occlusion *= .61+.39*smoothstep(.01,.145,vClearance);
              #endif
            } else {
              dirt = .21*(1.-smoothstep(.072,.179,r)) + .06*grain*fine;
              #ifdef ASTRA_COUPE
                ${wheelInserts}
              #endif
            }
          #else
            if (enamel || vFinish.y > .6) {
              // Dirt collects behind the wheels and on the lower valance.
              // Use a second, coarser grain that survives at chase distance.
              // Feather the edges of each deposit on the bumper returns.
              vec2 field = mat2(.8,.6,-.6,.8) * (vPanel.xy+vPanel.z*vec2(.91,.23))*52.;
              vec3 flecks = fract(floor(field.xyx) * vec3(.103,.109,.097));
              flecks += dot(flecks,flecks.zxy+19.19);
              float speck = fract((flecks.x + flecks.z) * flecks.y);
              float coarse = 1.-smoothstep(.004,.014,footprint);
              float deposit = smoothstep(.79,.99,speck)*coarse;
              vec2 drop = fract(field)-.5+.31*(fract(flecks.xy)-.5);
              float spot = 1.-smoothstep(.001,.115,dot(drop,drop));
              deposit *= spot*(.37+.56*grain);
              speck = mix(.5,speck,spot);
              float low = 1. - smoothstep(.16,.61,vPanel.y);
              float streak = sin(dot(vPanel,vec3(5.2,7.9,2.5)));
              dirt = low*(.2 + .075*streak + deposit*.45) + .022*deposit;
              diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.22,.133,.069),dirt*.69);
              if (enamel) {
                float flake = (.14*grain-.07)*fine+.047*(speck-.5)*coarse;
                diffuseColor.rgb *= 1. + flake + .032*streak;
              }
              occlusion = mix(.49,1.,smoothstep(.17,.485,vPanel.y));
              #ifdef ASTRA_COUPE
                ${roadWear}
              #endif
            }
            #ifdef ASTRA_ESTATE
              // The grain follows each panel in local space, even while the
              // door is moving. Dark annual rings turn around an oval knot.
              if (vFinish.z < -5.5 && vFinish.z > -7.5) {
                vec2 board = vec2(vPanel.z,vPanel.y);
                if (vPanel.z>2.15) board.x = vPanel.x;
                if (vPanel.y>1.5) board.y = vPanel.x;
                if (vFinish.z< -6.5) board = board.yx;
                vec2 centre = vec2(.54,.593);
                vec2 delta = (board-centre)*vec2(.39,1.);
                float knot = exp(-dot(delta,delta)*143.);
                float bend = .008*sin(8.7*board.x+board.y*12.)
                  + .016*sin(3.4*board.x-board.y*23.) + knot*.034;
                float fibre = (board.y+bend)*285.;
                float rings = sin(fibre+.63*sin(fibre*.57));
                float pore = pow2(max(0.,rings));
                float visible = 1.-smoothstep(.005,.028,footprint);
                float tone = 1. + .105*sin(fibre*.28)*(1.-smoothstep(.029,.067,footprint)) - .24*knot;
                tone += visible*(.12-.39*pore+.12*cos(fibre*2.93)*fine);
                diffuseColor.rgb *= tone * (1.+.078*(grain-.5)*fine);
                dirt += .055*pore*visible;
              } else if (vFinish.z < -7.5) {
                float rub = .5+.5*sin(vPanel.x*43.+vPanel.z*26.);
                diffuseColor.rgb += vec3(.028,.017,.011)*rub*(.21+.79*grain*fine);
                occlusion *= .66+.34*smoothstep(.265,.431,vPanel.y);
              }
              if (vPanel.z>2.23 && vFinish.z>.25 && vPanel.y>.7) {
                float flute = cos(403.*vPanel.x)*cos(219.*vPanel.y);
                diffuseColor.rgb *= .65+.18*flute*fine;
              }
              if (vPanel.z < -2.25 && vFinish.z > .25) {
                float lens = cos(vPanel.x*406.)*cos(vPanel.y*173.);
                diffuseColor.rgb *= 1.+.33*lens*fine;
                glow *= 1.+.21*cos(vPanel.x*46.)+.26*lens*fine;
              }
            #endif
            if (vFinish.z < -4.5 && vFinish.z > -5.5 && registration[0]!=0) {
              vec2 text = (vPanel.xy - vec2(-.182,.552)) * vec2(6./.364,1./.111);
              if (text.x>=0. && text.x<6. && text.y>=0. && text.y<1.) {
                int column = int(fract(text.x)*6.);
                int row = int(text.y*6.);
                int bits = registration[int(text.x)];
                if (column<5 && ((bits >> (4-column+5*row)) & 1)!=0) diffuseColor.rgb *= vec3(.013,.028,.049);
              }
            }
            if (stopLight && vFinish.z < -2.5) {
              #ifdef ASTRA_ESTATE
              // Two red reflector bowls beneath the amber and reversing lamps.
              vec2 bulb = vec2(abs(vPanel.x)-.731,vPanel.y-(vPanel.y>.59 ? .649 : .544));
              float core = 1.-smoothstep(.008,.071,length(bulb*vec2(.83,1.53)));
              float prism = cos(482.*bulb.x)*cos(371.*bulb.y);
              glow = (.075+.57*core+brake*(1.6+1.2*core))*(1.+.43*prism*fine);
              diffuseColor.rgb *= vec3(.67+.33*core,.72+1.4*core,.55);
              occlusion *= .56+.44*core;
              #else
              // Segmented LED guides beneath the commuter optics.
              float segment = cos(425.*vPanel.x+206.*vPanel.z);
              float reflector = sin(51.*vPanel.y + 9.*abs(vPanel.x));
              glow += .24 + fine*(.19*segment + .09*grain) + .17*reflector;
              #endif
            } else if (stopLight) {
              #ifdef ASTRA_COUPE
                ${tailOptics}
              #else
                // Continuous reflector between the roadster's LED guides.
                float facet = cos(vPanel.x*286.)*cos(vPanel.y*371.);
                glow *= (.62+.33*facet*fine);
              #endif
            }
            #ifdef ASTRA_COUPE
              // The end-light cutoff crosses the outer edges of both
              // side markers. Light each lens as one piece at night.
              if (vFinish.z>.15 && vFinish.z<.4 && abs(abs(vPanel.z)-1.91)<.069) {
                lampPanel = true;
                vec2 lens = vec2(abs(vPanel.z)-1.91,vPanel.y-.57);
                vec2 uv = lens / vec2(.068,.019);
                float edge = smoothstep(.73,1.,max(abs(uv.x),abs(uv.y)));
                float bowl = 1.-smoothstep(.0,.88,dot(uv,uv));
                float ridge = 1.-smoothstep(.04,.28,abs(uv.y-.64));
                // Crossed prisms under the rolled upper edge of the glass.
                float facets = cos(lens.x*810.)*cos(lens.y*810.);
                float resolve = 1.-smoothstep(.003,.008,footprint);
                float value = .91+.35*bowl-.42*edge+.34*ridge+.31*resolve*facets;
                diffuseColor.rgb *= mix(vec3(1.),vec3(1.,1.52,1.8),bowl)*mix(1.,value,fine);
              }
              // Fresnel fluting and concentric rings inside the four
              // round sealed beams. Keep the amber indicators independent.
              if(vFinish.z>.6 && vPanel.z< -2.20) {
                ${headOptics}
              }
            #endif
          #endif
        #endif
        #ifdef ASTRA_WEATHER
          // Clear lenses only. The wagon has a neutral reflector below
          // the normal emission threshold, so check colour as well.
          float lights = headlights()*(1.-lampNight)*lampRun;
          if (lights>0.) {
            if (clearLens) {
              glow += lights*(2.3+1.7*glow);
            } else if (stopLight) {
              glow += lights*.34;
            }
          }
        #endif
        #ifndef ASTRA_WHEEL
          if(lampRun<1. && lampPanel && (stopLight || vFinish.z>.25)) {
            glow*=.21+.79*lampRun;
          }
          if (lampNight>.001 && lampPanel) {
            // Kill the daylight reflector fill on parked vehicles. The
            // outer sealed beams carry the dipped filaments, while the
            // inner pair picks up their light in the common chrome bezel.
            float x=abs(vPanel.x);
            if (stopLight) {
              // Compress the filament peaks gently to retain the individual
              // reflector cells under braking, including on an LDR display.
              float level=.19+glow/(.91+.19*glow);
              #ifdef STANDARD
                level*=.8+.2*fine;
              #endif
              glow*=1.-lampNight;
              float tail=lampPower*level*(1.91+brake*3.3);
              totalEmissiveRadiance+=vec3(1.,.022-.009*brake,.005)*tail;
            } else if(clearLens){
              float outer=smoothstep(.565,.659,x);
              float intensity=.43+1.28*outer;
              #ifdef ASTRA_COUPE
                vec2 bulb=vec2(x-.704,vPanel.y-.558);
                float hot=1.-smoothstep(.012,.065,length(bulb*vec2(.74,1.25)));
                intensity=(.066+1.14*outer+hot*2.3)*(.24+glow);
              #elif defined(ASTRA_ESTATE)
                intensity*=.62+glow;
              #else
                // Cool guide strips frame the two smaller projectors.
                intensity=mix(2.12,.51,smoothstep(.617,.649,vPanel.y));
              #endif
              glow=glow*(1.-lampNight)+lampPower*3.12*intensity;
            } else if (vFinish.z>.0) {
              // Side markers, orange corners and red appliqués.
              float marker=diffuseColor.b>.18 ? 0. : vFinish.z>.32 ? .94 : .36;
              glow=glow*(1.-lampNight)+lampPower*marker;
            } else if(vFinish.z< -4.5 && vFinish.z> -5.5) {
              // A downward facing plate lamp, tucked into the trunk lip.
              float plateLight=smoothstep(.42,.681,vPanel.y);
              totalEmissiveRadiance+=lampPower*vec3(.33,.28,.19)*diffuseColor.rgb*(.21+.79*plateLight);
            }
            // A hint of local spill from the rear reflectors on the chrome.
            if (vPanel.z>2.14 && vPanel.y<.51 && vFinish.y>.6){
              float rim=1.-smoothstep(.098,.34,abs(x-.549));
              float band=smoothstep(.338,.473,vPanel.y);
              totalEmissiveRadiance+=vec3(.113,.004,.001)*lampPower*rim*band*(1.+2.66*brake);
            }
          }
          // The estate has its own amber rear lamp. Leave the inner brake
          // lamps lit on the coupe and sedan as the outer section signals.
          float blink=max(hazard,vPanel.x>0.?rightSignal:0.);
          if(blink>0. && abs(vPanel.x)>.39){
            bool amber=abs(vFinish.z-.36)<.001;
            bool strip=abs(vPanel.x)>.66 && lampPanel && (vFinish.z>.86 || stopLight);
            #ifdef ASTRA_ESTATE
              strip=false;
            #endif
            if(hazard>0. && abs(vPanel.z)>1.88){
              // Warm bounce on the surrounding fascia and reflector.
              vec2 edge=vec2(abs(vPanel.x)-.69,vPanel.y-(vPanel.z<0. ? .61 : .71));
              float spill=1.-smoothstep(.02,.34,length(edge*vec2(.74,1.25)));
              totalEmissiveRadiance+=vec3(1.8,.28,.004)*hazard*spill*spill;
            }
            if(amber || strip || (hazard>0. && lampPanel && vFinish.z>.5)){
              // The four corners pulse together, including sealed beams
              // on cars without a separate amber front marker.
              vec3 bulb=hazard>0. ? vec3(7.,.78,.002) : vec3(5.8,1.07,.014);
              totalEmissiveRadiance=mix(totalEmissiveRadiance,bulb,blink);
              glow*=1.-blink;
            }
          }
        #endif
        totalEmissiveRadiance += diffuseColor.rgb * glow;
      `).replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = vFinish.x + dirt*.38;
        #ifdef ASTRA_GOLD
          if (enamel) roughnessFactor += .043;
        #endif
        #ifdef ASTRA_WEATHER
          float film = max(carRain,carWet);
          if (film>.001 && (enamel || vFinish.y>.6)) {
            roughnessFactor *= 1.-.28*film;
            diffuseColor.rgb *= 1.-.078*film;
          }
        #endif
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <opaque_fragment>',`
        #if defined(STANDARD) && defined(USE_ENVMAP)
          // Keep the sharp clear layer separate from the gold, slightly
          // rougher colour underneath. The street probe can replace the sky
          // without changing the material or baking highlights into the mesh.
          if (enamel) {
            vec3 eye = normalize(vViewPosition);
            vec3 coatNormal = normal;
            vec4 drops = vec4(0.);
            #ifdef ASTRA_WEATHER
              if (film>.001) {
                drops = waterFilm(vPanel,film);
                coatNormal = normalize(normal+vec3(.67*drops.xy,0.));
              }
            #endif
            float grazing = 1. - clamp(dot(eye,coatNormal),0.,1.);
            float coat = (.066 + .86*pow(grazing,5.)) * (1.-dirt);
            #ifdef ASTRA_COUPE
              // The flake below the lacquer returns light through pigment.
              // Let it retain colour as the shoulder turns into the sky.
              vec3 tint = paint / max(.08,max(max(paint.r,paint.g),paint.b));
              outgoingLight *= mix(vec3(1.),tint,.22*grazing*grazing);
              coat = (.097+.64*pow(grazing,5.))*(1.-dirt);
            #endif
            float blur = .045+dirt*.32;
            #ifdef ASTRA_GOLD
              // Keep a broad metallic ground under the sharper reflections
              // of the street, even on panels seen nearly head-on.
              coat = (.135+.64*pow(grazing,5.))*(1.-dirt);
              blur = .063+dirt*.32;
            #endif
            #ifdef ASTRA_WEATHER
              blur *= 1.-.32*film;
              coat = mix(coat,1.,.043*film+.37*drops.z);
            #endif
            // Broaden the clear layer over tight rolls and wheel arches
            // where a single pixel spans several reflection directions.
            blur = sqrt(blur*blur + .48*min(.16,geometryRoughness));
            vec3 reflected = getIBLRadiance(eye,coatNormal,blur);
            // Blend unresolved flakes into the metallic base before they
            // can flash from one sample to the next in a moving camera.
            float sparkle = smoothstep(.56,.94,grain)*(1.-smoothstep(.002,.006,footprint));
            outgoingLight += reflected*(.012+.042*sparkle*(1.-dirt));
            outgoingLight = mix(outgoingLight,reflected,coat);
            outgoingLight += vec3(.44,.51,.58)*drops.w*(1.-.907*lampNight);
          } else if (vFinish.y > .6) {
            outgoingLight *= 1.05 - dirt*.31;
          }
        #endif
        #ifdef STANDARD
          #if defined(ASTRA_COUPE) && !defined(ASTRA_WHEEL)
            // The narrow window channels are satin. Soften the sun image
            // there without removing the highlight from the rolled belt.
            if (!enamel && vPanel.y>.89 && vFinish.y<.3 && vFinish.x<.4) {
              outgoingLight /= 1.+outgoingLight*2.4;
            }
          #endif
          outgoingLight *= occlusion;
        #endif
        ${distant?fleetLighting:''}
        #include <opaque_fragment>
      `)
    if(!distant && !tire)panelWear(shader)
  }
  return surface
}

function glazing(heated,weather,hero=false) {
  const glass=new T.MeshStandardMaterial({
    color:hero?0x1b2224:0x12232b,roughness:.083,metalness:0,transparent:true,opacity:.235,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  })
  if(heated)glass.defines.ASTRA_HEATED_GLASS=1
  if(weather)glass.defines.ASTRA_WEATHER=1
  if(hero)glass.defines.ASTRA_GOLD=1
  glass.onBeforeCompile=shader=>{
    shader.uniforms.glassNight=night
    shader.fragmentShader='uniform float glassNight;\n'+shader.fragmentShader
    if(weather){
      Object.assign(shader.uniforms,weather)
      const position='varying vec3 vGlassPanel;\n'
      shader.vertexShader=position+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vGlassPanel = position;
      `)
      shader.fragmentShader=position+lampControl+waterFilm+shader.fragmentShader
    }
    if(heated) {
      const varying='varying vec2 vBacklight;\n'
      shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vBacklight = uv;
      `)
      shader.fragmentShader=varying+shader.fragmentShader
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye = normalize(vViewPosition);
      #ifdef ASTRA_WEATHER
        float film = max(carRain,carWet);
        vec4 drops = vec4(0.);
        if (film>.001) {
          drops = waterFilm(vGlassPanel,film);
          normal = normalize(normal+vec3(drops.xy*.94,0.));
        }
      #endif
      float grazing = 1. - clamp(dot(normal,eye),0.,1.);
      // Keep the view through the cabin clear until the sheet is nearly
      // edge-on. The standard material already includes the sky return.
      float edgeReflection = grazing*grazing*grazing;
      diffuseColor.a += .49*edgeReflection;
      #ifdef USE_ENVMAP
        #ifdef ASTRA_GOLD
          // The reflected street and transmitted cabin trade places as
          // the curved pane turns away from the observer.
          float fresnel = pow(grazing,5.);
          vec3 mirror = getIBLRadiance(eye,normal,.09);
          diffuseColor.a = .16+.73*fresnel;
          outgoingLight = mix(outgoingLight*.34,mirror*vec3(.93,.99,1.),.31+.67*fresnel);
        #else
          vec3 mirror = getIBLRadiance(eye,normal,.069);
          outgoingLight *= .67;
          outgoingLight += mirror*vec3(.89,.97,1.)*(.142+.39*edgeReflection);
        #endif
      #endif
      outgoingLight /= 1.+.49*outgoingLight;
      #ifdef ASTRA_HEATED_GLASS
        vec2 texel = max(fwidth(vBacklight),vec2(.0001));
        // Other windows share the material and have zero UVs. The dark
        // ceramic border disguises the seal and the two side collectors.
        if (vBacklight.x+vBacklight.y>0.) {
          vec2 inset = min(vBacklight,1.-vBacklight);
          float edge = min(inset.x*1.44,inset.y);
          float frit = 1.-smoothstep(.005,.036,edge);
          float bar = 1.-smoothstep(.001,.004+texel.x*.5,abs(inset.x-.021));
          // Integrate subpixel wires over the pixel footprint and fade
          // them before adjacent rows merge at long range.
          float d = abs(fract(vBacklight.y*15.+.5)-.5);
          float span = texel.y*15.;
          float wire = (1.-smoothstep(.0,.037+span*.53,d)) * min(1.,.13/span);
          wire *= (1.-smoothstep(.46,.94,span))*smoothstep(.017,.023,inset.x);
          #ifdef ASTRA_GOLD
            // The laminated rear pane picks up more sky along its top edge.
            float gradient=smoothstep(.12,.96,vBacklight.y);
            diffuseColor.a = max(.29+.25*gradient,diffuseColor.a);
            outgoingLight *= vec3(.57,.79,.91);
          #else
            diffuseColor.a = .29+.34*edgeReflection;
          #endif
          outgoingLight *= vec3(.79,.85,.92);
          float bus = max(frit,.83*bar);
          outgoingLight = mix(outgoingLight,vec3(.012,.013,.015),bus);
          outgoingLight = mix(outgoingLight,vec3(.23,.151,.087)*(1.-.88*glassNight),wire*.53);
          diffuseColor.a = mix(diffuseColor.a,.95,max(bus,wire*.49));
        }
      #endif
      #ifdef ASTRA_WEATHER
        if (film>.001) {
          outgoingLight *= 1.-.34*drops.z;
          outgoingLight += vec3(.72,.82,.92)*(1.6*drops.w+.074*drops.z)*(1.-.91*glassNight);
          diffuseColor.a = mix(diffuseColor.a,.91,.48*drops.z+.077*film);
        }
      #endif
      #include <opaque_fragment>
    `)
  }
  return glass
}

const plane=new T.PlaneGeometry(2.85,5.65).rotateX(-Math.PI/2)
// Grid vertices coincide with the four tire contacts. The extra row
// behind the bumper catches the brake lamps without another render pass.
const contactPlane=new T.PlaneGeometry(4*track,5*axle,4,10).rotateX(-Math.PI/2)
const shadow=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:`varying vec2 offset;
    #ifdef ASTRA_WEATHER
      ${lampControl}
      uniform float localLamp;
    #endif
    #ifdef CONTACT_GRID
      uniform vec4 heights;
    #endif
    void main(){
      offset = position.xz;
      vec3 p = position;
      #ifdef ASTRA_WEATHER
        if (localLamp>0. && offset.y < -2.8 && headlights()>0.) {
          p.z = -5.1;
          p.x *= 1.39;
          offset = p.xz;
        }
      #endif
      #ifdef CONTACT_GRID
        vec2 t = clamp(.5 + .5*offset/vec2(${track},${axle}),0.,1.);
        vec2 side = mix(heights.xy,heights.zw,t.y);
        p.y += mix(side.x,side.y,t.x);
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    }`,
  fragmentShader:`varying vec2 offset;
    #ifdef ASTRA_WEATHER
      uniform float localLamp;
      ${lampControl}
    #endif
    #ifdef CONTACT_GRID
      uniform float brake;
      uniform vec4 tireSink, frontAxes;
    #endif
    void main(){
      float d = length(max(abs(offset) - vec2(.68,2.08),0.));
      vec2 delta = abs(offset)-vec2(${track},${axle});
      #ifdef CONTACT_GRID
      // Keep the dark core under the actual contact area. Each front
      // footprint turns with its own stub axle, independently of spin.
      vec2 sink = offset.y<0. ? tireSink.xy : tireSink.zw;
      float halfLength = sqrt(${radius}*(offset.x<0. ? sink.x : sink.y));
      if(offset.y<0.) {
        vec2 axis = offset.x<0. ? frontAxes.xy : frontAxes.zw;
        delta *= vec2(offset.x<0. ? -1. : 1.,-1.);
        delta = vec2(dot(delta,axis),dot(delta,vec2(-axis.y,axis.x)));
      }
      float edge = length(max(abs(delta)-vec2(.068,halfLength),0.));
      float seal = 1.-smoothstep(.043,.181,edge);
      float shade = max(.99*seal,.91*(1.-smoothstep(.092,.89,d)));
      vec2 fromLamp = (vec2(abs(offset.x),offset.y)-vec2(.54,2.55))*vec2(1.39,1.05);
      float spill = brake * (1.-smoothstep(.07,.88,length(fromLamp))) * smoothstep(2.12,2.45,offset.y);
      gl_FragColor = vec4(vec3(.002,.002,.003) + vec3(.205,.008,.002)*spill,max(shade,spill*.38));
      #else
      float patchDistance = length(delta*vec2(1.,.63));
      float contact = .96 * (1. - smoothstep(.128,.327,patchDistance));
      gl_FragColor = vec4(.009,.007,.014,max(contact,.80*(1.-smoothstep(.07,.74,d))));
      #endif
      #ifdef ASTRA_WEATHER
        if (localLamp>0.) {
          ${roadLamps}
        }
      #endif
    }`,
})

const trafficShadows=new WeakMap()
function trafficShadow(weather,uniforms){
  if(!weather)return shadow
  if(!trafficShadows.has(weather)){
    const material=shadow.clone()
    material.defines.ASTRA_WEATHER=1
    material.uniforms={...uniforms,localLamp:{value:1}}
    trafficShadows.set(weather,material)
  }
  return trafficShadows.get(weather)
}

const models=new Map()
let heroModel
const pose=new T.Object3D()
const fleetDistance=76
const streetLens=Math.tan(Math.PI/8)

// Three selects an LOD for each render camera after scene.onBeforeRender
// has refreshed the wall occlusion grid. Only skip a distant body if its
// entire oriented box is hidden and it cannot contribute a sun shadow.
// Leave the top-level car, lights and simulation visible to other passes.
export function cullCars(scene,camera,cars) {
  const view=staticView(scene),box=new T.Box3()
  const street={
    fleetSky:{value:scene.userData.streetEnv},
    fleetScale:{get value(){return scene.environmentIntensity}}
  }
  function select(viewer){
    // The lookout and portrait controls change FOV directly. Reserve the
    // horizon silhouette for small projected sizes at those focal lengths.
    // Native LOD already divides eye distance by camera.zoom.
    const lens=viewer.isPerspectiveCamera?viewer.projectionMatrix.elements[5]*streetLens/viewer.zoom:1
    this.levels[2].distance=fleetDistance*Math.max(1,lens)
    T.LOD.prototype.update.call(this,viewer)
    const index=this.getCurrentLevel()
    if(!index || viewer!==camera)return
    const mesh=this.levels[index].object
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
    box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
    if(!view.shadow?.intersectsBox(box) && !view.intersectsBox(box))mesh.visible=false
  }
  for(const {obj} of cars){
    obj.update=select
    if(street.fleetSky.value)obj.levels[1].object.material.userData.street=street
  }
}

function suspension(shell,wheels,steeringWheel,lamps,tireSink,frontAxes) {
  let steering=0,pitch=0,roll=0
  let pitchRate=0,rollRate=0
  const limit=T.MathUtils.clamp
  const rotation=new Float64Array(4)
  const wheelHeights=new Float32Array(4)
  function updateWheels(dt=0,speed=0,slide) {
    // Heading minus course is positive when the nose points right of
    // the velocity. Add the yaw velocity at each hub before projecting
    // onto its rolling direction. Ordinary four-argument drives keep
    // the recorded centreline distance on every wheel.
    const slip=slide?.slip??0,yaw=slide?.yawRate??0
    const forward=slip?speed*Math.cos(slip):speed
    const across=yaw*axle-(slip?speed*Math.sin(slip):0)
    const rearRoll=1-limit(slide?.lock??0,0,1)
    // Inside front wheel turns more tightly. Flip the left wheels to put
    // their polished faces outwards and compensate for the reversed axle.
    for(let i=0;i<4;i++) {
      const side=i%2?1:-1,front=i<2
      const turn=front?Math.atan2(Math.sin(steering),Math.cos(steering)-side*.30*Math.sin(steering)):0
      if(dt && speed){
        let rolling=forward-side*track*yaw
        if(!front)rolling*=rearRoll
        else if(yaw || slip)rolling=rolling*Math.cos(turn)+across*Math.sin(turn)
        rotation[i]=(rotation[i]-dt*rolling/radius)%(2*Math.PI)
      }
      pose.position.set(side*track,radius+wheelHeights[i],front?-axle:axle)
      pose.rotation.set(side*rotation[i],(side<0?Math.PI:0)-turn,0,'YXZ')
      pose.updateMatrix()
      wheels.setMatrixAt(i,pose.matrix)
      // Corner spring travel includes the residual twist after fitting
      // the road plane. Bound the visual load through curb strikes.
      const travel=wheelHeights[i]+pitch*pose.position.z-roll*pose.position.x
      tireSink[i]=limit(.019+.26*travel,.011,.030)
      if(front && frontAxes){
        frontAxes[i*2]=pose.matrix.elements[0]
        frontAxes[i*2+1]=pose.matrix.elements[2]
      }
    }
    wheels.instanceMatrix.needsUpdate=true
  }
  // Local tyre-bottom heights from road sampling, in FL, FR, RL, RR order.
  function contact(fl=0,fr=0,rl=0,rr=0) {
    wheelHeights[0]=fl
    wheelHeights[1]=fr
    wheelHeights[2]=rl
    wheelHeights[3]=rr
    updateWheels()
  }
  function drive(dt,speed=0,steer=0,acceleration=0,slide) {
    lamps.brake.value=limit((speed<0?acceleration:-acceleration)*.18-.24,0,1)
    if(!speed && !steer && !acceleration && Math.abs(steering)+Math.abs(pitch)+Math.abs(roll)+
        Math.abs(pitchRate)+Math.abs(rollRate)<.0001)return
    const lock=limit(steer,-1,1)*.5/(1+Math.abs(speed)*.06)
    steering=T.MathUtils.damp(steering,lock,14,dt)
    lamps.steer=steering
    steeringWheel.rotation.z=-steering*5
    // Damped body springs. Short substeps keep the suspension stable at low FPS.
    const fore=limit(acceleration*.00155,-.021,.019)
    let lateral=limit(Math.tan(steering)*speed*speed*.0013,-.028,.028)
    if(slide?.slip){
      // Once the rear steps out, countersteer needn't reverse the body
      // load. Blend toward the smaller lateral force of sliding tires.
      const load=limit(speed*((slide.yawRate??0)+4*Math.sin(slide.slip))*.001,-.017,.017)
      lateral=T.MathUtils.lerp(lateral,load,T.MathUtils.smoothstep(Math.abs(slide.slip),0,.38))
    }
    for(let t=dt;t>0;t-=.016) {
      const h=Math.min(t,.016)
      pitchRate+=((fore-pitch)*218-pitchRate*19)*h
      rollRate+=((lateral-roll)*175-rollRate*16)*h
      pitch+=pitchRate*h
      roll+=rollRate*h
    }
    shell.rotation.set(pitch,0,roll)
    shell.position.set(.42*Math.sin(roll),0,-.42*Math.sin(pitch))
    updateWheels(dt,speed,slide)
  }
  updateWheels()
  function kick(lateral,forward){
    rollRate=limit(rollRate-lateral*1.45,-1.8,1.8)
    pitchRate=limit(pitchRate+forward*1.13,-1.35,1.35)
  }
  return {drive,contact,wheelHeights,kick}
}

export function car(color=0xcb3524,variant=0,id=variant,weather) {
  const uniforms=carWeather(weather)
  const hero=variant===0 && id===0
  if(!models.has(variant))models.set(variant,{
    ...bodywork(variant,true),distant:bodywork(variant,false),horizon:distantBody(variant),wheel:wheelGeometry(variant)
  })
  const shared=models.get(variant)
  if(hero)heroModel??={...bodywork(variant,true,true),distant:bodywork(variant,false,true)}
  const model=hero?heroModel:shared
  const group=new T.LOD(),near=new T.Group()
  const brake={value:0}
  const lamps={brake,steer:0,power:{value:0},run:{value:1},signal:{value:0},hazard:{value:0},phase:id*.173%1}
  const plate=hero?'BAY63':registration(id)
  const digits=hero ? null : Int32Array.from([...plate],c=>masks[c].reduce((n,row)=>(n<<5)|row))
  const factory=exteriorPaint(id,variant,color)
  const paint=finish(factory,brake,false,digits,uniforms,lamps,hero)
  const windowGlass=glazing(variant===0||variant===2,uniforms,hero)
  const wheelFinish=finish(0xffffff,{value:0})
  wheelFinish.defines.ASTRA_WHEEL=1
  if(variant===0)paint.defines.ASTRA_COUPE=wheelFinish.defines.ASTRA_COUPE=1
  if(hero)paint.defines.ASTRA_GOLD=1
  if(variant===2)paint.defines.ASTRA_ESTATE=1
  const reflectionMaterials=[paint,windowGlass,wheelFinish]
  function panel(geometry,material=paint) {
    const mesh=new T.Mesh(geometry,material)
    mesh.castShadow=mesh.receiveShadow=material!==windowGlass
    return mesh
  }
  const cabin=panel(model.body)
  cabin.name='Cabin'
  cabin.add(panel(model.panes,windowGlass))
  const hinges=new Map()
  for(const side of [-1,1]) {
    const pivot=panel(model.doors.get(side))
    pivot.name=side<0?'Left door':'Right door'
    pivot.position.set(side*hinge,0,doorFront)
    if(model.windows.has(side))pivot.add(panel(model.windows.get(side),windowGlass))
    hinges.set(side,pivot)
    cabin.add(pivot)
  }
  function door(side,openFraction) {
    hinges.get(side).rotation.y=side*1.12*T.MathUtils.clamp(openFraction,0,1)
  }
  const steering=panel(model.steering)
  steering.position.set(-.4,.765,-.305)
  steering.rotation.x=-.32
  steering.name='Steering wheel'
  cabin.add(steering)
  const wheels=new T.InstancedMesh(shared.wheel,wheelFinish,4)
  wheels.castShadow=wheels.receiveShadow=true
  wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const detailedContact=hero || variant===3 || (variant===2 && id===59)
  const tireSink={value:new Float32Array(4)}
  const frontAxes=detailedContact?new Float32Array(4):null
  wheelFinish.userData.tireSink=tireSink
  // Match the silhouette in the sun's existing shadow pass. All vehicles
  // reuse one depth program, with each car supplying its own four loads.
  wheels.customDepthMaterial=new T.MeshDepthMaterial()
  wheels.customDepthMaterial.onBeforeCompile=shader=>{
    shader.uniforms.tireSink=tireSink
    shader.vertexShader='uniform vec4 tireSink;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      ${tireShape}
      transformed += tireOffset;
    `)
  }
  const springs=suspension(cabin,wheels,steering,lamps,tireSink.value,frontAxes)
  const blob=new T.Mesh(detailedContact?contactPlane:plane,detailedContact?shadow.clone():trafficShadow(weather,uniforms))
  if(detailedContact){
    blob.material.defines.CONTACT_GRID=1
    if(weather)blob.material.defines.ASTRA_WEATHER=1
    blob.material.uniforms={brake,heights:{value:springs.wheelHeights},tireSink,
      frontAxes:{value:frontAxes},...uniforms,localLamp:{value:1}}
  }
  // The shared projector replaces the short rain-only pool when installed.
  lamps.local=blob.material.uniforms.localLamp
  blob.position.y=detailedContact ? .019 : .015
  near.add(cabin,wheels,blob)
  group.addLevel(near,0)
  const distant=finish(factory,brake,true,null,uniforms,lamps,hero)
  distant.defines??={}
  if(variant===0)distant.defines.ASTRA_COUPE=1
  if(variant===2)distant.defines.ASTRA_ESTATE=1
  group.addLevel(panel(model.distant,distant),32,.12)
  group.addLevel(panel(shared.horizon,distant),fleetDistance,.12)
  function refinish(base,wheel=0xffffff){
    base=exteriorPaint(id,variant,base)
    paint.userData.refinish(base,wheel)
    distant.userData.refinish(base,wheel)
    wheelFinish.userData.refinish(0xffffff,wheel)
  }
  group.userData={...springs,refinish,cabin,door,seat,reflectionMaterials,windowGlass,plate,lamps}
  return group
}
