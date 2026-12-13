import {height} from './street-surface.js'

// The district shader already gives these receivers world position and
// the dusk ramp. Match the two overhead strips and the work lamps on
// the tiled walls in shop space. No new lights, probes or texture reads.
export const shopFloor=height(-30,46)+.15
const strips=`
  vec3 ray=reflect(normalize(districtPoint-cameraPosition),face);
  if(ray.y>.05 && enamel){
    vec2 hit=q.xz+ray.xz*((4.57-q.y)/ray.y);
    float edge=abs(abs(hit.x)-2.36);
    float glint=(1.-smoothstep(.08,.43,edge))*(1.-smoothstep(5.4,5.9,abs(hit.y-39.5)));
    lit+=glint*.31*(1.-dirt);
  }
  lit*=occlusion;
`

function spill(material){
  const car=!!material.userData.refinish
  const shell=material.isMeshLambertMaterial
  return `
    if(afterDark>0.){
      vec3 q=districtPoint-vec3(-30.,${shopFloor},0.);
      if(abs(q.x)<4.35 && q.z>33. && q.z<47. && q.y<4.8 && q.y>-.25){
        vec3 face=normal*mat3(viewMatrix);
        float edge=smoothstep(33.,33.65,q.z)*(1.-smoothstep(44.8,47.,q.z));
        float dx=abs(q.x)-2.36;
        float dz=q.z-clamp(q.z,35.,44.);
        float overhead=(.12+.65*max(0.,face.y))/(1.+.12*dx*dx+.19*dz*dz);
        float row=clamp(round((q.z-35.)/1.93),0.,5.);
        vec3 sconce=vec3(q.x<0.?-4.18:4.18,2.26,35.+1.93*row)-q;
        float pool=1./(1.+.53*dot(sconce,sconce));
        float side=pool*(.55+.65*max(0.,dot(face,sconce)));
        vec3 lit=diffuseColor.rgb*(overhead+side);
        ${shell?'lit*=.68;':car?strips:'lit+=diffuseColor.rgb*.08;'}
        outgoingLight+=lit*vec3(1.,.938,.83)*edge*afterDark;
      }
    }
    #include <opaque_fragment>
  `
}

export function workshopLight(material){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey
  const program=material.customProgramCacheKey()
  const code=spill(material)
  material.customProgramCacheKey=()=>program+':motorworks'
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',code)
  }
  material.needsUpdate=true
  return ()=>{
    material.customProgramCacheKey=key
    material.onBeforeCompile=compile
    material.needsUpdate=true
  }
}

// Only switch the detailed actor programs at the approach. Parked cars
// retain their lighting when the driver leaves. Loads can move any car.
const near=({x,z})=>Math.abs(x+30)<9 && z>28 && z<53
export function bayReceivers(player){
  const active=new WeakMap()
  let pending
  function switchLight(material,on){
    const restore=active.get(material)
    if(on&&!restore)active.set(material,workshopLight(material))
    if(!on&&restore){
      restore()
      active.delete(material)
    }
  }
  function vehicle(car){
    const [body,,wheels]=car.obj.userData.reflectionMaterials
    const on=near(car.p)
    switchLight(body,on)
    switchLight(wheels,on)
  }
  return {
    update(p,ride){
      // A staged restart can load before the district and reflection
      // hooks exist. Wrap them only after scene setup, and undo only ours.
      if(pending){
        pending.forEach(vehicle)
        pending=null
      }
      switchLight(player,near(p))
      if(ride)vehicle(ride)
    },
    load(cars){pending=cars}
  }
}
