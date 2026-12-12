import * as T from 'three'
import {height} from './street-surface.js'
import {night,sunset} from './daylight.js'

const rows=[-40.5,-33.5,-26.5,-19.5,19.5,26.5,33.5,40.5]
const tau=2*Math.PI
const cord=0x292021,bronze=0x613629,gold=0xf3af45
const drop=.76

// One quarter of the shade, tiled around the frame. Bake the seams,
// pleating and gilt plum blossoms together so even the fine threads
// mip-filter smoothly when the whole shade is just a few pixels wide.
function brocade(){
  const n=256,pixels=new Uint8ClampedArray(n*n*4)
  let seed=793
  const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const abs=Math.abs
  for(let y=0;y<n;y++){
    const v=(y+.5)/n,b=abs(v-.5),warp=Math.sin(v*tau*19)*.001
    for(let x=0;x<n;x++){
      const u=(x+.5)/n,a=abs(u-.5),i=(y*n+x)*4
      const fold=((u+warp)*4+.5)%1-.5
      const rib=abs(Math.sin((v+.002*Math.sin(tau*4*u))*tau*14))
      const sheen=Math.sin(fold*tau)
      pixels[i]=214-63*Math.exp(-fold*fold*370)+13*sheen-34*Math.exp(-rib*rib*12)
        +(rand()-.5)*42+5*Math.sin(2.7*x)+4*Math.cos(2.9*y)
      const angle=Math.atan2(u-.5,(v-.5)*1.22)
      const r=Math.hypot(a,b*1.22)
      const petal=Math.cos(angle*5)
      const border=b+.018*Math.cos(tau*4*u)+.011*Math.cos(tau*8*u)
      const blossom=abs(r-.14-.038*petal)<.012 || r<.039 ||
        abs(r-.078-.018*petal)<.007 || abs(r-.222)<.007 || abs(r-.25)<.004
      const edge=abs(b-.413)<.012 || abs(b-.39)<.004 || abs(border-.334)<.009 ||
        abs(border-.36)<.005 || abs((u*4)%1-.5)+abs(b-.3)*4<.10
      pixels[i+1]=(edge || blossom || (a>.471 && b<.024)) ? 240 : 0
      pixels[i+2]=255*(1-.58*T.MathUtils.smoothstep(b,.19,.49))*(.88+.12*Math.sin(tau*(u*4-.25)))
      pixels[i+3]=255
    }
  }
  const texture=new T.DataTexture(new Uint8Array(pixels.buffer),n,n)
  texture.name='Pleated silk and gold leaf'
  texture.wrapS=T.RepeatWrapping
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=texture.needsUpdate=true
  return texture
}

