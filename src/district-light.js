import {installInversion} from './hyde-inversion.js'
import {DataTexture,FloatType,Matrix4,RedFormat,ShaderChunk,Vector3} from 'three'
import {staticView} from './visibility.js'
import {streetLamps} from './street-lamps.js'
import {receiveHeadlights} from './headlights.js'
import {night,sunset,fixedArc} from './daylight.js'
import {cycleMix} from './city-time.js'
import {solarShadow} from './solar-blocks.js'
import {actorSpill} from './wharf-light.js'
import {streetShade,diffuseSky} from './street-shade.js'
import {cafeX,cafeY,cafeZ} from './cafe-layout.js'

// The moving shadow camera resolves handrails and leaves at street level.
// Beyond it pack the two static projections into one sampler. Low rays
// need half as many vertical rows as afternoon sunlight. Crossing dusk
// blends distant shadows without rebuilding either map while driving.
export function buildingDepth(walls,sun,low){
  const width=1536,rows=sun.y>.6?width:width/2,height=rows+(low?width/4:0)
  const data=new Float32Array(width*height).fill(-1000)
  const matrix=projectWalls(walls,sun,data,width,rows)
  const evening=low ? projectWalls(walls,low,data.subarray(rows*width),width,height-rows) : matrix
  const texture=new DataTexture(data,width,height,RedFormat,FloatType)
  texture.name='Building shadow depths'
  texture.needsUpdate=true
  return {matrix,texture,evening,rows}
}

function projectWalls(walls,sun,data,width,height){
  // At noon the projection runs down the grade. Include Reservoir Avenue
  // while retaining the north waterfront in the same 896 m square.
  const wide=896,high=wide*height/width,center=sun.y>.6?-12:44
  const step=wide/width
  const u=new Vector3().crossVectors(new Vector3(0,1,0),sun).normalize()
  const v=new Vector3().crossVectors(sun,u)
  const matrix=new Matrix4().set(
    u.x/wide,u.y/wide,u.z/wide,.5,
    v.x/high,v.y/high,v.z/high,.5-center/high,
    sun.x,sun.y,sun.z,0, 0,0,0,1)
  const du=u.clone().multiplyScalar(step),dv=v.clone().multiplyScalar(step)
  const start=u.clone().multiplyScalar((step-wide)/2).addScaledVector(v,(step-high)/2+center)
  const inv=new Vector3(1/sun.x,1/sun.y,1/sun.z)
  const midpoint=new Vector3(),size=new Vector3(),o=new Vector3()
  const absU=new Vector3(...u.toArray().map(Math.abs)),absV=new Vector3(...v.toArray().map(Math.abs))
  for(const wall of walls){
    wall.getCenter(midpoint).applyMatrix4(matrix)
    wall.getSize(size).multiplyScalar(.5/step)
    const x=midpoint.x*width,y=midpoint.y*height
    const dx=size.dot(absU),dy=size.dot(absV)
    const left=Math.max(0,Math.floor(x-dx)),right=Math.min(width,Math.ceil(x+dx))
    const bottom=Math.max(0,Math.floor(y-dy)),top=Math.min(height,Math.ceil(y+dy))
    const {min,max}=wall
    // Intersect parallel light rays with each slab, keeping the face
    // closest to the sun. Either daylight preset has a positive elevation.
    const x0=inv.x>0?min.x:max.x,x1=inv.x>0?max.x:min.x
    const z0=inv.z>0?min.z:max.z,z1=inv.z>0?max.z:min.z
    for(let j=bottom;j<top;j++){
      o.copy(start).addScaledVector(dv,j).addScaledVector(du,left)
      const lo=(min.y-o.y)*inv.y,hi=(max.y-o.y)*inv.y
      for(let i=left;i<right;i++,o.x+=du.x,o.z+=du.z){
        const exit=Math.min(hi,(x1-o.x)*inv.x,(z1-o.z)*inv.z)
        const index=j*width+i
        if(exit>data[index] && exit>=Math.max(lo,(x0-o.x)*inv.x,(z0-o.z)*inv.z))data[index]=exit
      }
    }
  }
  return matrix
}

