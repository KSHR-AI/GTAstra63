import * as T from 'three'
import {night,sunset} from './daylight.js'
import {dawn} from './city-time.js'
import {waterLevel} from './water-reflection.js'

export function cableHeight(x){
  return Math.abs(x)<=160?56+112*(x/160)**2:48+120*Math.max(0,(370-Math.abs(x))/210)**2
}

// The same shallow layer obscures both the span and its lamps. Leave the
// tower beacons above the fog and the nearby pier clear of the bank.
export const channelFog=`
  uniform float dawn,sunset,bayMist;
  float morningBank(vec3 p,float distanceToEye){
    float channel=smoothstep(335.,650.,-p.z)*(1.-smoothstep(14.,56.,p.y));
    return dawn*sunset*(1.-bayMist)*channel*smoothstep(110.,540.,distanceToEye);
  }
`

// Both draws advance the same lights in bridge space. There are no dynamic
// point lights or reflection cameras. The piers already have lamp meshes.
const source=`
  uniform float clock,night;
  ${channelFog}
  uniform vec2 along;
  attribute vec3 anchor,radiance;
  attribute vec4 params;
  varying vec3 light;
  vec3 emitter(){
    vec3 p=anchor;
    if(params.y!=0.)p.xz+=along*(mod(params.z+clock*params.y,776.)-388.);
    float range=length(p-cameraPosition);
    float transmission=exp(-range*(.0004+.009*bayMist*bayMist*bayMist));
    transmission*=1.-.39*morningBank(p,range);
    float beacon=params.z<0.? .21+.79*smoothstep(.54,.96,cos(clock*3.48)):1.;
    light=radiance*(transmission*beacon*night*night);
    return p;
  }`

// Max adds the light in its linear HDR buffer. Air adds to an already
// encoded street image, so a faint halo must not get an sRGB toe lift
// as though it were shining on black. Approximate the slope of the
// response over the twilight background, easing up at full darkness.
const addLight=`
  #ifdef TONE_MAPPING
    gl_FragColor.rgb*=mix(.65,1.42,night*night);
  #endif
`

function points(uniforms){
  return new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:source+`
      void main(){
        vec4 eye=viewMatrix*vec4(emitter(),1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(params.x*520.*projectionMatrix[1][1]/max(1.,-eye.z),4.,48.);
      }`,
    fragmentShader:`
      varying vec3 light;
      uniform float night;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        float d=dot(uv,uv);
        float profile=exp(-41.*d)+.125*exp(-6.*d)+.022*exp(-2.7*d);
        gl_FragColor=vec4(light*profile,1.);
        ${addLight}
      }`
  })
}

// Centre each broken streak at the specular point on the horizontal plane.
// Its visible length changes with the eye height, from pier to hilltop.
function reflections(uniforms){
  return new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    side:T.DoubleSide,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:source+`
      varying vec2 water,offset;
      void main(){
        vec3 p=emitter();
        vec2 delta=p.xz-cameraPosition.xz;
        float d=max(.1,length(delta));
        float eye=max(.01,cameraPosition.y-(${waterLevel.toFixed(1)}));
        float t=eye/(eye+p.y-(${waterLevel.toFixed(1)}));
        float farEdge=min(.999,t*1.96);
        float alongRay=mix(t*.58,farEdge,position.y);
        float width=params.w*min(5.,.38+.009*alongRay*d);
        water=cameraPosition.xz+delta*alongRay+vec2(-delta.y,delta.x)*(width*position.x/d);
        offset=vec2(position.x,(alongRay/t-1.)*2.);
        light*=smoothstep(.6,4.,d);
        gl_Position=projectionMatrix*viewMatrix*vec4(water.x,${waterLevel+.015},water.y,1.);
      }`,
    fragmentShader:`
      uniform sampler2D waves;
      uniform float clock,night;
      varying vec3 light;
      varying vec2 water,offset;
      void main(){
        vec2 ripple=texture2D(waves,water*.049-vec2(.02,.031)*clock,-.7).rg-.502;
        vec2 chop=texture2D(waves,water.yx*.14+vec2(.01,-.067)*clock,-1.4).rg-.502;
        float u=offset.x+.84*ripple.x+.51*chop.y;
        float envelope=(1.-smoothstep(.56,1.,abs(offset.x)))*(1.-smoothstep(.29,.84,abs(offset.y)));
        float spark=smoothstep(.02,.34,ripple.y+.73*chop.x);
        float streak=(.017+.46*spark*spark)/(1.+32.*u*u);
        gl_FragColor=vec4(light*envelope*streak,1.);
        ${addLight}
      }`
  })
}