function material(scene){
  const m=new T.MeshStandardMaterial({vertexColors:true})
  const silk=brocade()
  const {weather,sunDirection}=scene.userData
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{silk:{value:silk},lanternNight:night,lanternDusk:sunset,
      silkSun:{value:sunDirection??new T.Vector3(0,1,0)},silkCloud:weather?.cloud??{value:0},
      silkWet:weather?.wet??{value:0}})
    shader.vertexShader='attribute float part; varying vec4 trim;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        trim=vec4(uv,part,1.);
        #ifdef USE_INSTANCING
          trim.w+=.118*sin(dot(instanceMatrix[3].xz,vec2(2.7,1.29)));
        #endif
      `)
    shader.fragmentShader=`
      uniform sampler2D silk;
      uniform float lanternNight,lanternDusk,silkCloud,silkWet;
      uniform vec3 silkSun;
      varying vec4 trim;
    `+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 fabric=texture2D(silk,trim.xy).rgb;
        float gilding=abs(trim.z-1.)<.5?fabric.g:0.;
        if(abs(trim.z-1.)<.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.53,.105),gilding)*fabric.r;
      `).replace('#include <roughnessmap_fragment>',`
        float metal=trim.z<.5?1.:gilding;
        float roughnessFactor=mix(.66,.29,metal)*(1.-.32*silkWet);
      `).replace('#include <metalnessmap_fragment>','float metalnessFactor=.67*metal;')
      .replace('#include <emissivemap_fragment>',`
        float evening=lanternNight+.50*lanternDusk*(1.-lanternNight);
        if(abs(trim.z-1.)<.5){
          // Longer paths through the silk turn the rim a deeper carmine.
          float facing=max(0.,dot(normal,normalize(vViewPosition)));
          float core=facing*facing*fabric.b;
          vec3 transmission=mix(vec3(.54,.006,.013),vec3(3.8,.232,.027),core);
          vec3 foil=vec3(1.09,.355,.042)*(.44+.62*facing);
          vec3 paperNormal=transformNormalByInverseViewMatrix(normal,viewMatrix);
          float backlit=max(0.,-dot(paperNormal,silkSun))*(1.-silkCloud);
          vec3 daylight=vec3(.26,.006,.017)*(1.+1.36*backlit)*(1.-.82*gilding);
          vec3 lamplight=mix(transmission,foil,gilding)*trim.w;
          totalEmissiveRadiance=fabric.r*fabric.b*mix(daylight,lamplight,evening);
        }else if(trim.z>1.5&&trim.z<2.5){
          totalEmissiveRadiance=vec3(5.1,2.85,.96)*evening;
        }else{
          totalEmissiveRadiance=diffuseColor.rgb*evening*vec3(.69,.39,.16);
        }
      `)
  }
  return m
}

// Radial sections run downwards from a hook. Keep the UV seam's normals
// shared even though its two vertices start and finish the printed cloth.
function sections(){
  const positions=[],colors=[],parts=[],uv=[],index=[],seams=[]
  const tint=new T.Color()
  function vertex(x,y,z,u,v,part){
    positions.push(x,y,z)
    tint.toArray(colors,colors.length)
    parts.push(part)
    uv.push(u,v)
  }
  function ring(profile,color,sides,part=0,x=0,y=0,z=0){
    tint.setHex(color)
    for(let j=0;j<profile.length;j++){
      const [d,r]=profile[j],start=parts.length
      seams.push(start)
      for(let i=0;i<=sides;i++){
        const u=i/sides,angle=tau*u
        const radius=part===1 && sides>=32?r*(1-.03*Math.cos(16*angle)):r
        vertex(x+radius*Math.sin(angle),y-d,z+radius*Math.cos(angle),4*u,j/(profile.length-1),part)
        if(j && i){
          const k=start+i,p=k-sides-1
          index.push(p-1,k-1,p,p,k-1,k)
        }
      }
      seams.push(start+sides)
    }
  }
  function wire(points,r){
    tint.setHex(cord)
    for(let i=0;i<points.length;i++){
      const [x,y,z]=points[i],start=parts.length
      for(let j=0;j<4;j++){
        vertex(x,y+r*Math.sin(tau*j/4),z+r*Math.cos(tau*j/4),0,0,0)
        if(i){
          const p=start+j,q=start+(j+1)%4
          index.push(p-4,p,q,q,q-4,p-4)
        }
      }
    }
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('part',new T.Float32BufferAttribute(parts,1))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    g.computeVertexNormals()
    const normal=g.attributes.normal,a=new T.Vector3(),b=new T.Vector3()
    for(let i=0;i<seams.length;i+=2){
      const j=seams[i],k=seams[i+1]
      a.fromBufferAttribute(normal,j).add(b.fromBufferAttribute(normal,k)).normalize()
      normal.setXYZ(j,a.x,a.y,a.z)
      normal.setXYZ(k,a.x,a.y,a.z)
    }
    return g
  }
  return {ring,wire,finish}
}