const lighting=ShaderChunk.lights_fragment_begin.replace(
  /getShadow\( directionalShadowMap[^)]+\)/,
  'districtSun($&, vDirectionalShadowCoord[ i ], nonPerturbedNormal)'
)
const declarations=`
varying vec3 districtPoint;
uniform sampler2D buildingDepth,marineField,skyMask;
uniform mat4 buildingProjection,eveningProjection;
uniform int dayRows;
uniform float horizonWeight,presetHorizon,districtCycle;
uniform vec3 lightBearing;
uniform float marineMist,marineClock;
uniform float afterDark,streetWet,skyCover;

float wallSun(float local,mat4 projection,ivec2 size,int row){
  vec3 p=(projection*vec4(districtPoint,1.)).xyz;
  vec2 samplePoint=p.xy*vec2(size)-.5;
  ivec2 a=ivec2(floor(samplePoint));
  if(any(lessThan(a,ivec2(0))) || any(greaterThanEqual(a+1,size)))return local;
  a.y+=row;
  vec4 depths=vec4(texelFetch(buildingDepth,a,0).r,
    texelFetch(buildingDepth,a+ivec2(1,0),0).r,
    texelFetch(buildingDepth,a+ivec2(0,1),0).r,
    texelFetch(buildingDepth,a+1,0).r);
  vec4 shadow=smoothstep(vec4(.95),vec4(2.45),depths-p.z);
  vec2 part=fract(samplePoint);
  vec2 rows=mix(shadow.xz,shadow.yw,part.x);
  return 1.-.88*mix(rows.x,rows.y,part.y);
}

${solarShadow}
float districtSun(float local,vec4 uvw,vec3 face){
  vec3 edge=abs(uvw.xyz/uvw.w*2.-1.);
  float farWeight=smoothstep(.72,.975,max(max(edge.x,edge.y),edge.z));
  if(farWeight<=0.)return local;
  float moving=0.;
  if(districtCycle>0.){
    moving=blockSun((vec4(face,0.)*viewMatrix).xyz);
    if(districtCycle>=1.)return mix(local,moving,farWeight);
  }
  ivec2 bounds=textureSize(buildingDepth,0);
  float evening=bounds.y>dayRows?presetHorizon:0.;
  float farSun=0.;
  if(evening<1.)farSun=(1.-evening)*wallSun(local,buildingProjection,ivec2(bounds.x,dayRows),0);
  if(evening>0.)farSun+=evening*wallSun(local,eveningProjection,ivec2(bounds.x,bounds.y-dayRows),dayRows);
  if(districtCycle>0.)farSun=mix(farSun,moving,districtCycle);
  return mix(local,farSun,farWeight);
}
`

// Low cloud moves along the shoreline. Sample halfway between the surface
// and the eye so the bank stays anchored in the world during a camera pan.
const fog=`
#if defined(USE_FOG) && !defined(FOG_EXP2)
  float distanceInMist=vFogDepth;
  if(marineMist>0.){
    vec3 midRay=(districtPoint+cameraPosition)*.5;
    float bank=texture2D(marineField,midRay.xz*.00162+marineClock*vec2(-.0017,.00069)).r;
    float altitude=smoothstep(4.,76.,midRay.y);
    distanceInMist*=1.+marineMist*(.52*(bank-.48)+.13-.24*altitude);
  }
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(fogNear,fogFar,distanceInMist));
  if(vFogDepth>8. && afterDark<1. && skyCover<1.){
    vec3 ray=normalize(districtPoint-cameraPosition);
    float sunSide=max(0.,dot(ray,lightBearing));
    float glow=1./(1.+16.*(1.-sunSide));
    float depth=1.-exp(-.0028*(vFogDepth-8.));
    float haze=depth*(1.-skyCover)*(1.-afterDark);
    // Forward scattering through the sunlit air at the crest. Confine
    // the daytime veil to rays close to the sun and away from the eye.
    vec3 warmth=mix(vec3(1.,.881,.712),vec3(1.,.54,.29),horizonWeight);
    float weight=mix(.45*glow*glow,.21+.56*glow,horizonWeight);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(fogColor,warmth,glow),haze*weight);
  }
#else
  #include <fog_fragment>
#endif
`

