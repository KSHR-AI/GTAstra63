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
  // A deep return around the core separates the six illuminated bezels.
  float frame = length(max(abs(uv)-vec2(.39,.48),0.));
  float tube = 1.-smoothstep(.048,.168+.38*footprint,abs(frame-.303));
  float recess = smoothstep(.03,.25,frame);
  glow = (.028+bulb*gain*.86+(1.46+halo*1.49)*brake)*(1.-.66*recess)*prism;
  glow += tube*(1.19+brake*1.54)*(.72+.28*prism);
  diffuseColor.rgb *= vec3(.54+.46*halo,.84+1.8*halo+1.15*core,.68);
  occlusion *= (.38+.62*rim)*(1.-.47*smoothstep(.19,1.,uv.y));
`

// Twin graphite bands and a fine coach line under the clear layer. Measure
// coverage across the panel, so the narrow line fades into the paint at range.
export const sportFinish=`
  if (sport) {
    float x=abs(vPanel.x);
    float z=vPanel.z;
    float h=vPanel.y;
    float span=max(.0001,fwidth(vPanel.x));
    if (h>1.29 || (z<-.79 && h>.668) || (z>1.56 && h>.765)) {
      float band=clamp((.147-abs(x-.185))/span+.5,0.,1.);
      float line=clamp((.009-abs(x-.363))/span+.5,0.,min(1.,.018/span));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.016,.023),max(line,band));
    }
  }
`

// The stamped reflector returns a slice of sky in the bottom of each
// bowl. Shift the filament with the view, leaving the glass flutes fixed.
export const headOptics=`
  vec2 p=vec2(mod(abs(vPanel.x)-.404,.2)-.10,vPanel.y-.558)/.075;
  float r=length(p);
  vec2 focus=p-normalize(-vCabinRay).xy*vec2(sign(vPanel.x),1.)*.23;
  float bulb=1.-smoothstep(.06,.34,length(focus));
  float shelf=1.-smoothstep(.07,.4,abs(p.y+.46-.34*p.x*p.x));
  float rim=1.-smoothstep(.04,.15,abs(r-.82));
  float flute=.5+.5*cos(p.x*42.)*cos(p.y*16.);
  float silver=(.24+.56*shelf+.53*rim+.84*bulb)*(1.+.56*fine*(flute-.5));
  diffuseColor.rgb *= silver*vec3(.84,.94,1.);
  glow = (.06+.69*bulb+.24*shelf+.16*rim)*(1.+.35*fine*flute);
`

// The rotor turns with the hub. Restrict the machined track and cooling
// ports to the disc behind the spokes, independent of Motorworks rim tint.
export const wheelInserts=`
  if (vPanel.x>.066 && vPanel.x<.074 && r>.094 && r<.172) {
    float port=length(vec2(fract(angle*3.81972+.5)-.5,(r-.148)*24.));
    float hole=(1.-smoothstep(.065,.14,port))*fine;
    float machining=.52+.09*cos(r*1020.)*(1.-smoothstep(.002,.007,footprint));
    diffuseColor.rgb=vec3(.93,.94,.95)*machining;
    occlusion*=1.58*(1.-.92*hole);
  }
  if (r<.03 && vPanel.x>.114) {
    float diamond=abs(vPanel.y)*.76+abs(vPanel.z);
    if(diamond<.016)diffuseColor.rgb=vec3(.92,.54,.12);
  }
`
