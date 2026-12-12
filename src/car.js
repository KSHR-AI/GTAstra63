import * as T from 'three'
import { axle, bodywork, doorFront, hinge, radius, seat, track, wheelGeometry } from './car-model.js'

// Six rows of five bits fit in a single integer per character. Traffic can
// therefore share both the body geometry and the shader without a texture or
// an extra draw per registration. The original coupe keeps its raised lettering.
const letters='BCDFGHJKLMNPRSTV'
const masks={
  0:[14,17,17,17,17,14], 1:[4,12,4,4,4,14], 2:[14,17,1,6,8,31],
  3:[30,1,6,1,17,14], 4:[2,6,10,18,31,2], 5:[31,16,30,1,17,14],
  6:[14,16,30,17,17,14], 7:[31,1,2,4,8,8], 8:[14,17,14,17,17,14], 9:[14,17,17,15,1,14],
  B:[30,17,30,17,17,30], C:[15,16,16,16,16,15], D:[30,17,17,17,17,30],
  F:[31,16,30,16,16,16], G:[15,16,16,23,17,14], H:[17,17,31,17,17,17],
  J:[7,2,2,2,18,12], K:[17,18,28,20,18,17], L:[16,16,16,16,16,31],
  M:[17,27,21,17,17,17], N:[17,25,21,19,17,17], P:[30,17,17,30,16,16],
  R:[30,17,17,30,18,17], S:[15,16,14,1,1,30], T:[31,4,4,4,4,4], V:[17,17,17,17,10,4]
}
function registration(id) {
  // A permutation of 16^3 * 1000 plates, stable across spawns and reloads.
  const n=(id*797399+617639)%(4096*1000)
  return letters[n&15]+letters[(n>>4)&15]+letters[(n>>8)&15]+String(n>>12).padStart(3,'0')
}

