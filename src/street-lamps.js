import * as T from 'three'
import {height} from './street-surface.js'
import {night} from './daylight.js'

// Match the bracket offsets in props.js. Signal poles share the overhead
// wire supports at some crossings, so bring the light in over the road.
const reach=1.38,cornerLens=6.57,armLens=7.0225,signalCenter=4

// Move both brackets clear of the Taylor Street gateway and curbside doors.
// The collision, light grid and luminous glass must move together.
export function lampZ(x,z,side){
  if(x===120 && z===0)return side===1?36.7:23.4
  return z+(side===1?39:21)
}

function sources(){
  const lights=[]
  for(let x=-240;x<=240;x+=60)for(let z=-240;z<=240;z+=60){
    function corner(sx,sz){
      const u=x+sx*9.2,v=z+sz*9.2
      lights.push({x:u-sx*reach,y:height(u,v)+cornerLens,z:v-sz*reach,sx,sz})
    }
    for(const s of [-1,1]){
      corner(s,s)
      if(x===0&&z===60)corner(-s,s)
      if(z===240)continue
      const u=x+s*8.83,v=lampZ(x,z,s)
      lights.push({x:u-s*2.25,y:height(u,v)+armLens,z:v})
    }
  }
  return lights
}
const lights=sources()

// The two painted sign atlases stay readable in shade. Bake the amount
// of light reaching each side of an enamel blade at its four corners.
// Indicator panels share the atlas but provide their own illumination.
export function enamelMaterial(geometry,map,indicators){
  if(!geometry.attributes.normal)geometry.computeVertexNormals()
  const {position,normal}=geometry.attributes
  const color=new T.BufferAttribute(new Float32Array(3*position.count),3)
  const face=new T.Vector3(),point=new T.Vector3()
  for(let i=0;i<position.count;i++){
    if(indicators?.[i]){
      color.setXYZ(i,1,1,1)
      continue
    }
    face.fromBufferAttribute(normal,i)
    point.fromBufferAttribute(position,i)
    let spill=0
    for(const lamp of lights){
      const x=lamp.x-point.x,z=lamp.z-point.z
      if(Math.abs(x)>20||Math.abs(z)>20)continue
      const y=lamp.y-point.y,r2=x*x+y*y+z*z
      if(r2>=400)continue
      const facing=Math.max(0,(x*face.x+y*face.y+z*face.z)/Math.sqrt(r2))
      const down=T.MathUtils.smoothstep(y/Math.sqrt(r2),.04,.74)
      spill+=(1-r2/400)**2*(.035+.965*facing)*down*48/(9+r2)
    }
    const fill=.57*spill/(.88+spill)
    color.setXYZ(i,.171+fill,.181+fill*.76,.218+fill*.47)
  }
  geometry.setAttribute('color',color)
  const m=new T.MeshBasicMaterial({map,vertexColors:true})
  m.onBeforeCompile=shader=>{
    shader.uniforms.signNight=night
    shader.vertexShader='uniform float signNight;\n'+shader.vertexShader.replace(
      '#include <color_vertex>','#include <color_vertex>\nvColor.rgb=mix(vec3(1.),vColor.rgb,signNight);')
  }
  return m
}

// Each four metre square stores exactly the lights whose 20 m influence
// intersects it. Include the full footprint, even on the far side of the
// square, so moving across a tile never cuts through a pool of light.
const cells=136,slots=5
function lightGrid(lights){
  const texels=new Float32Array(cells*cells*slots*4)
  const used=new Uint8Array(cells*cells)
  for(const {x,y,z,sx} of lights){
    const i=Math.floor(x/4)+cells/2,j=Math.floor(z/4)+cells/2
    const power=(sx?-44:54)*(1+.073*Math.sin(x*.84+z*2.31))
    for(let b=j-5;b<=j+5;b++)for(let a=i-5;a<=i+5;a++){
      const dx=Math.max(0,Math.abs(x-4*(a-cells/2+.5))-2)
      const dz=Math.max(0,Math.abs(z-4*(b-cells/2+.5))-2)
      if(dx*dx+dz*dz>=400)continue
      const tile=b*cells+a
      const k=4*(tile*slots+used[tile]++)
      texels[k]=x
      texels[k+1]=y
      texels[k+2]=z
      texels[k+3]=power
    }
  }
  const texture=new T.DataTexture(texels,cells*slots,cells,T.RGBAFormat,T.FloatType)
  texture.name='Street light grid'
  texture.needsUpdate=true
  return texture
}

