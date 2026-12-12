import * as T from 'three'
import { axle, bodywork, doorFront, hinge, radius, seat, track, wheelGeometry } from './car-model.js'

// Pack material properties into the mesh so the entire opaque body, including
// the cabin and lenses, needs one draw. Each car has its own paint and lamp
// uniforms while all the cars of each variant share geometry and programs.
function finish(color,brake,distant=false) {
  const Material=distant?T.MeshPhongMaterial:T.MeshStandardMaterial
  const surface=new Material({vertexColors:true,side:T.DoubleSide})
  surface.shadowSide=T.BackSide
  surface.onBeforeCompile=shader=>{
    shader.uniforms.paint={value:new T.Color(color)}
    shader.uniforms.brake=brake
    const varying='varying vec3 vFinish; varying vec3 vPanel; varying float vClearance;\n'
    shader.vertexShader='attribute vec3 finish; '+varying+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vFinish = finish;
        vPanel = position;
        vClearance = 1.;
        #ifdef USE_INSTANCING
          // Flatten only the contact patch in the vertical direction of the
          // suspension, independent of the wheel's current spin and steering.
          vec3 up = vec3(instanceMatrix[0].y, instanceMatrix[1].y, instanceMatrix[2].y);
          float y = dot(up, transformed);
          float compressed = max(-${radius}, y + .18 * min(0., y + .235));
          transformed += up * (compressed - y);
          vClearance = compressed + ${radius};
          transformed.x *= 1. + .062 * (1.-smoothstep(.0,.084,vClearance));
        #endif
      `)
    shader.fragmentShader='uniform vec3 paint; uniform float brake;\n'+varying+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        bool enamel = vFinish.z < -.5 && vFinish.z > -1.5;
        if (enamel) diffuseColor.rgb *= paint;
        float glow = vFinish.z < -1.5 ? .33 + 2.5 * brake : max(vFinish.z, 0.);
        #ifdef STANDARD
          // Stable, object-space flecks. Fade first the fine grain, then the
          // dust, as the camera pulls back to avoid sparkling in motion.
          float footprint = length(fwidth(vPanel));
          vec3 seed = fract(floor(vPanel * 128.) * vec3(.1031,.103,.0973));
          seed += dot(seed,seed.yzx+33.33);
          float grain = fract((seed.x + seed.y) * seed.z);
          float fine = 1. - smoothstep(.005,.018,footprint);
          float dirt = 0.;
          #ifdef ASTRA_WHEEL
            float r = length(vPanel.yz);
            float angle = atan(vPanel.y,vPanel.z);
            if (r > .228) {
              // Herringbone grooves continue over the edge into the shoulder.
              float grooves = cos(64.*angle + 79.*abs(vPanel.x));
              float rubber = 1. + (.6*grain-.26)*fine;
              rubber *= 1. - .48*smoothstep(.8,.98,grooves)*smoothstep(.296,.329,r)*fine;
              diffuseColor.rgb *= rubber;
              diffuseColor.rgb += vec3(.022,.014,.008) * smoothstep(.248,.318,r)*grain*fine;
              diffuseColor.rgb *= mix(.28,1.,smoothstep(.004,.12,vClearance));
            }
          #else
            if (enamel || vFinish.y > .6) {
              float low = 1. - smoothstep(.17,.57,vPanel.y);
              float fleck = smoothstep(.73,1.,grain)*fine;
              dirt = low*(.14 + fleck*.46);
              diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.3,.206,.137),dirt*.67);
              diffuseColor.rgb *= 1. + (.08*grain-.04)*fine;
            }
            if (vFinish.z < -1.5) {
              // A deep reflector behind a moulded lens, with two bright bands
              // and a darker bevel around each cell of the six-light cluster.
              vec2 p = vec2(mod(abs(vPanel.x)-.269,.18)-.09,vPanel.y-.617);
              vec2 uv = p / vec2(.077,.083);
              vec2 bead = fract(p/.012)-.5;
              float prism = mix(1.,1.38-3.22*dot(bead,bead)+grain*.32,fine);
              float halo = 1. - smoothstep(.09,1.17,length(uv*vec2(.88,1.16)+vec2(.12,.23)));
              float bands = .52 + .48*cos(uv.y*10.+2.9);
              glow = (.059 + halo*(.33 + .79*bands) + 2.4*brake) * prism;
              diffuseColor.rgb *= vec3(.81 + .19*halo,1. + halo*3.4,1.);
            }
          #endif
        #endif
        totalEmissiveRadiance += diffuseColor.rgb * glow;
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x + dirt*.38;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <opaque_fragment>',`
        #if defined(STANDARD) && defined(USE_ENVMAP)
          // Keep the sharp clear layer separate from the gold, slightly
          // rougher colour underneath. The street probe can replace the sky
          // without changing the material or baking highlights into the mesh.
          if (enamel) {
            vec3 eye = normalize(vViewPosition);
            float grazing = 1. - clamp(dot(eye,normal),0.,1.);
            float coat = (.125 + .48*pow(grazing,3.)) * (1.-dirt);
            vec3 reflected = getIBLRadiance(eye,normal,.083+dirt*.27);
            vec3 flake = mix(paint,vec3(1.),.72+.22*grazing);
            outgoingLight = outgoingLight * (1.-.32*coat) + reflected * flake * coat * 1.19;
          } else if (vFinish.y > .6) {
            outgoingLight *= 1.32 - dirt*.36;
          }
        #endif
        #include <opaque_fragment>
      `)
  }
  return surface
}

function glazing() {
  const glass=new T.MeshStandardMaterial({
    color:0x1f3445,roughness:.075,metalness:.19,transparent:true,opacity:.37,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  })
  glass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye = normalize(vViewPosition);
      float grazing = 1. - clamp(dot(normal,eye),0.,1.);
      diffuseColor.a += .54 * grazing * grazing;
      #ifdef USE_ENVMAP
        vec3 mirror = getIBLRadiance(eye,normal,.052);
        outgoingLight += mirror * (.17 + .32*grazing*grazing);
      #endif
      #include <opaque_fragment>
    `)
  }
  return glass
}