export function bayLights(scene,waves,bridge){
  const lamps=[],glints=[]
  const uniforms={
    clock:scene.userData.skyClock??{value:0},night,dawn,sunset,waves:{value:waves},
    bayMist:scene.userData.weather?.mist??{value:0},
    along:{value:new T.Vector2(Math.cos(bridge.rotation.y),-Math.sin(bridge.rotation.y)).multiplyScalar(bridge.scale.x)}
  }
  const amber=[1.,.49,.155],warm=[1.,.68,.34],cool=[.64,.79,1.]
  function light(p,color,power,size,width=0,speed=0,phase=0){
    const values=[...p,...color.map(v=>v*power),size,speed,phase,width]
    if(size)lamps.push(...values)
    if(width)glints.push(...values)
  }
  bridge.updateMatrix()
  function span(x,y,z,...args){
    light(new T.Vector3(x,y,z).applyMatrix4(bridge.matrix),...args)
  }
  for(const sign of [-1,1]){
    for(let x=-352;x<=352;x+=16){
      span(x,cableHeight(x)+1.5,14*sign,warm,sign>0?2.12:1.32,5.9,sign>0 && x%32===0 ? .94 : 0)
    }
    for(let x=-384;x<=384;x+=32)span(x,55.3,12*sign,amber,2.68,8.1,sign>0?1.18:0)
    for(const side of [-1,1]){
      span(160*sign,178,15.7*side,[1.,.027,.009],6.,13.,side>0?2.1:0,0,-1)
      span(160*sign,12,23*side,[1.,.22,.036],2.7,14.,side>0?2.8:0)
    }
    for(let i=0;i<26;i++){
      const phase=(i*29.85+8*Math.sin(i*451+sign*6)+776)%776
      const speed=sign*(i%3===0?14.2:11.1)
      span(0,47.4,sign*(i%3===0?4:8),sign>0?cool:[1.,.05,.008],2.21,5.3,i%2===0 ? .84 : 0,speed,phase)
    }
    for(let i=0;i<5;i++)light([sign*7,3.98,-304.95-i*14.85],amber,1.8,0,1.41)
    for(let x=10;x<300;x+=20)light([sign*x,3.98,-298.6],amber,1.55,0,1.25)
  }
  for(let i=0;i<24;i++){
    light([324.5+i*18,5.5,-358.8],i%4===0?cool:amber,2.22,7.,1.5)
  }
  function windowLight(x,y,z,front){
    const noise=Math.sin(x*55.77+z*8.81)
    if(noise<-.65)return
    light([x,y,z],noise>.66?warm:amber,1.2+.52*noise,5.8,front && noise>0.?1.13:0)
  }
  function install(){
    const g=new T.BufferGeometry(),r=new T.InstancedBufferGeometry()
    r.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3))
    r.setIndex([0,1,2,2,1,3])
    r.instanceCount=glints.length/10
    for(const [geometry,buffer] of [
      [g,new T.InterleavedBuffer(new Float32Array(lamps),10)],
      [r,new T.InstancedInterleavedBuffer(new Float32Array(glints),10)]
    ]){
      geometry.setAttribute('anchor',new T.InterleavedBufferAttribute(buffer,3,0))
      geometry.setAttribute('radiance',new T.InterleavedBufferAttribute(buffer,3,3))
      geometry.setAttribute('params',new T.InterleavedBufferAttribute(buffer,4,6))
    }
    g.setAttribute('position',g.attributes.anchor)
    const lights=new T.Points(g,points(uniforms)),streaks=new T.Mesh(r,reflections(uniforms))
    lights.name='Bridge and village lights'
    streaks.name='Bay light reflections'
    for(const mesh of [lights,streaks]){
      mesh.frustumCulled=false
      mesh.visible=night.value>0
      scene.add(mesh)
    }
    const previous=scene.onBeforeRender
    scene.onBeforeRender=function(...args){
      previous.apply(this,args)
      lights.visible=streaks.visible=night.value>0
    }
  }
  return {windowLight,install}
}