// Same 40 second offset and 2.5 second amber as traffic.signalPhase.
// Compare the two directions separately, including at the all-red interval.
const signals=`
uniform float streetClock;
float lampCycle(vec2 junction){
  return mod(streetClock+3.+junction.x*.1+junction.y/90.+40.,40.);
}
vec3 lanternColor(float phase){
  return phase<16.?vec3(.018,.91,.61):phase<18.5?vec3(1.,.47,.024):vec3(1.,.037,.013);
}
`

const header=`
uniform sampler2D streetLightGrid;
${signals}
// An area highlight with a soft shoulder. Reflection direction is already
// perturbed by the pavement's drainage, texture and individual impacts.
float lampGlint(vec3 mirrorDir,vec3 L,float sharpness){
  float delta=max(0.,1.-dot(mirrorDir,L));
  float shoulder=1./(1.+delta*sharpness);
  return shoulder*shoulder;
}
vec3 lampLight(vec3 point,vec3 worldNormal,vec3 eye,vec3 albedo,float wet){
  ivec2 cell=ivec2(floor(point.xz*.25))+${cells/2};
  if(any(lessThan(cell,ivec2(0)))||any(greaterThanEqual(cell,ivec2(${cells}))))return vec3(0.);
  cell.x*=${slots};
  float grazing=1.-clamp(dot(eye,worldNormal),0.,1.);
  vec3 mirrorDir=reflect(-eye,worldNormal);
  float shine=.012+wet*(.21+.66*grazing*grazing);
  vec3 result=vec3(0.);
  for(int i=0;i<${slots};i++){
    vec4 source=texelFetch(streetLightGrid,cell+ivec2(i,0),0);
    if(source.w==0.)break;
    vec3 ray=source.xyz-point;
    float r2=dot(ray,ray);
    if(r2>=400.)continue;
    vec3 L=ray*inversesqrt(max(.01,r2));
    float dist=r2*.0025;
    float fade=1.-dist*dist;
    // The recessed lens spills mostly below the shade, with a weak rim
    // contribution near horizontal.
    float down=.014*smoothstep(-.14,.12,L.y)+.986*smoothstep(.04,.74,L.y);
    float energy=abs(source.w)*down*fade*fade/(r2+9.);
    float cosine=clamp(dot(worldNormal,L),0.,1.);
    vec3 tint=source.w<0.?vec3(1.,.64,.33):vec3(1.,.75,.48);
    float spec=shine*lampGlint(mirrorDir,L,32.+107.*wet);
    result+=energy*tint*(albedo*(.025+.975*cosine)+spec*min(1.,cosine*6.));
    // Wet stone catches the signal facing that approach. The two hoods
    // cast very little light sideways or back onto the building behind.
    if(source.w<0.&&wet>.12){
      vec2 crossing=floor(source.xz/60.+.5)*60.;
      vec2 side=sign(source.xz-crossing);
      vec3 toSignal=ray;
      toSignal.xz+=side*${reach}-side.y*vec2(.095,.425);
      toSignal.y-=${(cornerLens-signalCenter).toFixed(2)};
      vec3 S=toSignal*inversesqrt(max(.01,dot(toSignal,toSignal)));
      vec2 facing=max(vec2(0.),S.xz*side.y);
      float phase=lampCycle(crossing);
      vec3 hue=lanternColor(mod(phase+20.,40.))*facing.x+lanternColor(phase)*facing.y;
      float glint=lampGlint(mirrorDir,S,145.)*smoothstep(.12,.48,wet);
      result+=hue*(.29*shine*fade*fade*glint*max(0.,S.y));
    }
  }
  return result;
}
`

