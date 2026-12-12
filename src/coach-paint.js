import { axle, doorFront, radius } from './car-model.js'

// These inserts run inside the standard material on the detailed coupe.
// All wear is evaluated on the original part, before crash deformation.
export const roadWear=`
  float height = vPanel.y;
  if (height < .76) {
    // The front wheel throws spray along the sill and the leading edge
    // of the hinged door. Recover its closed position for the wheel mask.
    float z = vPanel.z;
    if (abs(vPanel.x)<.16 && abs(z)<1.65) z += ${doorFront};
    float behind = z-sign(z)*${axle};
    float arch = length(vec2(behind,max(0.,height-${radius})));
    float fan = (1.-smoothstep(.38,.99,arch)) * smoothstep(-.23,.37,behind);
    float apron = smoothstep(1.84,2.13,z)*(1.-smoothstep(.448,.5,height));
    float filmEdge = 1.-smoothstep(.22,.76,height);
    float spray = filmEdge*max(fan,.55*apron+.27*low);

    // The coarser, slanted runs of road salt still resolve when individual
    // flecks are subpixel. Stretch them along the direction of travel.
    float wash = .5;
    if (footprint<.046) {
      vec3 sheet = vec3(vPanel.x*38.,height*34.-z*3.,z*11.);
      wash = mix(panelGrain(sheet),.5,smoothstep(.012,.046,footprint));
    }
    float silt = smoothstep(.38,.86,wash+.24*deposit+.13*(grain-.5)*fine);
    float soil = spray*(.075+.34*silt+.27*deposit);
    dirt += soil;
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.127,.074,.04),soil);
    occlusion *= 1.-.22*spray-.12*apron;
    if (enamel) {
      occlusion *= 1.-.23*low;
    } else if (abs(z)>2.09) {
      // The rolled upper edge wipes clean. Pits gather at the lower
      // seam and break into warmer, duller islands in the brightwork.
      float rim = smoothstep(.428,.473,height);
      float seam = 1.-smoothstep(.38,.416,height);
      float pit = smoothstep(.61,.89,wash+.38*deposit+.29*(grain-.5)*fine+.08*seam);
      float oxide = (1.-rim)*(.035+.26*pit+.23*deposit);
      dirt = min(.91,(dirt+.36*oxide)*(1.-.88*rim));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.153,.075,.031),oxide);
      occlusion *= 1.-.19*seam-.08*pit;
    }
  }
  if (enamel && vPanel.z>2.15) {
    // Recess immediately below the rear lip.
    occlusion *= 1.-.54*smoothstep(.87,.936,height);
  }
`

// Curved red lenses with one recessed tungsten lamp per cell. Keep the
// prismatic return fixed to the glass, while the apparent focus shifts
// with the viewing angle behind it.
export const tailOptics=`
  vec2 p = vec2(mod(abs(vPanel.x)-.269,.18)-.09,vPanel.y-.617);
  vec2 uv = p / vec2(.075,.083);
  float cell = floor((abs(vPanel.x)-.269)/.18)-1.;
  float side = sign(vPanel.x);
  vec2 axial = normalize(-vCabinRay).xy;
  vec2 focus = vec2(side*uv.x,uv.y*1.41)+vec2(.127*cell,.384)
    + vec2(side*axial.x,axial.y)*.29;
  float halo = 1.-smoothstep(.02,1.15,dot(focus,focus));
  vec2 filament = focus*vec2(.71,1.4);
  float core = 1.-smoothstep(.01,.3,dot(filament,filament));
  float bands = .55+.45*cos(uv.y*11.+3.1+1.4*focus.x*focus.x+.47*cell);

  // Moulded facets broaden into a single band at driving distance.
  vec2 pitch = vec2(.016,.014);
  vec2 bead = fract(p/pitch)-.5;
  float rib = 1.-smoothstep(.03,.29,dot(bead,bead));
  float resolve = 1.-smoothstep(.004,.014,footprint);
  float prism = 1.+resolve*(.89*(rib-.48)+.24*(grain-.5));
  float rim = 1.-smoothstep(.79,1.,max(abs(uv.x),abs(uv.y)));
  float bulb = (.29+1.08*bands)*halo+.61*core;
  float gain = .93-.132*cell+.36*side*axial.x;
  glow = (.012+bulb*gain+(1.46+halo*1.49)*brake)*prism;
  diffuseColor.rgb *= vec3(.54+.46*halo,.84+1.8*halo+1.15*core,.68);
  occlusion *= (.38+.62*rim)*(1.-.47*smoothstep(.19,1.,uv.y));
`
