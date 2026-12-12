import * as T from 'three'

// Per-vertex surface properties keep all pieces of a joint in one draw.
// Channels are roughness, fibre scattering, metalness and grain contrast.
export const surfaces={
  cotton:[.81,.58,0,.48],
  twill:[.8,.45,0,.51],
  skin:[.64,.17,0,.12],
  curl:[.66,.39,0,.56],
  hide:[.48,.21,0,.57],
  hardware:[.38,0,.62,.16],
  rubber:[.7,.04,0,.38]
}

// One repeating sample supplies weave, darker broken fibres, larger worn
// patches, and the small normal changes of a textured surface. Linear data.
function weaveMap(){
  const size=128
  const data=new Uint8Array(size*size*4)
  let seed=9341
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
  function noise(n){
    const grid=Float32Array.from({length:n*n},random)
    const tap=(x,y)=>grid[x%n+n*(y%n)]
    return (x,y)=>{
      const u=x*n/size,v=y*n/size,i=Math.floor(u),j=Math.floor(v)
      const mix=T.MathUtils.lerp
      return mix(mix(tap(i,j),tap(i+1,j),u-i),mix(tap(i,j+1),tap(i+1,j+1),u-i),v-j)
    }
  }
  const dye=noise(6),wear=noise(29),nap=noise(53)
  const height=new Float32Array(size*size)
  const byte=value=>Math.round(T.MathUtils.clamp(value,0,1)*255)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x
    const thread=(x+y*2)%4<2?.14:-.14
    const speck=random(), patch=dye(x,y), fuzz=nap(x,y)
    height[i]=thread+speck*.37+fuzz*.47+wear(x,y)*.41
    data[4*i]=byte(.5+.71*height[i]+.16*patch)
    data[4*i+3]=byte(.5+speck*.61+patch*.34)
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x
    data[4*i+1]=byte(.5+height[i]-height[y*size+(x+1)%size])
    data[4*i+2]=byte(.5+height[i]-height[((y+1)%size)*size+x])
  }
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function jacketMaterial(){
  const material=new T.MeshStandardMaterial({map:weaveMap(),vertexColors:true})
  material.onBeforeCompile=shader=>{
    const varying='varying vec4 vSurface;\n'
    shader.vertexShader='attribute vec4 surface;\n'+varying+shader.vertexShader.replace(
      '#include <color_vertex>','#include <color_vertex>\n vSurface=surface;')
    shader.fragmentShader=varying+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec4 grain=texture2D(map,vMapUv)-.5;
        diffuseColor.rgb*=1.+grain.r*vSurface.w*1.19;
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp(vSurface.x+grain.a*.34,.24,.96);
      `)
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=vSurface.z;')
      .replace('#include <normal_fragment_maps>',`
        // Build a tangent frame from the garment's fixed texture projection.
        vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
        vec2 du=dFdx(vMapUv), dv=dFdy(vMapUv);
        vec3 tx=cross(dy,normal), ty=cross(normal,dx);
        vec3 warp=tx*du.x+ty*dv.x, weft=tx*du.y+ty*dv.y;
        float scale=inversesqrt(max(1e-16,max(dot(warp,warp),dot(weft,weft))));
        normal=normalize(normal+(warp*grain.g+weft*grain.b)*scale*.48*vSurface.w);
      `)
      .replace('#include <opaque_fragment>',`
        // Backlit fibres scatter the strongest at grazing view angles.
        // Directional light and normals are both in camera space here.
        #if NUM_DIR_LIGHTS > 0
          vec3 key=directionalLights[0].direction;
          float facing=1.-saturate(dot(normal,geometryViewDir));
          float wrap=smoothstep(-.56,.26,dot(normal,key));
          float back=saturate(-dot(key,geometryViewDir));
          float fibres=vSurface.y*(.77+grain.r*.63+grain.a*.31);
          outgoingLight+=directionalLights[0].color*wrap*back*fibres*
            facing*facing*vec3(.115,.092,.078);
        #endif
        #include <opaque_fragment>
      `)
  }
  return material
}