// Arched green enamel arm, turned brass collars and a fluted opal lens.
// Work in a vertical plane through the pole and the intersection centre.
function cornerFitting(){
  const pos=[],color=[],lens=[],indices=[]
  const span=Math.SQRT2*reach
  const enamel=0x344443,brass=0x988059,under=0x202525
  const c=new T.Color()
  function band(rings,tint,sides=8,lit=false){
    c.set(tint)
    for(let i=0;i<rings.length;i++){
      const [x,y,r]=rings[i]
      const back=rings[Math.max(0,i-1)],front=rings[Math.min(i+1,rings.length-1)]
      const a=Math.atan2(front[0]-back[0],front[1]-back[1])
      const start=pos.length/3
      for(let j=0;j<sides;j++){
        const angle=j*2*Math.PI/sides
        const u=r*Math.cos(angle)
        pos.push(x+u*Math.cos(a),y-u*Math.sin(a),r*Math.sin(angle))
        c.toArray(color,color.length)
        lens.push(lit?1:0)
        if(i){
          const p=start+j,q=start+(j+1)%sides
          indices.push(p-sides,p,q,q,q-sides,p-sides)
        }
      }
    }
  }
  band([[0,5.57,.105],[0,5.86,.088],[0,6.35,.064],[0,6.74,.064]],enamel)
  band([[0,5.82,.105],[0,5.90,.105]],brass)
  band([[0,6.71,.105],[0,6.78,.105],[0,6.89,.004]],brass)
  band([[0,6.53,.057],[.36,6.88,.051],[.84,7.07,.047],[1.36,7.11,.047],
    [1.83,7.03,.05],[span,6.93,.058],[span,6.82,.06]],enamel,6)
  band([[0,5.94,.038],[.31,6.45,.036],[.86,6.79,.033],[1.64,7.057,.032]],enamel,5)
  band([[span,6.67,.406],[span,6.74,.42],[span,6.82,.25],[span,6.87,.086]],enamel,10)
  band([[span,6.646,.414],[span,6.68,.414]],brass,10)
  band([[span,6.645,.248],[span,6.651,.415]],under,10)
  band([[span,6.488,.003],[span,6.535,.177],[span,6.65,.253]],0xffedcf,10,true)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setAttribute('opal',new T.Float32BufferAttribute(lens,1))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function fittings(scene,lights){
  const material=new T.MeshLambertMaterial({vertexColors:true})
  material.onBeforeCompile=shader=>{
    shader.uniforms.streetNight=night
    shader.vertexShader='attribute float opal; varying float opalGlass;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nopalGlass=opal;')
    shader.fragmentShader='uniform float streetNight; varying float opalGlass;\n'+
      shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=vec3(3.4,2.26,1.02)*streetNight*opalGlass;
      `)
  }
  const corners=lights.filter(l=>l.sx)
  const mesh=new T.InstancedMesh(cornerFitting(),material,corners.length)
  mesh.name='Enamel crossing lights'
  mesh.userData.nightReflection=true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const transforms=corners.map(({x,y,z,sx,sz})=>
    new T.Matrix4().makeRotationY(Math.atan2(sz,-sx)).setPosition(x+sx*reach,y-cornerLens,z+sz*reach))
  mesh.count=0
  scene.add(mesh)
  let cx,cz,range
  return (camera,radius)=>{
    const x=Math.round(camera.position.x/12)*12,z=Math.round(camera.position.z/12)*12
    if(x===cx&&z===cz&&range===radius)return
    cx=x
    cz=z
    range=radius
    mesh.count=0
    for(let i=0;i<corners.length;i++){
      const lamp=corners[i]
      if((lamp.x-x)**2+(lamp.z-z)**2<(radius+9)**2)
        mesh.setMatrixAt(mesh.count++,transforms[i])
    }
    mesh.visible=mesh.count>0
    if(mesh.visible){
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0,16*mesh.count)
      mesh.instanceMatrix.needsUpdate=true
      mesh.computeBoundingSphere()
    }
  }
}

// One depth-tested batch. The hoods hide an active lens when the camera
// is behind it. Near lamps resolve to the real glass. Beyond a block the
// scattering disc has a small angular floor to avoid subpixel twinkling.
function halos(scene,lights,clock){
  const centers=[],faces=[]
  for(const {x,y,z,sx,sz} of lights){
    centers.push(x,y,z)
    faces.push(0,0)
    if(!sx)continue
    for(const along of [true,false]){
      const nx=along?-sz:0,nz=along?0:-sz
      centers.push(x+sx*reach+nx*.519-nz*.33,y-(cornerLens-signalCenter),z+sz*reach+nz*.519+nx*.33)
      faces.push(nx,nz)
    }
  }
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  g.setAttribute('centerAt',new T.InstancedBufferAttribute(new Float32Array(centers),3))
  g.setAttribute('facing',new T.InstancedBufferAttribute(new Float32Array(faces),2))
  g.instanceCount=centers.length/3
  const material=new T.ShaderMaterial({
    uniforms:{streetClock:clock,streetNight:night,lampRange:{value:190},
      mistAmount:scene.userData.weather?.mist??{value:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      ${signals}
      uniform float streetNight,mistAmount,lampRange;
      attribute vec3 centerAt;
      attribute vec2 facing;
      varying vec2 q;
      varying vec4 glow;
      void main(){
        vec3 center=centerAt;
        vec3 toEye=cameraPosition-center;
        float range=max(.1,length(toEye));
        float strength=streetNight*(1.-smoothstep(55.,lampRange*(1.-.26*mistAmount),range));
        vec3 tint=vec3(1.,.592,.245);
        float radius=1.28;
        float push=.17;
        if(dot(facing,facing)>.5){
          vec2 junction=floor(center.xz/60.+.5)*60.;
          float phase=mod(lampCycle(junction)+abs(facing.x)*20.,40.);
          center.y+=phase<16.?-.407:phase<18.5?0.:.407;
          strength*=smoothstep(.27,.84,dot(facing,toEye.xz)/range)*.81;
          tint=lanternColor(phase);
          radius=.87;
          push=.084;
        }else{
          strength*=1.-smoothstep(-.08,.22,toEye.y/range);
        }
        if(strength<=.001){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        q=position.xy;
        vec4 view=viewMatrix*vec4(center,1.);
        view.z+=push;
        view.xy+=q*(radius*(1.+.34*mistAmount)+.006*range);
        gl_Position=projectionMatrix*view;
        glow=vec4(tint,strength*(1.+.21*mistAmount));
      }`,
    fragmentShader:`
      varying vec2 q;
      varying vec4 glow;
      void main(){
        float r=dot(q,q);
        float rim=max(0.,1.-r);
        float halo=.108/(1.+15.*r)+.95/(1.+450.*r);
        float flare=.065/(1.+3200.*q.y*q.y+7.*q.x*q.x);
        gl_FragColor=vec4(glow.rgb*1.68,(halo+flare)*rim*rim*glow.a);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(g,material)
  mesh.name='Streetlamp and signal halos'
  mesh.userData.nightReflection=true
  mesh.frustumCulled=mesh.visible=false
  scene.add(mesh)
  return mesh
}

export function streetLamps(scene){
  const uniforms={streetLightGrid:{value:lightGrid(lights)},streetClock:{value:0}}
  const place=fittings(scene,lights)
  const glow=halos(scene,lights,uniforms.streetClock)
  function update(camera,t){
    const range=scene.userData.graphics?.name==='air'?124:190
    place(camera,range)
    uniforms.streetClock.value=t
    glow.material.uniforms.lampRange.value=range
    glow.visible=night.value>.001
  }
  return {uniforms,header,update}
}
