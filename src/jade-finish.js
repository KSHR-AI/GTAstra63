import * as T from 'three'
import {night} from './daylight.js'
import {weathering} from './street-grit.js'
import {gateY,jadeLots} from './jade-layout.js'

// One linear texture for all the shop and gate batches. Rings and stone
// veins follow the same periodic field as the roughness of the varnish.
function patina(){
  const size=256,data=new Uint8ClampedArray(size*size*4)
  let seed=8517
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const field=weathering(size,random,[[64,43],[16,22],[4,11],[2,4]])
  for(let i=0;i<field.length;i++){
    const x=i%size,y=i>>8,n=field[i],dust=random()-.5
    const ring=y*Math.PI/8+Math.sin(x*Math.PI/64)*.78+n*.053
    const vein=Math.sin((3*x-y)*Math.PI/128+.063*n)
    data[i*4]=128+n+dust*141
    data[i*4+1]=128+.87*n+25*Math.sin(ring)+21*Math.sin(3*ring)+dust*39
    data[i*4+2]=167+.68*n-105*Math.exp(-10*Math.abs(vein))+dust*14
    data[i*4+3]=128+n
  }
  // Cross sections of beads and narrow tails in the rain. Wrap each
  // footprint across the texture border before mip filtering.
  for(let i=0;i<480;i++){
    const x=random()*size,y=random()*size,w=.65+random()**2*1.85,h=1.4+random()**5*22
    for(let j=-3;j<=h;j++)for(let k=-3;k<=3;k++){
      const u=(Math.floor(x)+k-x)/w,v=(Math.floor(y)+j-y)/(j>0?h:w)
      const inside=1-u*u-v*v
      if(inside<=0)continue
      const offset=((Math.floor(y)+j)&255)*size+((Math.floor(x)+k)&255)
      data[offset*4+3]+=220*u*inside
    }
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),size,size)
  map.name='Chinatown • limewash, grain, veins and rain'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// The three addresses in each run share the same straight grade.
// Evaluate it at the centre of a bay for the fittings and continuously
// along the wall for the dark contact band above the pavement.
function grade({y,base,side}){
  return 'vec2('+y.toFixed(5)+','+base(side,0).toFixed(5)+')'
}
const header=`
  varying vec3 jadePoint;
  uniform sampler2D jadeMap;
  uniform float jadeNight,jadeWet,jadeRain;
  float jadeLevel(float x,float z){
    vec2 line=x<120. ? (z<0.?${grade(jadeLots[7])}:${grade(jadeLots[1])})
                     : (z<0.?${grade(jadeLots[10])}:${grade(jadeLots[4])});
    return line.x+line.y*(z-sign(z)*30.);
  }
  float jadeLot(float z){
    return sign(z)*clamp(30.+10.4*round((abs(z)-30.)/10.4),19.6,40.4);
  }
  float lanternRow(float z){
    return sign(z)*clamp(19.5+7.*round((abs(z)-19.5)/7.),19.5,40.5);
  }
`

