import * as T from 'three'
import {night} from './daylight.js'

// Scatter in the air immediately around a bulb. The bright centre remains
// depth tested against the actual fittings, even from the other side of the
// pier. The outer glow falls to zero at the edge of the projected circle.
export function lightScatter(parent,count,name){
  const g=new T.BufferGeometry()
  const positions=new T.BufferAttribute(new Float32Array(3*count),3)
  const lights=new T.BufferAttribute(new Float32Array(4*count),4)
  const facing=new T.BufferAttribute(new Float32Array(3*count),3)
  g.setAttribute('position',positions)
  g.setAttribute('beacon',lights)
  g.setAttribute('sector',facing)
  const height={value:720},viewport=new T.Vector4()
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:true,
    uniforms:{wharfNight:night,viewHeight:height,...T.UniformsUtils.clone(T.UniformsLib.fog)},
    vertexShader:`
      #include <fog_pars_vertex>
      uniform float viewHeight,wharfNight;
      attribute vec4 beacon;
      attribute vec3 sector;
      varying vec3 shine;
      void main(){
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        float range=max(1.,-mvPosition.z);
        float diameter=viewHeight*beacon.w*projectionMatrix[1][1]/range;
        float gain=1.;
        if(sector.z>0.){
          vec2 eye=normalize(cameraPosition.xz-position.xz);
          gain=smoothstep(sector.z-.045,sector.z+.045,dot(eye,sector.xy));
        }
        shine=beacon.rgb*wharfNight*gain*min(1.,diameter/4.);
        gl_PointSize=clamp(diameter,5.,286.);
        mvPosition.xyz-=normalize(mvPosition.xyz)*min(.32,beacon.w*.19);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 shine;
      void main(){
        vec2 d=gl_PointCoord*2.-1.;
        float q=dot(d,d);
        float halo=max(0.,1.-q);
        float glow=halo*halo*(.11/(1.+27.*q)+.18*exp(-32.*q)+2.6*exp(-260.*q));
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          glow*=1.-smoothstep(fogNear,fogFar,vFogDepth);
        #endif
        gl_FragColor=vec4(shine*glow,1.);
        #include <colorspace_fragment>
      }`
  })
  const points=new T.Points(g,material)
  points.name=name
  points.renderOrder=4
  points.onBeforeRender=renderer=>{height.value=renderer.getCurrentViewport(viewport).w}
  points.visible=night.value>0
  parent.add(points)
  return {points,positions,lights,facing}
}

// The nearest standard on each side of Hyde Street Pier, and the nearest
// one on the promenade, are known from the regular spacing of their bases.
// Reconstruct the surface point from the existing view-space varying so the
// lamp pools line up on the planks, coil turns, bench slats and metalwork.
function pierPool(level,point){
  return `
    vec3 quay=${point};
    float x=abs(quay.x);
    float row=clamp(floor((-quay.z-304.95)/14.85+.5),0.,4.);
    vec3 source=vec3(7.,3.98,-304.95-14.85*row);
    vec3 shore=vec3(min(290.,10.+20.*floor(x*.05)),3.98,-298.6);
    vec3 local=vec3(x,quay.yz);
    if(distance(local,shore)<distance(local,source))source=shore;
    if(quay.x<0.)source.x=-source.x;
    vec3 delta=source-quay;
    float r2=dot(delta,delta);
    vec3 L=delta*inversesqrt(max(.0001,r2));
    vec3 N=normal*mat3(viewMatrix);
    vec3 eye=normalize(vViewPosition)*mat3(viewMatrix);
    float cone=.28+.72*smoothstep(-.2,.91,L.y);
    float beam=25.*cone/(r2+4.);
    float lampFacing=max(0.,dot(L,N));
    float glint=pow(max(0.,dot(N,normalize(L+eye))),24.);
    // The rows are symmetric. Blend the facing terms across the aisle
    // so walking across its centre never swaps the key light abruptly.
    if(x<3.5){
      vec3 opposite=normalize(delta-vec3(2.*source.x,0.,0.));
      float blend=.5*(1.-smoothstep(0.,3.5,x));
      lampFacing=mix(lampFacing,max(0.,dot(opposite,N)),blend);
      glint=mix(glint,pow(max(0.,dot(N,normalize(opposite+eye))),24.),blend);
    }
    float light=beam*(.19+.81*lampFacing);
    glint*=beam;
    #ifdef WHARF_PLANKS
      glint*=1.+3.4*boardWet;
    #endif
    float string=1.-smoothstep(0.,4.2,length(local.xy-vec2(7.,3.14)));
    light+=.22*string*smoothstep(302.,306.,-quay.z)*(1.-smoothstep(364.,367.,-quay.z));
    // Three goosenecks on each face of the gate. A low pool under the
    // striped awning marks the bait counter and the chalkboard beside it.
    vec3 gate=vec3(min(2.86,2.86*floor(x/2.86+.5))-x,6.51-quay.y,abs(quay.z+300.)-.72);
    float g=dot(gate,gate);
    light+=(.31+1.6*smoothstep(0.,.86,gate.y))/(.79+g);
    vec3 bait=quay-vec3(5.99,1.93,-317.34);
    bait.z-=clamp(bait.z,-1.18,1.18);
    light+=.91/(1.+2.28*dot(bait,bait));
    outgoingLight+=${level}*vec3(1.,.545,.224)*(light*diffuseColor.rgb+.17*glint);
  `
}

export const actorSpill=`
  if(afterDark>0.&&districtPoint.z < -280.){
    ${pierPool('afterDark','districtPoint')}
  }
`

const spill=`
  if(wharfNight>0.){
    ${pierPool('wharfNight','cameraPosition-vViewPosition*mat3(viewMatrix)')}
  }
  #include <opaque_fragment>
`

// Install after rigging and decking so the flag and wet paving shader
// extensions keep their own program keys, texture lookups and uniforms.
export function pierLighting(group,bulb,deck,wet){
  const seen=new Set()
  for(const mesh of group.children){
    const material=mesh.material
    if(!material||seen.has(material)||!(material.isMeshStandardMaterial||material.isMeshLambertMaterial))continue
    seen.add(material)
    const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
    const lamp=material===bulb
    if(material===deck)material.defines.WHARF_PLANKS=1
    material.customProgramCacheKey=()=>key+(lamp?':lantern':':quay')
    material.onBeforeCompile=(shader,renderer)=>{
      previous.call(material,shader,renderer)
      shader.uniforms.wharfNight=night
      if(material===deck){
        shader.uniforms.boardWet=wet??{value:0}
        shader.fragmentShader='uniform float boardWet;\n'+shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float varnish=boardWet*smoothstep(.05,.31,diffuseColor.r);
            diffuseColor.rgb*=1.-.39*boardWet;
            roughnessFactor=mix(roughnessFactor,.24,varnish);
          `)
      }
      shader.fragmentShader='uniform float wharfNight;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',lamp?`
          outgoingLight+=vec3(5.6,3.2,1.26)*wharfNight;
          #include <opaque_fragment>
        `:spill)
    }
  }
}
