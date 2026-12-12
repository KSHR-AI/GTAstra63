import * as T from 'three'
import {weathering} from './street-grit.js'
import {cafeLight,shopLamps} from './cafe-light.js'

// R and G are perceptual roughness and metalness. B selects a texture
// channel. The last byte is the strength of the incandescent surfaces.
export const finishes={
  matte:[195,0,0,0],wall:[221,0,1,0],wood:[103,0,2,0],marble:[76,0,3,0],
  leather:[138,0,4,0],tile:[92,0,5,0],brass:[68,219,6,0],metal:[52,231,6,0],
  glass:[20,0,0,0],ceramic:[66,0,0,0],glow:[115,0,0,255]
}

function grain(){
  const n=256,bytes=new Uint8ClampedArray(4*n*n)
  let seed=18766
  const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const field=weathering(n,rand,[[64,60],[16,27],[4,12],[1,6]])
  for(let i=0;i<field.length;i++){
    const y=i>>8,x=i%256,f=field[i]
    const ring=y*.58905+Math.sin(x*.04909)*.66+f*.03
    const vein=Math.sin(x*.09817+y*.02454+f*.064)
    bytes[i*4]=127+f*.59+(rand()-.5)*138
    bytes[i*4+1]=127+f*.38+Math.sin(ring)*26+Math.sin(ring*4)*16+rand()*24-12
    bytes[i*4+2]=178+f*.65-110*Math.exp(-12*Math.abs(vein))
    bytes[i*4+3]=rand()*255
  }
  const map=new T.DataTexture(new Uint8Array(bytes.buffer),n,n)
  map.name='Plaster, walnut, marble and stipple'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// Use metre coordinates on the dominant axis for the small primitives,
// including the moving door. LOD derivatives stay outside divergent paths.
const finish=`
  #include <color_fragment>
  vec3 p=shopCoord;
  vec3 a=abs(shopNormal);
  vec2 uv=a.y>=max(a.x,a.z) ? p.xz : a.z>a.x ? p.xy : p.zy;
  int kind=int(shopSurface.b*255.+.5);
  vec2 scale=kind==2?vec2(.72,2.46):kind==3?vec2(.62):vec2(1.38);
  vec4 field=texture2D(cafeGrain,uv*scale);
  float bump=field.r-.5;
  float stain=kind==2?(field.g-.5)*.94:kind==3?(field.b-.7)*.74:
    kind==4?bump*.31:kind==1?bump*.43:kind==6?bump*.12:bump*.085;
  diffuseColor.rgb*=1.+stain;
  if(kind==5){
    // Inlaid black diamonds between octagonal, lightly crazed cream tiles.
    vec2 tile=abs(fract(uv*3.5+vec2(.5,0.))-.5);
    float edge=tile.x+tile.y;
    float seal=min(.5-max(tile.x,tile.y),abs(edge-.787));
    vec3 enamel=mix(diffuseColor.rgb,vec3(.037,.069,.06),smoothstep(.782,.79,edge));
    vec2 frame=abs(p.xz+vec2(0.,2.6));
    float border=max(frame.x-2.03,frame.y-1.93);
    if(abs(abs(border)-.067)<.014 || abs(border)<.037)enamel=vec3(.045,.089,.073);
    diffuseColor.rgb=mix(vec3(.152,.13,.10),enamel,smoothstep(.001,.014,seal));
    diffuseColor.rgb*=1.+bump*.30;
    bump+=smoothstep(.001,.016,seal)*.5;
  }
  totalEmissiveRadiance+=diffuseColor.rgb*shopSurface.a*(3.2+1.61*evening());
`

// A diffuse light field shared by the whole room. Direct sunset and its
// moving shadows still come from the normal city pass. Tint the residual
// sky near each of the brass pendants and let it fall off toward the back.
const light=`
  #include <aomap_fragment>
  if(p.z<.0 && p.y<3.82){
    float deep=smoothstep(-.02,3.5,-p.z);
    vec3 L=vec3(2.58*round(p.x/2.58),2.68,-5.22)-p;
    vec3 booth=vec3(3.61,2.49,-2.61+.81*sign(p.z+2.61))-vec3(abs(p.x),p.y,p.z);
    booth.x*=sign(p.x);
    vec3 N=normalize(shopNormal);
    // Blend light pools at the edge of the bar. Using only the nearest
    // bulb here leaves a visible seam across the side walls.
    float bar=(.21+.79*max(0.,dot(normalize(L),N)))/(1.+dot(L,L));
    float seat=(.21+.79*max(0.,dot(normalize(booth),N)))/(1.+dot(booth,booth));
    float bulb=mix(bar,seat,smoothstep(-2.,2.,dot(L,L)-dot(booth,booth)));
    float back=smoothstep(6.6,8.7,-p.z);
    float bounce=1.-.52*deep+.17*max(0.,N.z);
    float rim=min(4.83-abs(p.x),p.z+8.7);
    float ao=mix(.58,1.,smoothstep(.0,.67,min(rim,p.y)+.5*abs(N.y)));
    if(kind==5){
      float boothShadow=smoothstep(2.14,3.95,abs(p.x));
      float contact=smoothstep(3.9,5.04,-p.z);
      ao*=1.-.68*max(contact,boothShadow);
    }
    vec3 lightPool=vec3(1.,.64,.32)*(bulb*2.6+.51*back+.11*deep);
    if(cafeNight>0.)lightPool=mix(lightPool,roomLight(p,N),evening());
    reflectedLight.indirectDiffuse*=bounce*ao;
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*lightPool*ao*(1.-metalnessFactor);
    reflectedLight.indirectSpecular*=mix(vec3(.82),vec3(.66,.44,.30),deep)*ao;
    reflectedLight.indirectSpecular+=lightPool*material.specularColor*.5;
    if(kind==6 || kind==3){
      vec3 ray=(vec4(reflect(-geometryViewDir,normal),0.)*viewMatrix).xyz;
      vec3 R=vec3(ray.z,ray.y,-ray.x);
      float lamp=pow(max(.0,dot(normalize(L),R)),67.);
      float sky=max(0.,R.z+.27)*smoothstep(.0,.36,1.-abs(R.y));
      reflectedLight.indirectSpecular+=(1.-evening())*material.specularColor*
        (lamp*vec3(3.2,2.4,1.58)+sky*vec3(.76,.86,1.0));
    }
    if(cafeNight>0. && (kind==6 || kind==3 || kind==5)){
      vec3 r=shopDir(reflect(-geometryViewDir,normal));
      float reflected=lampImages(p,r,kind==5?.024:.009);
      reflectedLight.indirectSpecular+=material.specularColor*ao*evening()*reflected*vec3(3.4,2.23,1.12);
    }
  }
  if(cafeNight>0. && p.z>-.28 && p.y<6.1){
    vec3 q=shopPoint(vViewPosition);
    vec3 light=streetLight(q)*smoothstep(-.28,-.08,p.z)*(1.-smoothstep(5.53,6.1,p.y));
    // Match the falloff on the surrounding sidewalk at the ramp's lip.
    if(kind==1 && p.z>.0 && p.y<.02){
      vec3 ray=vec3(0.,2.02,.4)-q;
      float power=.72*(.4+.75*max(.0,dot(normalize(ray),shopNormal)))/(1.+.42*dot(ray,ray));
      light=vec3(1.,.59,.30)*power*(1.-smoothstep(1.,4.5,abs(q.x)));
    }
    reflectedLight.indirectDiffuse+=light*evening()*diffuseColor.rgb*(1.-metalnessFactor);
    reflectedLight.indirectSpecular+=light*evening()*material.specularColor*.61;
  }
`

export function cafeMaterials(){
  const solid=new T.MeshStandardMaterial({vertexColors:true})
  solid.name='Sunset Coffee • millwork and inlays'
  const texture=grain()
  solid.onBeforeCompile=shader=>{
    cafeLight(shader,shopLamps)
    shader.uniforms.cafeGrain={value:texture}
    const vary='varying vec3 shopCoord,shopNormal; varying vec4 shopSurface;\n'
    shader.vertexShader=vary+'attribute vec4 finish;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      shopCoord=position;
      shopNormal=normal;
      shopSurface=finish;
    `)
    shader.fragmentShader=vary+'uniform sampler2D cafeGrain;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',finish)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(shopSurface.r+bump*.19,.09,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=shopSurface.g;')
      .replace('#include <aomap_fragment>',light)
  }
  const glass=new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.14,
    side:T.DoubleSide,depthWrite:false,roughness:.075,metalness:.34})
  glass.name='Sunset Coffee • plate glass'
  glass.forceSinglePass=true
  glass.onBeforeCompile=shader=>{
    cafeLight(shader,shopLamps)
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float glancing=1.-abs(dot(normalize(vViewPosition),normal));
      diffuseColor.a+=.43*glancing*glancing;
      outgoingLight+=reflectedLight.indirectSpecular*1.6;
      if(cafeNight>0.){
        vec3 p=shopPoint(vViewPosition);
        vec3 ray=shopDir(reflect(-geometryViewDir,normal));
        float opal=lampImages(p,ray,.004);
        vec3 toDoor=vec3(sign(p.x)*1.02,2.088,.397)-p;
        float lantern=glint(toDoor,ray,.008);
        outgoingLight+=evening()*vec3(1.,.675,.34)*(.093+2.13*opal+1.78*lantern);
      }
      #include <opaque_fragment>
    `)
  }
  return {solid,glass}
}
