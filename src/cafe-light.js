import * as T from 'three'
import {night} from './daylight.js'
import {cafeX,cafeY,cafeZ} from './cafe-layout.js'

// Work in shop metres, including the swinging door. Match the exposure
// curve used by the sky, so warm highlights emerge early at dusk.
const origin=new T.Vector3(cafeX,cafeY,cafeZ)
export function cafeLight(shader,helpers=''){
  shader.uniforms.cafeNight=night
  shader.uniforms.cafeOrigin={value:origin}
  shader.fragmentShader=`
    uniform float cafeNight;
    uniform vec3 cafeOrigin;
    float evening(){return cafeNight*(2.-cafeNight);}
    vec3 shopAxes(vec3 w){return vec3(w.z,w.y,-w.x);}
    vec3 shopDir(vec3 v){return shopAxes((vec4(v,0.)*viewMatrix).xyz);}
    vec3 shopPoint(vec3 v){return shopAxes(cameraPosition-cafeOrigin)-shopDir(v);}
    ${helpers}
  `+shader.fragmentShader
}

// The two outer goosenecks project farther from the wall than the inner
// pair. Their cones light both the lettering and the recessed wine panel.
const fascia=`
  float signLamp(vec3 p){
    vec3 d=vec3(abs(p.x),p.y,p.z)-vec3(1.27,4.394,.784);
    vec3 e=d-vec3(2.09,0.,.455);
    float spread=.26+.87*max(0.,-d.y);
    return spread/(.34+dot(d,d))+1.87*spread/(.52+dot(e,e));
  }
`

export const shopLamps=fascia+`
  // A soft-edged beam under each brass shade. The residual light at the
  // sides of the beam is from the exposed part of the opal diffuser.
  float pendant(vec3 toLamp,vec3 n){
    float d2=dot(toLamp,toLamp);
    vec3 l=toLamp*inversesqrt(.0001+d2);
    float down=.16+.84*smoothstep(.19,.93,l.y);
    return down*(.12+.88*max(0.,dot(n,l)))/(.68+d2);
  }
  vec3 roomLight(vec3 p,vec3 n){
    vec3 bar=vec3(0.,2.68,-5.22)-p;
    vec3 spacing=vec3(2.58,0.,0.);
    float direct=pendant(bar,n)+pendant(bar+spacing,n)+pendant(bar-spacing,n);
    // Mirror the two booth lamps across the aisle. Their light fades to
    // scattered amber at the centre, where the pendants are behind us.
    vec3 seat=vec3(sign(p.x)*3.61,2.49,-1.8)-p;
    direct+=smoothstep(0.,1.7,abs(p.x))*.81*
      (pendant(seat,n)+pendant(seat-vec3(0.,0.,1.62),n));
    float entry=dot(p.xz,p.xz);
    float indirect=.105+.085*max(0.,-n.y)+.41/(1.+.62*entry);
    // Light escaping under the display shelves and behind the counter.
    vec3 pastry=abs(p-vec3(2.15,1.41,-5.41));
    float tray=1.-smoothstep(1.,1.12,max(max(pastry.x/1.15,pastry.y/.27),pastry.z/.34));
    float alcove=smoothstep(7.23,8.47,-p.z);
    float shelf=1.-smoothstep(.31,.58,abs(abs(p.x)-3.225));
    float barBack=1.-smoothstep(1.84,2.55,p.y);
    float task=alcove*(.19+.44*barBack+shelf*(.39+.21*cos(13.66*(p.y-1.57))));
    return vec3(1.,.64,.366)*indirect+vec3(1.,.595,.275)*(3.32*direct+task)
      +vec3(1.,.72,.44)*tray*(.49+.38*max(0.,n.y));
  }

  // Reflections follow the view ray on polished tiles, marble and brass.
  float glint(vec3 d,vec3 r,float softness){
    float travel=max(0.,dot(r,d));
    vec3 delta=d-r*travel;
    float q=dot(delta,delta)/(.031+softness*travel*travel);
    return 1./(1.+q*(2.+q));
  }
  float lampImages(vec3 p,vec3 r,float softness){
    vec3 bar=vec3(0.,2.68,-5.22)-p;
    vec3 spacing=vec3(2.58,0.,0.);
    vec3 seat=vec3(sign(p.x)*3.61,2.49,-1.8)-p;
    return glint(bar,r,softness)+glint(bar+spacing,r,softness)+glint(bar-spacing,r,softness)
      +.68*(glint(seat,r,softness)+glint(seat-vec3(0.,0.,1.62),r,softness));
  }

  // Paired lanterns at the entry and four downlights below the awning.
  vec3 streetLight(vec3 p){
    float x=abs(p.x);
    vec3 lantern=vec3(x-1.02,p.y-2.088,p.z-.397);
    vec3 soffit=vec3(min(abs(x-1.53),abs(x-3.72)),p.y-3.434,p.z-.153);
    float light=.32/(.092+dot(lantern,lantern))+.39/(.18+dot(soffit,soffit));
    float board=smoothstep(3.48,3.76,p.y)*(1.-smoothstep(4.41,4.73,p.y));
    light+=board*(.38+1.12*signLamp(p));
    vec3 badge=p-vec3(4.65,4.97,1.42);
    light+=.39/(.34+dot(badge,badge));
    light+=.21*(1.-smoothstep(3.3,4.8,p.y));
    return vec3(1.,.581,.264)*light;
  }
`

// All the painted panels use their existing atlas. Upstairs, light only
// a few inhabited rooms and keep the printed curtains and blind profiles.
export function lightSign(shader){
  cafeLight(shader,fascia)
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(cafeNight>0.){
      vec3 p=shopPoint(vViewPosition);
      vec3 ink=diffuseColor.rgb;
      vec3 lit;
      if(vMapUv.y>.76){
        lit=ink*vec3(1.,.87,.64)*(.97+1.16*signLamp(p));
      }else if(vMapUv.x<.374){
        float hot=1.-smoothstep(.06,.73,length(p.yz-vec2(4.97,1.42)));
        lit=ink*vec3(1.55,1.27,.92)*(.93+.72*hot);
      }else if(vMapUv.y>.34){
        lit=ink*vec3(1.28,.91,.48);
      }else{
        float sampleIndex=floor((vMapUv.x*2048.-776.)/211.);
        float litRoom=step(2.5,mod(sampleIndex+2.*step(8.,p.y),6.));
        float glass=dot(ink,vec3(.27,.61,.12));
        float windowY=abs(p.y-(6.32+step(8.,p.y)*3.094));
        lit=glass*vec3(1.58,.846,.356)*litRoom*(1.12-.64*windowY);
      }
      outgoingLight+=lit*evening();
    }
    #include <opaque_fragment>
  `)
}

export function lightPaper(shader){
  cafeLight(shader)
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(cafeNight>0.){
      vec3 p=shopPoint(vViewPosition);
      float lamp=.34;
      if(p.z< -8.){
        float offset=min(abs(p.x),abs(abs(p.x)-1.615));
        vec2 d=vec2(offset*.58,p.y-3.16);
        lamp+=.31/(.51+dot(d,d));
      }else if(abs(p.x)>4.){
        lamp+=.29*(1.-smoothstep(1.84,2.91,p.y));
      }
      outgoingLight+=diffuseColor.rgb*vec3(1.,.74,.446)*evening()*lamp;
    }
    #include <opaque_fragment>
  `)
}