function lantern(near){
  const {ring,finish}=sections()
  const cap=near?12:6
  ring([[0,.013],[.254,.013]],cord,4)
  ring([[.23,0],[.25,.125],[.30,.147],[.34,.145]],bronze,cap)
  if(near)ring([[.27,.143],[.295,.15]],gold,cap)
  const profile=near?
    [[.32,.14],[.365,.278],[.46,.412],[.595,.502],[.76,.537],[.925,.502],[1.06,.412],[1.155,.278],[1.20,.14]]:
    [[.32,.14],[.46,.412],[.76,.536],[1.06,.412],[1.2,.14]]
  ring(profile,0xf21c31,near?32:12,1)
  ring([[1.18,.155],[1.247,.15],[1.25,.097]],bronze,cap)
  if(near){
    ring([[1.182,.159],[1.205,.157]],gold,cap)
    ring([[1.243,.098],[1.245,0]],0xffcc78,cap,2)
    ring([[1.23,.018],[1.32,.018]],cord,5)
    ring([[1.29,.016],[1.328,.063],[1.38,.028]],0xc11824,8,3)
    ring([[1.367,.045],[1.405,.045]],gold,8)
    for(let i=0;i<9;i++){
      const a=tau*i/9
      ring([[1.403,.011],[1.65+.034*Math.cos(5*a),.009]],i%2?0xffc447:0xca6e17,3,3,
        .033*Math.sin(a),0,.033*Math.cos(a))
    }
  }else ring([[1.242,.026],[1.65,.043]],gold,4,3)
  return finish()
}

// Depth-test the halos at the lamp surfaces. Max also blooms the bright
// glass in its HDR pass, while Air blends over an encoded street image.
function halos(scene,lamps,bulbs){
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  const data=new Float32Array(lamps*4+bulbs.length)
  data.set(bulbs,lamps*4)
  const lights=new T.InstancedBufferAttribute(data,4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('lamp',lights)
  geometry.instanceCount=lights.count
  const glow=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{night,sunset,mist:scene.userData.weather?.mist??{value:0}},
    vertexShader:`
      attribute vec4 lamp;
      uniform float night,sunset,mist;
      varying vec2 offset;
      varying vec3 energy;
      varying float filament;
      void main(){
        offset=position.xy;
        vec4 p=viewMatrix*vec4(lamp.xyz,1.);
        float distanceToEye=length(p.xyz);
        filament=step(lamp.w,.5);
        float level=(night+.50*sunset*(1.-night))*(1.-smoothstep(54.,mix(124.,69.,filament),distanceToEye));
        energy=mix(vec3(.31,.021,.006),vec3(1.,.53,.16),filament)*level;
        p.z+=mix(.32,.057,filament);
        p.xy+=offset*(lamp.w*(1.+.25*mist)+.003*distanceToEye);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 offset;
      varying vec3 energy;
      varying float filament;
      void main(){
        float r=dot(offset,offset),fade=max(0.,1.-r);
        float halo=.69/(1.+18.*r);
        float glint=.62/(1.+200.*r)+.079/(1.+15.*r+1800.*offset.y*offset.y);
        gl_FragColor=vec4(energy*(halo+filament*glint)*fade*fade,1.);
        #ifdef TONE_MAPPING
          gl_FragColor.rgb*=1.35;
        #endif
      }`
  })
  const mesh=new T.Mesh(geometry,glow)
  mesh.name='Lantern and filament halos'
  mesh.frustumCulled=false
  return mesh
}