const surface=`
  #include <color_fragment>
  vec3 jp=jadePoint;
  vec3 jn=transformNormalByInverseViewMatrix(normalize(vNormal),viewMatrix);
  vec3 ja=abs(jn);
  vec2 juv=ja.y>=max(ja.x,ja.z)?jp.xz:ja.x>ja.z?jp.zy:jp.xy;
  int kind=int(jadeFinish.b*255.+.5);
  vec2 scale=kind==2?vec2(.68,2.28):kind==3?vec2(.59):vec2(1.43);
  vec4 detail=texture2D(jadeMap,juv*scale);
  vec4 wash=texture2D(jadeMap,juv*vec2(.61,.19));
  float fleck=detail.r-.5;
  float wear=wash.a-.5;
  float grain=kind==1?.47*fleck+.86*wear:kind==2?.94*(detail.g-.5):
              kind==3?.91*(detail.b-.63):kind==4?.38*fleck:
              kind==5?.17*fleck+.51*wear:.11*fleck+.3*wear;
  float centerZ=jadeLot(jp.z);
  vec3 shop=vec3(abs(jp.z-centerZ),jp.y-jadeLevel(jp.x,centerZ),abs(jp.x-120.)-14.66);
  float insideShop=smoothstep(-.19,.49,shop.z)*(1.-smoothstep(3.,3.65,shop.y));
  float film=jadeWet*saturate(.5+.57*jn.y+wear)*(1.-insideShop);
  float tarnish=jadeFinish.g*smoothstep(.115,.29,wear-.31*fleck);
  diffuseColor.rgb*=vec3(1.+grain)*(1.-film*.16);
  diffuseColor.rgb*=1.-tarnish*vec3(.54,.26,.17);

  // On the upper walls the fabric channel carries running bond. Filter
  // the bed and head joints separately as the view turns down the block.
  vec2 footprint=fwidth(juv);
  float rough=jadeFinish.r;
  if(kind==4 && ja.y<.001 && shop.z>-.08 && (shop.y>4.94 || shop.z>1.6 || ja.z>.999)){
    const vec2 pitch=vec2(.216,.076);
    vec2 course=juv/pitch;
    course.x+=.5*mod(floor(course.y),2.);
    vec2 brick=floor(course);
    float fired=fract(dot(fract(brick*vec2(.2737,.9187)),brick.yx+.37));
    vec2 edge=(fract(course+.5)-.5)*pitch;
    vec2 aa=max(.54*footprint,vec2(.001));
    vec2 gap=abs(edge)-(.0043+fleck*.003);
    vec2 joint=(1.-smoothstep(-aa,aa,gap))*(1.-smoothstep(.14*pitch,.82*pitch,footprint));
    float mortar=max(joint.x,joint.y);
    float fade=1.-smoothstep(.016,.091,max(footprint.x,footprint.y));
    float rim=sign(edge.y)*(1.-smoothstep(.004,.012,abs(edge.y)));
    diffuseColor.rgb*=1.+fade*((fired-.5)*vec3(.29,.38,.41)-rim*.24);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.171,.132)*(.91+fleck),mortar*.68);
    rough=.82+.12*mortar;
  }
  // Keep the occupied upstairs rooms below the brightness of a bulb.
  float dwelling=smoothstep(4.96,5.26,shop.y)*smoothstep(-1.28,-.86,shop.z);
  float lamp=mix(.16+2.55*jadeNight,.016+.79*jadeNight,dwelling);
  totalEmissiveRadiance+=diffuseColor.rgb*jadeFinish.a*lamp;
`

const light=`
  #include <aomap_fragment>
  float pavement=jadeLevel(jp.x,jp.z)-(.112*(abs(jp.x-120.)-14.66)*sign(jp.x-120.));
  float contact=smoothstep(.015,.39,jp.y-pavement);
  float ao=(.53+.47*contact)*(1.-.24*insideShop)*(1.-.19*max(0.,-jn.y));
  reflectedLight.indirectDiffuse*=ao;
  reflectedLight.indirectSpecular*=.56+.44*ao;

  // A soft pool beneath each canopy and two smaller opal door lights.
  vec3 pool=vec3(0.);
  const vec3 honey=vec3(1.,.606,.285);
  if(abs(shop.z)<2.5 && shop.y<5.8){
    vec3 sconce=shop-vec3(1.13,2.34,-.298);
    vec3 strip=shop-vec3(2.85,3.445,-.465);
    strip.x=max(0.,abs(strip.x)-1.24);
    float bulbs=.37/(.23+dot(sconce,sconce))+.54/(.56+dot(strip,strip));
    float coverage=1.-smoothstep(2.,2.5,abs(shop.z));
    float displayCase=insideShop*smoothstep(.72,1.54,shop.x)*(1.-smoothstep(4.18,4.74,shop.x));
    pool=honey*coverage*(bulbs*(.19+jadeNight)+displayCase*(.4+.54*jadeNight));
  }
  if(jadeNight>.0){
    // Return from the outermost silk lantern on the neighbouring bays.
    float row=lanternRow(jp.z);
    vec3 silk=vec3(shop.z+3.38,jp.y-jadeLevel(jp.x,row)-7.4-.32*sign(jp.x-120.),jp.z-row);
    pool+=jadeNight*vec3(1.9,.182,.052)/(3.+dot(silk,silk));
    // Concealed downlights under the lintel. The two outer spans sit
    // lower on the hill and cast a red return onto the columns.
    vec3 gate=abs(jp-vec3(120.,${gateY.toFixed(5)},45.));
    if(gate.z<4.){
      float outer=step(8.95,gate.x);
      vec3 bulb=gate-vec3(mix(min(6.,3.*round(gate.x/3.)),11.045,outer),mix(6.16,4.21,outer),0.);
      vec3 plaque=gate-vec3(0.,7.6,1.);
      plaque.x=max(0.,plaque.x-1.82);
      vec2 post=vec2(min(abs(gate.x-8.95),abs(gate.x-13.14)),gate.z);
      float gold=.9/(1.+dot(bulb,bulb))+.63/(1.+dot(plaque,plaque));
      float red=.52/(1.+dot(post,post)+.11*gate.y*gate.y);
      pool+=jadeNight*(1.-smoothstep(2.,4.,gate.z))*(gold*honey+red*vec3(1.,.225,.08));
    }
  }
  float grazing=1.-saturate(dot(normal,geometryViewDir));
  float lip=grazing*grazing*(1.-material.roughness);
  reflectedLight.indirectDiffuse+=pool*material.diffuseContribution*ao;
  reflectedLight.indirectSpecular+=material.specularColorBlended*
    (pool*(.62+lip)+honey*(.08+.69*lip)*(.49+.51*jadeNight));
`

