// Keep references to the scene uniforms, including on the shared traffic
// contact material. A shower can start or stop without rebuilding a shader.
export function carWeather(weather) {
  if(!weather)return
  return {
    carRain:weather.rain,carWet:weather.wet,carMist:weather.mist,
    carTime:weather.time
  }
}

export const lampControl=`
  uniform float carRain, carMist;
  float headlights() {
    return smoothstep(.12,.72,max(carMist,carRain*1.6));
  }
`

// Keep the drops fixed to the panel, even as a door swings. Only the
// occasional larger drop breaks free and leaves a narrowing wet trail.
// xy = slope in view space, z = coverage, w = highlight on the upper rim.
export const waterFilm=`
  uniform float carWet, carTime;
  vec3 dropSeed(vec2 cell) {
    vec3 h = fract(cell.xyx * vec3(.1031,.103,.0973));
    h += dot(h,h.yzx+33.33);
    return fract((h.xxy+h.yzz)*h.zyx);
  }
  vec4 waterFilm(vec3 panel, float film) {
    vec3 dx = dFdx(panel), dy = dFdy(panel);
    float width = length(abs(dx)+abs(dy));
    float amount = film*(1.-smoothstep(.009,.024,width));
    if (amount <= .001) return vec4(0.);

    vec3 face = abs(cross(dx,dy));
    bool side = face.x > face.z;
    bool top = face.y > 1.65*max(face.x,face.z);
    vec2 uv = top ? panel.xz : (side ? panel.zy : panel.xy);
    vec2 u = top ? dx.xz : (side ? dx.zy : dx.xy);
    vec2 v = top ? dy.xz : (side ? dy.zy : dy.xy);
    // A jittered field of stationary beads, about 2–6 mm in radius.
    // Rotate the cells away from seams and demister wires to break up
    // rows. Smaller drops occupy only part of a pixel at normal distances.
    mat2 turn = mat2(.8,.6,-.6,.8);
    vec2 field = turn*uv*39.;
    vec3 seed = dropSeed(floor(field));
    vec2 p = fract(field)-.5+.57*(seed.xy-.5);
    float radius = .073+.139*seed.z*seed.z;
    float aa = min(.12,14.*width);
    float coverage = min(1.,radius/max(.001,width*18.));
    float mask = coverage*(1.-smoothstep(radius-aa,radius+aa,length(p)));
    vec2 slope = (p*turn)/radius*mask;
    if (!top && carRain>.001) {
      // A different clock per drainage channel. The bead accelerates
      // down the pane, then thins away before wrapping to the next row.
      float column = uv.x*13.;
      vec3 run = dropSeed(vec2(floor(column),5.73));
      float t = fract(carTime*(.24+.31*run.z)+run.x);
      float age = smoothstep(.0,.21,t)*(1.-smoothstep(.65,1.,t));
      float across = fract(column)-.5+.55*(run.y-.5)+.036*sin(45.*uv.y+run.x*31.);
      float above = fract(uv.y*3.7+run.z+.56*t*t)-.27;
      float tail = (1.-smoothstep(.01,.55,above))*smoothstep(-.035,.012,above);
      vec2 tip = vec2(across,above*2.25);
      float edge = min(.063,width*5.);
      float streak = tail*(1.-smoothstep(.008,.032+edge,abs(across)));
      float bulb = 1.-smoothstep(.067-edge,.071+edge,length(tip));
      float drain = age*carRain;
      // The running drop clears the smaller beads in its wake.
      slope *= 1.-drain*streak;
      slope += drain*(tip*14.*bulb+vec2(across*17.*streak,0.));
      mask = max(mask,drain*max(bulb,.66*streak));
    }
    vec2 tilt = vec2(dot(u,slope),dot(v,slope))/max(.0001,width);
    return amount*vec4(tilt,mask,max(0.,tilt.y-.34*abs(tilt.x)));
  }
`

// Stretch only the leading edge of the existing contact plane. Keeping
// the pool short limits clipping where the road changes grade.
export const roadLamps=`
  if (offset.y < -2.10 && headlights() > 0.) {
    float forward = -offset.y-2.10;
    float lateral = abs(offset.x)-.59-.065*forward;
    float beam = 1.-smoothstep(.02,.42+.27*forward,abs(lateral));
    float reach = smoothstep(.04,.71,forward)*(1.-smoothstep(.76,2.85,forward));
    float pool = headlights()*beam*reach;
    gl_FragColor.a = max(gl_FragColor.a,pool*.185);
    gl_FragColor.rgb = mix(gl_FragColor.rgb,vec3(1.,.87,.63),pool*.185/max(.001,gl_FragColor.a));
  }
`