// The strip of light through the doorway meets the café's own lanterns at
// the foot of the ramp. Inside, let the nearest pendant light faces from
// above the table, with soft return from the counter and walls.
const streetSpill=`
  if(afterDark>.001){
    vec3 surface=(vec4(normal,0.)*viewMatrix).xyz;
    vec3 eyeRay=normalize(cameraPosition-districtPoint);
    vec3 bounce=lampLight(districtPoint,surface,eyeRay,streetAlbedo,streetGloss);
    #ifndef CAFE_FIXTURES
      vec3 q=districtPoint-vec3(${cafeX},${cafeY},${cafeZ});
      if(abs(q.x-2.)<7. && abs(q.z)<5. && abs(q.y-1.)<2.5){
        float indoor=smoothstep(-.3,.85,q.x);
        vec3 fixture=mix(vec3(-.4,2.02,0.),vec3(5.22,2.61,clamp(q.z,-2.58,2.58)),indoor);
        vec3 toLight=fixture-q;
        float range=dot(toLight,toLight);
        float strength=(.4+.75*max(dot(surface,normalize(toLight)),0.))/(1.+.42*range);
        float edge=(1.-smoothstep(3.45,5.,abs(q.z)))*(1.-smoothstep(1.75,2.48,abs(q.y-1.)));
        float shade=mix(strength*.72*(1.-smoothstep(1.,4.5,abs(q.z))),.34+strength,indoor);
        bounce+=edge*shade*diffuseColor.rgb*vec3(1.,.59,.30);
      }
    #endif
    // Return from the nearest silk span and display window on the
    // downhill stretch of Taylor Street. Reuse the shared night fade.
    vec2 block=abs(districtPoint.xz-vec2(120.,0.));
    if(block.x<16. && block.y>11. && block.y<50.){
      float floorY=30.1+.22*districtPoint.z-.095*(districtPoint.x-120.);
      float rise=districtPoint.y-floorY;
      float crossStreet=block.y-clamp(19.5+7.*round((block.y-19.5)/7.),19.5,40.5);
      float wash=(1.-smoothstep(4.,8.,abs(crossStreet)))*(1.-smoothstep(2.6,5.,abs(rise)));
      vec3 silk=vec3(1.,.175,.067)*(.10+.09*max(0.,surface.y))/(1.+.052*crossStreet*crossStreet);
      vec3 windowLight=vec3(1.,.60,.30)*(.17+.3*max(0.,sign(districtPoint.x-120.)*surface.x));
      bounce+=diffuseColor.rgb*wash*(silk+windowLight*smoothstep(7.,14.,block.x));
    }
    outgoingLight+=afterDark*bounce;
  }
  #include <opaque_fragment>
`

export function districtLight(scene){
  const {sunDirection,weather,cloudField}=scene.userData
  const lamps=streetLamps(scene)
  scene.userData.updateLamps=lamps.update
  const view=staticView(scene)
  const walls=view.walls.concat(view.lightWalls)
  const [day,low]=scene.userData.sunPath??[sunDirection]
  const atlas=buildingDepth(walls,day,low)
  const {texture,matrix,evening,rows}=atlas
  const uniforms={buildingDepth:{value:texture},buildingProjection:{value:matrix},
    eveningProjection:{value:evening},dayRows:{value:rows},horizonWeight:sunset,lightBearing:{value:sunDirection},
    skyMask:{value:streetShade(walls,atlas)},skyCover:weather.cloud,districtCycle:cycleMix,presetHorizon:fixedArc,
    ...lamps.uniforms,afterDark:night,streetWet:weather.wet,
    marineField:{value:cloudField},marineClock:weather.time,marineMist:weather.mist}
  const surfaces=new Set()
  scene.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.receiveShadow)return
    for(const material of [mesh.material].flat()){
      if(material.isMeshStandardMaterial || material.isMeshLambertMaterial || material.isMeshPhongMaterial)
        surfaces.add(material)
    }
  })
  for(const m of surfaces){
    const compile=m.onBeforeCompile,key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+':district'
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer)
      Object.assign(shader.uniforms,uniforms)
      shader.vertexShader='varying vec3 districtPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        districtPoint=cameraPosition+(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;
      `)
      const car=!!shader.uniforms.lampNight
      const gloss=shader.uniforms.pavingWet?'streetWet':car?'.33+.32*vFinish.y+.23*streetWet':
        shader.uniforms.windowNight?'.125':'.018'
      const albedo=car?'diffuseColor.rgb*(1.-.77*vFinish.y)':'diffuseColor.rgb'
      const pier=car||shader.uniforms.characterMoisture?actorSpill:''
      const cafe=shader.uniforms.cafeNight||shader.uniforms.characterMoisture?'#define CAFE_FIXTURES\n':''
      shader.fragmentShader=cafe+declarations+lamps.header+shader.fragmentShader
        .replace('#include <lights_fragment_begin>',lighting)
        .replace('#include <aomap_fragment>',diffuseSky)
        .replace('#include <opaque_fragment>',pier+streetSpill.replace('streetGloss',gloss).replace('streetAlbedo',albedo))
      receiveHeadlights(shader)
      if(!shader.uniforms.bayMist)shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',fog)
    }
  }
  installInversion(scene)
}