const plane=new T.PlaneGeometry(2.85,5.65).rotateX(-Math.PI/2)
const shadow=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:`varying vec2 offset;
    void main(){
      offset = position.xz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader:`varying vec2 offset;
    void main(){
      float d = length(max(abs(offset) - vec2(.68,2.08),0.));
      float patchDistance = length((abs(offset) - vec2(${track},${axle})) * vec2(1.,.63));
      float contact = .96 * (1. - smoothstep(.128,.327,patchDistance));
      gl_FragColor = vec4(.009,.007,.014,max(contact,.80*(1.-smoothstep(.07,.74,d))));
    }`,
})

const models=new Map()
const pose=new T.Object3D()
const wheel=wheelGeometry()

function suspension(shell,wheels,steeringWheel,brake) {
  let rotation=0,steering=0,pitch=0,roll=0
  let pitchRate=0,rollRate=0
  const limit=T.MathUtils.clamp
  const wheelHeights=new Float32Array(4)
  function updateWheels() {
    // Inside front wheel turns more tightly. Flip the left wheels to put
    // their polished faces outwards and compensate for the reversed axle.
    for(let i=0;i<4;i++) {
      const side=i%2?1:-1,front=i<2
      const turn=front?Math.atan2(Math.sin(steering),Math.cos(steering)-side*.30*Math.sin(steering)):0
      pose.position.set(side*track,radius+wheelHeights[i],front?-axle:axle)
      pose.rotation.set(side*rotation,(side<0?Math.PI:0)-turn,0,'YXZ')
      pose.updateMatrix()
      wheels.setMatrixAt(i,pose.matrix)
    }
    wheels.instanceMatrix.needsUpdate=true
  }
  // Local tyre-bottom heights from road sampling, in FL, FR, RL, RR order.
  function contact(fl=0,fr=0,rl=0,rr=0) {
    wheelHeights[0]=fl
    wheelHeights[1]=fr
    wheelHeights[2]=rl
    wheelHeights[3]=rr
    updateWheels()
  }
  function drive(dt,speed=0,steer=0,acceleration=0) {
    brake.value=limit((speed<0?acceleration:-acceleration)*.18-.24,0,1)
    if(!speed && !steer && !acceleration && Math.abs(steering)+Math.abs(pitch)+Math.abs(roll)+
        Math.abs(pitchRate)+Math.abs(rollRate)<.0001)return
    rotation=(rotation-dt*speed/radius)%(2*Math.PI)
    const lock=limit(steer,-1,1)*.5/(1+Math.abs(speed)*.06)
    steering=T.MathUtils.damp(steering,lock,14,dt)
    steeringWheel.rotation.z=-steering*5
    // Damped body springs. Short substeps keep the suspension stable at low FPS.
    const fore=limit(acceleration*.00155,-.021,.019)
    const lateral=limit(Math.tan(steering)*speed*speed*.0013,-.028,.028)
    for(let t=dt;t>0;t-=.016) {
      const h=Math.min(t,.016)
      pitchRate+=((fore-pitch)*218-pitchRate*19)*h
      rollRate+=((lateral-roll)*175-rollRate*16)*h
      pitch+=pitchRate*h
      roll+=rollRate*h
    }
    shell.rotation.set(pitch,0,roll)
    shell.position.set(.42*Math.sin(roll),0,-.42*Math.sin(pitch))
    updateWheels()
  }
  updateWheels()
  return {drive,contact,wheelHeights}
}

export function car(color=0xcb3524,variant=0) {
  if(!models.has(variant))models.set(variant,{...bodywork(variant,true),distant:bodywork(variant,false)})
  const model=models.get(variant)
  const group=new T.LOD(),near=new T.Group()
  const brake={value:0}
  const paint=finish(color,brake)
  const windowGlass=glazing()
  const wheelFinish=finish(0xffffff,{value:0})
  wheelFinish.defines.ASTRA_WHEEL=1
  const reflectionMaterials=[paint,windowGlass,wheelFinish]
  function panel(geometry,material=paint) {
    const mesh=new T.Mesh(geometry,material)
    mesh.castShadow=mesh.receiveShadow=material!==windowGlass
    return mesh
  }
  const cabin=panel(model.body)
  cabin.name='Cabin'
  cabin.add(panel(model.panes,windowGlass))
  const hinges=new Map()
  for(const side of [-1,1]) {
    const pivot=panel(model.doors.get(side))
    pivot.name=side<0?'Left door':'Right door'
    pivot.position.set(side*hinge,0,doorFront)
    pivot.add(panel(model.windows.get(side),windowGlass))
    hinges.set(side,pivot)
    cabin.add(pivot)
  }
  function door(side,openFraction) {
    hinges.get(side).rotation.y=side*1.12*T.MathUtils.clamp(openFraction,0,1)
  }
  const steering=panel(model.steering)
  steering.position.set(-.4,.765,-.305)
  steering.rotation.x=-.32
  steering.name='Steering wheel'
  cabin.add(steering)
  const wheels=new T.InstancedMesh(wheel,wheelFinish,4)
  wheels.castShadow=wheels.receiveShadow=true
  wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const blob=new T.Mesh(plane,shadow)
  blob.position.y=.015
  near.add(cabin,wheels,blob)
  group.addLevel(near,0)
  group.addLevel(panel(model.distant,finish(color,brake,true)),32,.12)
  group.userData={...suspension(cabin,wheels,steering,brake),cabin,door,seat,reflectionMaterials}
  return group
}