// Pack material properties into the mesh so the entire opaque body, including
// the cabin and lenses, needs one draw. Each car has its own paint and lamp
// uniforms while all the cars of each variant share geometry and programs.
function finish(color,brake,distant=false,plate) {
  const Material=distant?T.MeshPhongMaterial:T.MeshStandardMaterial
  const surface=new Material({vertexColors:true,side:T.DoubleSide})
  surface.shadowSide=T.BackSide
  surface.onBeforeCompile=shader=>{
    shader.uniforms.paint={value:new T.Color(color)}
    shader.uniforms.brake=brake
    shader.uniforms.registration={value:plate || new Int32Array(6)}
    const varying='varying vec3 vFinish; varying vec3 vPanel; varying float vClearance; uniform int registration[6];\n'
    shader.vertexShader='attribute vec3 finish; '+varying+
      shader.vertexShader.replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        #if defined(STANDARD) && !defined(ASTRA_WHEEL)
          // A few tenths of a degree of springback in the stamped panels.
          // Vary the slope in part space so highlights stay anchored when
          // a door swings out or the car rolls under cornering load.
          if (finish.z == -1.) {
            vec3 crown = sin(position.zxy * vec3(5.3,6.1,8.) + position.yzx * vec3(2.,3.2,2.3));
            objectNormal = normalize(objectNormal + crown * vec3(.011,.014,.008));
          }
        #endif
      `).replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vFinish = finish;
        vPanel = position;
        vClearance = 1.;
        // Hide the cast BAY63 letters on other coupes behind the plate face.
        if (finish.z < -3.5 && finish.z > -4.5 && registration[0]!=0) transformed.z -= .015;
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
        bool stopLight = vFinish.z < -1.5 && vFinish.z > -3.5;
        float glow = stopLight ? .33 + 2.5 * brake : max(vFinish.z, 0.);
        #ifdef STANDARD
          // Stable, object-space flecks. Fade first the fine grain, then the
          // dust, as the camera pulls back to avoid sparkling in motion.
          float footprint = length(fwidth(vPanel));
          vec3 seed = fract(floor(vPanel * 128.) * vec3(.1031,.103,.0973));
          seed += dot(seed,seed.yzx+33.33);
          float grain = fract((seed.x + seed.y) * seed.z);
          float fine = 1. - smoothstep(.005,.018,footprint);
          float dirt = 0.;
          float occlusion = 1.;
          #ifdef ASTRA_WHEEL
            float r = length(vPanel.yz);
            float angle = atan(vPanel.y,vPanel.z);
            // Block light under the arch, behind the spokes and down in
            // the contact patch. Apply this to specular highlights too.
            occlusion = mix(.28,1.,smoothstep(.002,.113,vClearance))
              * (1.-.71*smoothstep(.42,.69,vClearance))
              * mix(.32,1.,smoothstep(.065,.111,vPanel.x));
            if (r > .228) {
              // Herringbone grooves continue over the edge into the shoulder.
              float grooves = cos(64.*angle + 79.*abs(vPanel.x));
              float rubber = 1. + (.53*grain-.22)*fine;
              float tread = smoothstep(.292,.335,r);
              float fade = 1.-smoothstep(.009,.03,footprint);
              rubber *= 1. - .64*smoothstep(.61,.97,grooves)*tread*fade;
              float ridge = abs(r-.27);
              rubber += (.38*cos(461.*r)+.14*cos(103.*angle))*fade*(1.-smoothstep(.009,.03,ridge));
              diffuseColor.rgb *= rubber;
              diffuseColor.rgb += vec3(.042,.025,.013)*tread*(.21+grain*fine);
            } else {
              dirt = .21*(1.-smoothstep(.072,.179,r)) + .06*grain*fine;
            }
          #else
            if (enamel || vFinish.y > .6) {
              // Dirt collects behind the wheels and on the lower valance.
              // Use a second, coarser grain that survives at chase distance.
              vec3 flecks = fract(floor(vPanel * 52.) * vec3(.103,.109,.097));
              flecks += dot(flecks,flecks.zxy+19.19);
              float speck = fract((flecks.x + flecks.z) * flecks.y);
              float coarse = 1.-smoothstep(.013,.037,footprint);
              float deposit = smoothstep(.79,.99,speck)*coarse;
              float low = 1. - smoothstep(.16,.61,vPanel.y);
              float streak = sin(dot(vPanel,vec3(5.2,7.9,2.5)));
              dirt = low*(.2 + .075*streak + deposit*.45) + .022*deposit;
              diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.22,.133,.069),dirt*.69);
              if (enamel) {
                float flake = (.14*grain-.07)*fine+.047*(speck-.5)*coarse;
                diffuseColor.rgb *= 1. + flake + .032*streak;
              }
              occlusion = mix(.49,1.,smoothstep(.17,.485,vPanel.y));
            }
            if (vFinish.z < -4.5 && registration[0]!=0) {
              vec2 text = (vPanel.xy - vec2(-.182,.552)) * vec2(6./.364,1./.111);
              if (text.x>=0. && text.x<6. && text.y>=0. && text.y<1.) {
                int column = int(fract(text.x)*6.);
                int row = int(text.y*6.);
                int bits = registration[int(text.x)];
                if (column<5 && ((bits >> (4-column+5*row)) & 1)!=0) diffuseColor.rgb *= vec3(.013,.028,.049);
              }
            }
            if (stopLight && vFinish.z < -2.5) {
              // Segmented LED guides beneath the commuter and wagon optics.
              float segment = cos(425.*vPanel.x+206.*vPanel.z);
              float reflector = sin(51.*vPanel.y + 9.*abs(vPanel.x));
              glow += .24 + fine*(.19*segment + .09*grain) + .17*reflector;
            } else if (stopLight) {
              // A deep reflector behind a moulded lens, with two bright bands
              // and a darker bevel around each cell of the six-light cluster.
              vec2 p = vec2(mod(abs(vPanel.x)-.269,.18)-.09,vPanel.y-.617);
              vec2 uv = p / vec2(.077,.083);
              vec2 bead = fract(p/vec2(.016,.014))-.5;
              float prism = mix(1.,.55+1.18*(1.-smoothstep(.08,.29,dot(bead,bead)))+.38*(grain-.5),fine);
              float halo = 1. - smoothstep(.08,1.22,length(uv*vec2(.83,1.24)+vec2(.11,.29)));
              float bands = .51 + .49*cos(uv.y*10.+2.9);
              float rim = 1.-smoothstep(.81,1.,max(abs(uv.x),abs(uv.y)));
              glow = (.023 + halo*(.27 + 1.19*bands) + (1.45+halo*1.25)*brake)*prism;
              diffuseColor.rgb *= vec3(.8 + .2*halo,1. + halo*4.5,1.);
              occlusion *= (.46+.54*rim)*(1.-.42*smoothstep(.22,1.,uv.y));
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
            float coat = (.066 + .86*pow(grazing,5.)) * (1.-dirt);
            vec3 reflected = getIBLRadiance(eye,normal,.055+dirt*.32);
            // Keep the gold flake below a neutral clear surface. The latter
            // replaces more of the base as the panel turns edge-on.
            outgoingLight = mix(outgoingLight,reflected,coat);
          } else if (vFinish.y > .6) {
            outgoingLight *= 1.05 - dirt*.31;
          }
        #endif
        #ifdef STANDARD
          outgoingLight *= occlusion;
        #endif
        #include <opaque_fragment>
      `)
  }
  return surface
}

function glazing() {
  const glass=new T.MeshStandardMaterial({
    color:0x17242d,roughness:.072,metalness:.07,transparent:true,opacity:.29,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  })
  glass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye = normalize(vViewPosition);
      float grazing = 1. - clamp(dot(normal,eye),0.,1.);
      diffuseColor.a += .54 * grazing * grazing;
      #ifdef USE_ENVMAP
        vec3 mirror = getIBLRadiance(eye,normal,.052);
        outgoingLight += mirror * (.17 + .61*grazing*grazing);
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

export function car(color=0xcb3524,variant=0,id=variant) {
  if(!models.has(variant))models.set(variant,{
    ...bodywork(variant,true),distant:bodywork(variant,false),wheel:wheelGeometry(variant)
  })
  const model=models.get(variant)
  const group=new T.LOD(),near=new T.Group()
  const brake={value:0}
  const hero=variant===0 && id===0
  const plate=hero?'BAY63':registration(id)
  const digits=hero ? null : Int32Array.from([...plate],c=>masks[c].reduce((n,row)=>(n<<5)|row))
  const paint=finish(color,brake,false,digits)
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
  const wheels=new T.InstancedMesh(model.wheel,wheelFinish,4)
  wheels.castShadow=wheels.receiveShadow=true
  wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const blob=new T.Mesh(plane,shadow)
  blob.position.y=.015
  near.add(cabin,wheels,blob)
  group.addLevel(near,0)
  group.addLevel(panel(model.distant,finish(color,brake,true)),32,.12)
  group.userData={...suspension(cabin,wheels,steering,brake),cabin,door,seat,reflectionMaterials,windowGlass,plate}
  return group
}
