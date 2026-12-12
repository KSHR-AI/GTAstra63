import {DataTexture,FloatType,Matrix4,RedFormat,ShaderChunk,Vector3} from 'three'
import {staticView} from './visibility.js'

// The moving shadow camera resolves handrails and leaves at street level.
// Beyond it use one fixed orthographic depth map of the building volumes.
// Sun direction is constant throughout a game, even when the weather turns.
export function buildingDepth(walls,sun){
  const wide=896,high=sun.y>.6?896:448,center=44
  const width=1536,height=width*high/wide
  const step=wide/width
  const data=new Float32Array(width*height).fill(-1000)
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
  const texture=new DataTexture(data,width,height,RedFormat,FloatType)
  texture.name='Building shadow depths'
  texture.needsUpdate=true
  return {matrix,texture}
}

const lighting=ShaderChunk.lights_fragment_begin.replace(
  /getShadow\( directionalShadowMap[^)]+\)/,
  'districtSun($&, vDirectionalShadowCoord[ i ])'
)
const declarations=`
varying vec3 districtPoint;
uniform sampler2D buildingDepth,marineField;
uniform mat4 buildingProjection;
uniform float marineMist,marineClock;

float districtSun(float local,vec4 uvw){
  vec3 edge=abs(uvw.xyz/uvw.w*2.-1.);
  float farWeight=smoothstep(.72,.975,max(max(edge.x,edge.y),edge.z));
  if(farWeight<=0.)return local;
  vec3 p=(buildingProjection*vec4(districtPoint,1.)).xyz;
  vec2 size=vec2(textureSize(buildingDepth,0));
  vec2 samplePoint=p.xy*size-.5;
  ivec2 a=ivec2(floor(samplePoint));
  if(any(lessThan(a,ivec2(0))) || any(greaterThanEqual(a+1,ivec2(size))))return local;
  vec4 depths=vec4(texelFetch(buildingDepth,a,0).r,
    texelFetch(buildingDepth,a+ivec2(1,0),0).r,
    texelFetch(buildingDepth,a+ivec2(0,1),0).r,
    texelFetch(buildingDepth,a+1,0).r);
  vec4 shadow=smoothstep(vec4(.95),vec4(2.45),depths-p.z);
  vec2 part=fract(samplePoint);
  vec2 rows=mix(shadow.xz,shadow.yw,part.x);
  return mix(local,1.-.88*mix(rows.x,rows.y,part.y),farWeight);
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
#else
  #include <fog_fragment>
#endif
`

export function districtLight(scene){
  const {sunDirection,weather,cloudField}=scene.userData
  const {texture,matrix}=buildingDepth(staticView(scene).walls,sunDirection)
  const uniforms={buildingDepth:{value:texture},buildingProjection:{value:matrix},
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
      shader.fragmentShader=declarations+shader.fragmentShader.replace('#include <lights_fragment_begin>',lighting)
      if(!shader.uniforms.bayMist)shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',fog)
    }
  }
}