const pane=`
  // A much thinner film below the awnings than on the upper floors.
  vec3 jp=jadePoint;
  vec3 jn=transformNormalByInverseViewMatrix(normal,viewMatrix);
  vec2 juv=vec2(abs(jn.x)>abs(jn.z)?jp.z:jp.x,jp.y);
  float bead=texture2D(jadeMap,juv*vec2(2.71,1.02)).a-.5;
  float exposure=smoothstep(3.81,5.12,jp.y-jadeLevel(jp.x,jadeLot(jp.z)));
  float water=jadeRain*bead*(.47+.53*exposure);
  normal=normalize(normal+mat3(viewMatrix)*vec3(jn.z,0.,-jn.x)*(.45*water));
`
const reflections=`
  float glancing=1.-saturate(dot(normal,geometryViewDir));
  diffuseColor.a+=.36*glancing*glancing+.035*jadeWet+.13*abs(water);
  outgoingLight=totalDiffuse*.29+totalSpecular*(2.36-1.3*glancing);
  // The sky panorama contains the daytime street. Intersect the ray
  // with the opposite shopfront to add lit fascias after sunset.
  if(jadeNight>0.){
    vec3 ray=transformDirectionByInverseViewMatrix(reflect(-geometryViewDir,normal),viewMatrix);
    float inward=-sign(jp.x-120.)*ray.x;
    vec3 hit=jp+ray*(28.6/max(.28,inward));
    float z=jadeLot(hit.z);
    vec2 q=vec2(abs(hit.z-z),hit.y-jadeLevel(hit.x,z));
    float frontage=1.-smoothstep(4.44,5.22,q.x);
    float fascia=1.-smoothstep(.37,.85,abs(q.y-4.3));
    vec2 lamp=q-vec2(1.13,2.34);
    vec3 light=vec3(1.,.176,.059)*fascia*.57+vec3(1.,.67,.29)*.27/(.19+dot(lamp,lamp));
    vec3 middle=jp+ray*(abs(jp.x-120.)/max(.28,inward));
    float row=lanternRow(middle.z);
    float height=.5*(jadeLevel(105.34,row)+jadeLevel(134.66,row))+5.89;
    vec2 silk=middle.zy-vec2(row,height);
    float lampImage=1./(1.+4.4*dot(silk,silk));
    outgoingLight+=(light*frontage+vec3(1.3,.102,.023)*lampImage*lampImage)*
      jadeNight*smoothstep(.28,.54,inward);
  }
  #include <opaque_fragment>
`

export function jadeFinish(scene){
  const {weather={}}=scene.userData
  const shared={jadeMap:{value:patina()},jadeNight:night,
    jadeWet:weather.wet??{value:0},jadeRain:weather.rain??{value:0}}
  function world(shader){
    Object.assign(shader.uniforms,shared)
    shader.vertexShader='varying vec3 jadePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      jadePoint=(modelMatrix*vec4(position,1.)).xyz;
    `)
    shader.fragmentShader=header+shader.fragmentShader
  }
  const solid=new T.MeshStandardMaterial({vertexColors:true})
  solid.name='Chinatown • lacquer, stone and gilt'
  solid.onBeforeCompile=shader=>{
    world(shader)
    const varying='varying vec4 jadeFinish;\n'
    shader.vertexShader=varying+'attribute vec4 finish;\n'+shader.vertexShader
      .replace('#include <color_vertex>','#include <color_vertex>\njadeFinish=finish;')
    shader.fragmentShader=varying+shader.fragmentShader
      .replace('#include <color_fragment>',surface)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp(rough+.18*fleck+.26*tarnish-film*(.071+.28*rough),.115,1.);
      `)
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=jadeFinish.g-.51*tarnish;')
      .replace('#include <aomap_fragment>',light)
  }
  const glass=new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.096,
    side:T.DoubleSide,depthWrite:false,roughness:.094,metalness:.19})
  glass.name='Chinatown • display and sash glass'
  glass.forceSinglePass=true
  glass.onBeforeCompile=shader=>{
    world(shader)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <normal_fragment_maps>',pane)
      .replace('#include <opaque_fragment>',reflections)
  }
  return {solid,glass}
}
