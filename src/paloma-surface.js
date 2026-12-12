import * as T from 'three'
import {night} from './daylight.js'
import {weathering} from './street-grit.js'
import {houseX,houseY,houseZ} from './paloma-layout.js'

function repeat(bytes,name){
  const map=new T.DataTexture(new Uint8Array(bytes.buffer),256,256)
  map.name=name
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// Fold an octant of the rosette into a repeat. The pile and all the
// narrow gold threads filter together, including down the long aisle.
function thread(x,y){
  const u=Math.max(x,y),v=Math.min(x,y),d=u+v
  const gilt=0xd69a4c,jade=0x38878a,ink=0x0c303e
  const ray=Math.min(v,(u-v)*.7071)
  const ring=Math.max(u,d*.7071)
  if(ring<.075)return ring<.036?gilt:ink
  if(ring<.09)return gilt
  if(ring+ray*3.6<.32)return ray<.011?gilt:0x905e36
  if(ring+ray*1.46<.285)return jade
  if(ring<.266)return ink
  if(Math.abs(d-.42)<.007 || Math.abs(d-.58)<.007)return jade
  const gem=Math.abs(d-.5)+Math.min(u-v,2*v)
  if(gem<.078)return gem<.035?gilt:ink
  if(Math.abs(d-.5)<.008)return 0xb78042
  if(d>.67){
    const spark=.5-u
    if(1.-d+spark*3.<.25)return 0x4d9590
    if(d>.90)return gilt
    if(d<.69)return ink
  }
  return Math.abs(d-.5)<.08?0x103f4d:0x195765
}

function textiles(){
  const grain=new Uint8ClampedArray(256*256*4),rug=new Uint8ClampedArray(grain.length)
  let seed=13751
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const noise=weathering(256,random,[[64,47],[16,26],[4,14],[1,9]])
  for(let i=0;i<noise.length;i++){
    const x=i%256,y=i>>8,f=noise[i],fibre=random()-.5
    const vein=Math.sin((x*4+y)*Math.PI/128+f*.057)
    const burl=y*Math.PI/8+f*.088+Math.sin(x*Math.PI/64)
    grain[i*4]=128+f*.84+fibre*165
    grain[i*4+1]=128+f*.91+Math.sin(burl)*23+Math.sin(3*burl)*22+fibre*33
    grain[i*4+2]=172+f*.88-118*Math.exp(-11*Math.abs(vein))
    grain[i*4+3]=128+f+Math.cos((x-y)*Math.PI/2)*25+fibre*121
    const dye=thread(Math.abs(x-127.5)/256,Math.abs(y-127.5)/256)
    const pile=1+f*.0011+fibre*.32
    rug[4*i]=(dye>>16)*pile
    rug[4*i+1]=(dye>>8&255)*pile
    rug[4*i+2]=(dye&255)*pile
    rug[4*i+3]=255
  }
  const carpet=repeat(rug,'Paloma • peacock and gold')
  carpet.colorSpace=T.SRGBColorSpace
  carpet.anisotropy=4
  return {carpet:{value:carpet},grain:{value:repeat(grain,'Paloma • fibres, walnut and stone')}}
}

const vary=`
  varying vec3 room,faceNormal,dye;
  varying vec2 localUV;
  varying vec4 finishData;
`
const vertexShader=vary+`
  attribute vec4 finish;
  uniform vec3 origin;
  void main(){
    vec4 world=modelMatrix*vec4(position,1.);
    room=world.xyz-origin;
    vec3 a=abs(normal);
    localUV=a.y>=max(a.x,a.z)?position.xz:a.x>a.z?position.zy:position.xy;
    faceNormal=mat3(modelMatrix)*normal;
    dye=color;
    finishData=finish;
    gl_Position=projectionMatrix*viewMatrix*world;
  }
`

// Trace just the bright elements of the room from a polished edge.
// Widen the reflected image with both roughness and travel distance.
const reflection=vary+`
  uniform vec3 origin,spill;
  uniform float night,entry,lightsDown;
  const vec3 amber=vec3(1.,.54,.216);
  // Fade only the house lights. Keep screen reflections and the edge
  // of the pavement on their own exposure during a screening.
  float houseLight(vec3 p){
    return 1.-.84*lightsDown*smoothstep(2.,3.6,p.x+p.z);
  }
  vec3 images(vec3 p,vec3 r,float blur){
    float s=max(0.,9.30-p.x)/max(.01,r.x);
    vec2 frame=abs(p.yz+s*r.yz-vec2(2.35,4.93))-vec2(1.55,3.41);
    float w=.024+blur*s;
    float film=(1.-smoothstep(-w,w,max(frame.x,frame.y)))*smoothstep(.01,.12,r.x);
    float t=(4.645-sign(r.z)*(p.z-4.93))/max(.01,abs(r.z));
    vec2 wall=abs(p.xy+t*r.xy-vec2(4.93,2.56));
    vec2 light=vec2(min(wall.x,abs(wall.x-2.23)),max(0.,wall.y-.28));
    float q=dot(light,light)/(.019+t*t*blur*blur);
    float lamp=2.9/((1.+q)*(1.+q));
    float h=max(0.,4.98-p.y)/max(.01,r.y);
    float radius=length(p.xz+h*r.xz-4.93);
    float band=min(abs(radius-2.75),abs(radius-1.25))/(.07+h*blur);
    float cove=smoothstep(.01,.18,r.y)/ (1.+band*band);
    return spill*film*1.42+vec3(1.,.68,.36)*(lamp+cove*.85)*houseLight(p);
  }
`
const display=`
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
const glassShader=reflection+`
  void main(){
    vec3 v=normalize(cameraPosition-origin-room);
    vec3 n=normalize(faceNormal);
    float edge=1.-min(1.,abs(dot(n,v)));
    vec3 glint=images(room,reflect(-v,n),.029);
    float a=.103+.45*edge*edge+.21*min(1.,glint.r);
    gl_FragColor=vec4(dye*vec3(.27,.26,.24)*houseLight(room)+glint*.79,a);
`+display

const lighting=`
  float pool(vec3 d,vec3 n){
    float dd=dot(d,d);
    return (.23+.77*max(0.,dot(n,d)*inversesqrt(dd+.008)))/(.29+dd);
  }
  // Integrate the nearer bank of opal sconces, with the farther
  // bank fading into the indirect light at the centre of the room.
  vec3 irradiance(vec3 p,vec3 n){
    vec3 d=p-vec3(4.93,2.56,4.93);
    float z=abs(d.z);
    vec3 lamp=vec3(-d.x,-d.y*.73,sign(d.z)*(4.48-z));
    vec3 pitch=vec3(2.23,0.,0.);
    float wall=pool(lamp,n)+pool(lamp+pitch,n)+pool(lamp-pitch,n);
    wall*=smoothstep(0.,2.3,z);
    // Light rising out of the fluted shades fans across the panels.
    float dx=min(abs(d.x),abs(abs(d.x)-2.23));
    float spread=.27+.46*abs(d.y);
    float fan=1.-smoothstep(.18*spread,spread,dx);
    float washWall=fan*smoothstep(4.,4.72,z)/(1.+.65*d.y*d.y);
    float radius=length(d.xz);
    vec2 band=vec2(min(abs(radius-2.75),abs(radius-1.25)),4.99-p.y);
    float cove=.38/(.24+dot(band,band));

    vec3 foot=vec3(8.42,.39,4.93+.58*clamp(round(d.z/.58),-7.,7.))-p;
    vec3 fin=vec3(8.42,clamp(p.y,1.15,4.15),4.93+sign(d.z)*4.35)-p;
    float stage=.34*pool(foot,n)+.65*pool(fin,n)*smoothstep(2.,4.,z);
    float counter=.85*pool(vec3(.72,1.77,6.94)-p,n)+.56*pool(vec3(.57,1.32,8.52)-p,n);
    vec3 bounce=vec3(.121,.113,.115)*(.94+.34*n.y);
    bounce+=amber*(.055+wall*1.09+washWall*1.05+cove+stage+counter);
    bounce*=houseLight(p);

    // Large, diffuse screen. The colour follows the film even on a
    // frame that is mostly out of sight from the current camera.
    vec3 screen=vec3(9.3,2.35,4.93)-p;
    float front=smoothstep(-.32,.51,screen.x);
    float distance2=dot(screen,screen);
    float cosine=max(0.,dot(n,screen)*inversesqrt(.08+distance2));
    bounce+=spill*front*(.24+.98*cosine)*(1.+.25*lightsDown)/(1.+.055*distance2);
    vec3 door=vec3(1.24,1.42,1.24)-p;
    float width=abs(p.x-p.z)*.7071;
    float wash=(1.-smoothstep(.66,2.01,width))*(.45+.55*entry);
    bounce+=mix(vec3(1.,.92,.82),amber*.29,night)*(wash+.18)*1.44*pool(door,n)*houseLight(p);
    float outside=1.-smoothstep(1.86,2.66,p.x+p.z);
    bounce+=mix(vec3(.95,.92,.86),amber*.18,night)*outside*(.6+.4*n.y);
    return bounce;
  }

  float contact(vec3 p,vec3 n){
    vec3 edge=vec3(4.84,2.7,4.84)-abs(p-vec3(4.93,2.7,4.93))+.62*abs(n);
    float gap=min(edge.x,min(edge.y,edge.z));
    return mix(1.,.46+.54*smoothstep(0.,.6,gap),smoothstep(1.94,2.8,p.x+p.z));
  }
  float floorShadow(vec3 p){
    float z=abs(p.z-4.93);
    float dx=abs(p.x-4.38);
    float row=min(dx,abs(dx-1.3));
    float seat=max(row-.32,abs(z-2.11)-1.36);
    float dz=abs(mod(z-.75+.34,.68)-.34);
    float leg=length(vec2(max(0.,row-.14),dz))+.9*max(0.,abs(z-2.11)-1.36);
    float cart=max(p.x-1.04,abs(p.z-7.76)-1.5);
    vec2 wheel=abs(p.xz-vec2(.635,7.76))-vec2(.37,1.085);
    float ao=smoothstep(-.13,.45,min(seat,min(cart,8.36-p.x)));
    return (.19+.81*ao)*(.32+.68*smoothstep(.02,.17,min(leg,length(wheel))));
  }
  // The counter is one slab. Only the marble below the paper cups
  // and the brass-edged displays needs these small contact shadows.
  float counterShadow(vec2 p){
    float tubs=min(length(p-vec2(.458,7.694)),length(p-vec2(.635,7.837)));
    tubs=min(tubs,length(p-vec2(.818,7.664)))-.076;
    float cups=min(length(p-vec2(.445,8.053)),length(p-vec2(.633,8.134)));
    cups=min(cups,min(length(p-vec2(.785,8.005)),length(p-vec2(.94,8.167))))-.042;
    float display=min(max(p.x-.99,abs(p.y-6.94)-.56),max(p.x-.87,abs(p.y-8.72)-.46));
    return .27+.73*smoothstep(-.014,.096,min(min(tubs,cups),display));
  }
`

const solidShader=reflection+lighting+`
  uniform sampler2D grain,carpet;

  void main(){
    vec3 p=room,n=normalize(faceNormal),v=normalize(cameraPosition-origin-p);
    int kind=int(finishData.b*255.+.5);
    vec2 scale=kind==2?vec2(.71,2.58):kind==3?vec2(.63):vec2(1.6);
    vec4 field=texture2D(grain,localUV*scale)-.5;
    float relief=kind==2?field.g*1.18:kind==3?(field.b-.16)*.82:
      kind==4?field.a*.64:kind==1?field.r*.42:field.r*.13;
    vec3 albedo=dye*(1.+relief);
    float ao=contact(p,n);
    float rim=1.-clamp(dot(n,v),0.,1.);
    vec3 light=irradiance(p,n);
    float metal=finishData.g;
    float rough=finishData.r;
    vec2 dx=dFdx(p.xz),dy=dFdy(p.xz);

    if(kind==3 && p.x<1.06 && p.z>6.18)ao*=counterShadow(p.xz);
    if(kind==5){
      // Bind the two seating blocks in gold, leaving a central runner.
      vec2 pos=abs(p.xz-4.93);
      vec2 uvRug=(p.xz-4.93)/.84+.5;
      vec3 weave=textureGrad(carpet,uvRug,dx/.84,dy/.84).rgb;
      vec2 bounds=abs(vec2(p.x-4.38,pos.y-2.11))-vec2(2.04,1.49);
      float trim=abs(max(bounds.x,bounds.y));
      vec2 footprint=abs(dx)+abs(dy);
      float aa=clamp((bounds.x>bounds.y?footprint.x:footprint.y)*.46,.001,.031);
      float braid=min(trim-.013,abs(trim-.054)-.005);
      weave=mix(vec3(.007,.032,.047),weave,smoothstep(.074-aa,.074+aa,trim));
      weave=mix(weave,vec3(.59,.312,.098),1.-smoothstep(-aa,aa,braid));
      albedo=weave*(1.+field.a*.48);
      ao*=floorShadow(p);
      rough=.91;
    }
    vec3 radiance=albedo*light*(1.-.79*metal);
    if(kind==4){
      // Short velvet pile catches light on the rolled edges of each
      // backrest and the grazing folds of the stage curtain.
      radiance+=light*(.074+albedo*.52)*rim*rim*(1.+field.a*.58);
    }else if(rough<.5){
      vec3 ray=reflect(-v,n);
      vec3 reflected=images(p,ray,.018+rough*rough*.74);
      vec3 tint=mix(vec3(.034),albedo,metal);
      vec3 fresnel=mix(tint,vec3(1.),rim*rim*rim*rim*rim);
      // Soft shoulder around the long reflected cove above the seats.
      float edge=ray.y-.41;
      float glint=.49/(1.+132.*edge*edge);
      reflected+=light*(.13+.23*max(0.,ray.y))+vec3(1.,.73,.45)*(.035+.127*abs(ray.z)+glint)*houseLight(p);
      radiance+=reflected*fresnel*(1.-rough*.84);
    }
    radiance*=ao;
    bool projector=p.x<.4 && abs(p.y-3.95)<.25;
    float dimmer=(projector || p.x+p.z<3.)?1.:houseLight(p);
    radiance+=dye*finishData.a*(2.48-.96*rim*rim)*dimmer;
    gl_FragColor=vec4(radiance,1.);
`+display

export function palomaMaterials(){
  const spill=new T.Color(.38,.17,.09),entry={value:0},lightsDown={value:0}
  const uniforms={origin:{value:new T.Vector3(houseX,houseY,houseZ)},night,entry,lightsDown,spill:{value:spill}}
  const shared={vertexShader,vertexColors:true}
  const solid=new T.ShaderMaterial({...shared,name:'PalomaMillwork',
    uniforms:{...uniforms,...textiles()},fragmentShader:solidShader})
  const glass=new T.ShaderMaterial({...shared,name:'PalomaGlass',uniforms,
    fragmentShader:glassShader,transparent:true,depthWrite:false,side:T.DoubleSide})
  glass.forceSinglePass=true
  return {solid,glass,spill,entry,lightsDown}
}