export function jadeLanterns(scene){
  const line=sections(),hooks=[],bulbs=[]
  for(const z of rows){
    const point=dx=>[120+dx,height(120+dx,z)+6.8+2.54*(dx/14.66)**2,z]
    const cable=[point(-14.66)]
    for(let i=-4;i<=4;i++){
      const hook=point(i*2.82)
      cable.push(hook)
      const phase=i*11.7+z*5.61
      const size=1+.041*Math.sin(phase)
      hooks.push({pivot:new T.Vector3(...hook),phase,size})
    }
    cable.push(point(14.66))
    line.wire(cable,.021)
    // A lighter lead, clipped back to the carrier at each lamp, takes a
    // shorter scallop between the hooks. Set each socket on a cable vertex.
    for(let i=1;i<cable.length;i++){
      const strand=[]
      for(let j=0;j<=8;j++){
        const t=j/8,p=cable[i-1].map((a,k)=>T.MathUtils.lerp(a,cable[i][k],t))
        p[1]-=1.24*t*(1-t)
        strand.push(p)
        if(j===2||j===4||j===6){
          line.ring([[0,.025],[.073,.028]],cord,4,0,...p)
          line.ring([[.068,.024],[.129,.056],[.181,0]],0xffe7bd,6,2,...p)
          bulbs.push(p[0],p[1]-.123,p[2],.42)
        }
      }
      line.wire(strand,.011)
    }
  }
  const finish=material(scene)
  const near=new T.InstancedMesh(lantern(true),finish,hooks.length)
  const far=new T.InstancedMesh(lantern(false),finish,hooks.length)
  const wires=new T.Mesh(line.finish(),finish)
  const haze=halos(scene,hooks.length,bulbs)
  const lights=haze.geometry.attributes.lamp
  near.name='Embroidered silk lanterns'
  far.name='Distant silk lanterns'
  wires.name='Festival cables and bulbs'
  const batches=[near,far]
  for(const mesh of batches)mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  for(const mesh of [near,far,wires,haze]){
    mesh.visible=false
    mesh.userData.nightReflection=true
    mesh.receiveShadow=mesh!==haze
    scene.add(mesh)
  }
  const matrix=new T.Matrix4(),rotation=new T.Euler(),scale=new T.Vector3(),center=new T.Vector3()
  const bounds=new T.Box3().setFromObject(wires).expandByScalar(2)
  const rain=scene.userData.weather?.rain
  return (camera,time,reduced)=>{
    const air=scene.userData.graphics?.name==='air'
    const range=air?124:164
    // At street level, intervening blocks hide the rig from the parallel
    // avenues. Preserve the longer north/south sight line and aerial views.
    const eye=camera.position
    const distance=Math.abs(eye.x-120)>72 && eye.y<bounds.max.y ? Infinity : bounds.distanceToPoint(eye)
    wires.visible=distance<(air?69:99)
    haze.visible=distance<124 && night.value>.001
    near.castShadow=!air
    if(distance>=range){
      near.visible=far.visible=false
      return
    }
    const wind=reduced?0:1+.48*(rain?.value??0)
    near.count=far.count=0
    for(let i=0;i<hooks.length;i++){
      const {pivot,phase,size}=hooks[i]
      const d=pivot.distanceToSquared(camera.position)
      if(d>range*range){
        if(haze.visible)lights.setXYZW(i,pivot.x,pivot.y,pivot.z,1.69*size)
        continue
      }
      const mesh=d<(air?24:32)**2?near:far
      // Small-angle pendulum response plus a broad gust travelling up
      // the hill. Evaluate at replay time so cuts and rewinds never jump.
      const gust=time*1.27-pivot.x*.43+pivot.z*.24
      const swing=time*Math.sqrt(9.81/(drop*size))+phase
      rotation.set(wind*(.044*Math.cos(gust)+.021*Math.sin(swing)),
        -.785+.26*Math.sin(phase)+wind*.14*Math.sin(.76*time+phase),
        wind*(.032+.051*Math.sin(gust)+.023*Math.cos(swing)),'ZXY')
      matrix.makeRotationFromEuler(rotation).scale(scale.setScalar(size)).setPosition(pivot)
      mesh.setMatrixAt(mesh.count++,matrix)
      if(haze.visible){
        center.set(0,-drop,0).applyMatrix4(matrix)
        lights.setXYZW(i,center.x,center.y,center.z,1.69*size)
      }
    }
    if(haze.visible){
      lights.clearUpdateRanges()
      lights.addUpdateRange(0,hooks.length*4)
      lights.needsUpdate=true
    }
    for(const mesh of batches){
      mesh.visible=mesh.count>0
      if(mesh.visible){
        mesh.instanceMatrix.needsUpdate=true
        mesh.computeBoundingSphere()
      }
    }
  }
}
