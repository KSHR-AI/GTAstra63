import * as T from 'three'
import {height} from './street-surface.js'
import {night} from './daylight.js'
import {asphaltMap} from './street-materials.js'

// Capture the actual neighbourhood from roof height. The normal scene's
// environment still supplies diffuse bounce and the wide roughness lobes.
// Only polished surfaces sample this map, with a small parallax correction
// for the difference between the camera at the roof and the shaded panel.
const radiance = T.ShaderChunk.envmap_physical_pars_fragment.replace(
  'return envMapColor.rgb * envMapIntensity;',
  `vec3 base = envMapColor.rgb * envMapIntensity;
   // The prefiltered panorama still contains the daytime solar disc.
   // Preserve its broad bounce, but mute the old sky on polished glass.
   base *= mix(vec3(1.),vec3(.48,.59,.77),probeNight*smoothstep(.0,.52,reflectVec.y));
   if (streetWeight <= 0. || roughness > .56) return base;
   vec3 point = cameraPosition - (vec4(vViewPosition,0.) * viewMatrix).xyz;
   // Parallax matters most for the road just outside the rocker panels.
   // A roof-height probe would otherwise reflect the lane lines several
   // metres too far away. Fade to the street radius near the horizon.
   float span = mix(16.,80.,smoothstep(.35,.95,reflectVec.y));
   float down = -dot(reflectVec,roadPlane.xyz);
   float clearance = dot(vec4(point,1.),roadPlane);
   float hit = max(.18,clearance)/max(.06,down);
   span = mix(span,min(span,hit),smoothstep(.04,.26,down));
   float lod = clamp(log2(1.+75.*roughness*roughness)-.36,0.,6.);
   vec3 street = textureLod(streetMap,reflectVec+(point-streetOrigin)/span,lod).rgb;
   if (streetBlend < 1.) {
     vec3 prev = textureLod(streetPrevious,reflectVec+(point-streetLastOrigin)/span,lod).rgb;
     street = mix(prev,street,streetBlend);
   }
   return mix(base,street,streetWeight * (1.-smoothstep(.16,.56,roughness)));`
)

function coat(material, uniforms) {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => 'street reflection ' + key
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <envmap_physical_pars_fragment>',
      `uniform samplerCube streetMap,streetPrevious;
       uniform vec3 streetOrigin,streetLastOrigin;
       uniform vec4 roadPlane;
       uniform float streetWeight,streetBlend,probeNight;
       ` + radiance)
  }
}

// The low doors and bumper face down into the road. Keep one draw for the
// lower hemisphere. Sample the real hill and asphalt, with a simplified
// version of the crossing bars and lane markings in street-mesh.js.
function reflectedStreet(world) {
  const asphalt = world.getObjectByName('asphalt')?.material
  const geometry = new T.PlaneGeometry(144,144,36,36).rotateX(-Math.PI/2)
  const material = new T.MeshBasicMaterial({color:0x65636b,map:asphalt?.map ?? null})
  const {position,uv} = geometry.attributes
  material.onBeforeCompile = shader => {
    shader.uniforms.probeNight=night
    shader.fragmentShader = 'uniform float probeNight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      ${asphaltMap}
      #ifdef USE_MAP
        vec2 cell = abs(fract(vMapUv)-.5)*60.;
        float across = min(cell.x,cell.y);
        float along = max(cell.x,cell.y);
        float width = max(.025,fwidth(across));
        float lane = smoothstep(12.,12.7,along);
        float centre = 1.-smoothstep(.043,.068+width,abs(across-.17));
        float edge = 1.-smoothstep(.035,.065+width,abs(across-5.8));
        float bar = 1.-smoothstep(.15,.28+width,abs(fract(across+.5)-.5));
        float crossing = bar * (1.-smoothstep(1.2,1.4,abs(along-10.))) * step(across,6.4);
        diffuseColor.rgb += (vec3(.42,.21,.036)*centre*lane+
          vec3(.47,.44,.38)*(crossing+edge*lane))*(1.-smoothstep(.15,.9,width));
      #endif
      diffuseColor.rgb *= mix(vec3(1.),vec3(.057,.069,.094),probeNight);
    `)
  }
  const mesh = new T.Mesh(geometry,material)
  mesh.frustumCulled = false
  function place(origin) {
    // Snap the grid in world space so grade breaks stay put between captures.
    const x = Math.round(origin.x/4)*4, z = Math.round(origin.z/4)*4
    if (mesh.position.x===x && mesh.position.z===z && uv.version) return
    mesh.position.set(x,0,z)
    for (let i=0;i<position.count;i++) {
      const a = x+position.getX(i), b = z+position.getZ(i)
      position.setY(i,height(a,b))
      uv.setXY(i,a,b)
    }
    position.needsUpdate = uv.needsUpdate = true
  }
  return {mesh,place}
}

// The paint shader samples this very cubemap. Use a single unlit batch for
// nearby traffic instead, with an opaque body between the front and rear
// light pairs. Freeze the transforms for the duration of a six-face capture.
function nightTraffic(cars) {
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),6*cars.length)
  mesh.name='Reflected traffic'
  const matrix=new T.Matrix4(), position=new T.Vector3(), scale=new T.Vector3(), color=new T.Color()
  function part(car,x,y,z,w,h,d){
    position.set(x,y,z).applyQuaternion(car.obj.quaternion).add(car.p)
    matrix.compose(position,car.obj.quaternion,scale.set(w,h,d))
    mesh.setMatrixAt(mesh.count,matrix)
    mesh.setColorAt(mesh.count++,color)
  }
  function place(origin,subject){
    mesh.count=0
    for(const car of cars){
      if(car===subject || !car.obj.visible || origin.distanceToSquared(car.p)>42*42)continue
      const lamps=car.obj.userData.lamps
      const power=lamps?.power?.value ?? 0
      const brake=lamps?.brake?.value ?? 0
      if(!power && !brake)continue
      color.setHex(car.color ?? 0x74767a).multiplyScalar(.058)
      part(car,0,.56,0,1.79,.79,4.44)
      color.setRGB(.009,.012,.018)
      part(car,0,1.11,.11,1.59,.52,2.27)
      for(const side of [-1,1]){
        color.setRGB(3,2.62,2.1).multiplyScalar(power)
        part(car,.618*side,.585,-2.23,.37,.19,.052)
        color.setRGB(1,.033,.009).multiplyScalar(.66*power+2.2*brake)
        part(car,.589*side,.647,2.24,.41,.18,.054)
      }
    }
    mesh.visible=mesh.count>0
    if(mesh.visible){
      mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
    }
  }
  return {mesh,place}
}

// The main café shell already includes the lit back wall and pendants.
// Skip its glass, staff and equipment when borrowing the shell for a probe.
export function nightSource(node,eye) {
  if(!night.value || !node.visible || node.userData.streetReflection)return
  if(node.userData.nightReflection && !node.isInstancedMesh)return node
  if(node.name==='Sunset Coffee' && node.position.distanceToSquared(eye)<42*42)
    return node.children.find(child=>child.visible && child.isMesh && !child.material.transparent)
}

// Reuse the same meshes, atlas UVs and street transforms as the main camera.
// A probe doesn't need the trim, animated characters, or another shadow pass.
function localScene(world,cars) {
  const scene = new T.Scene()
  const sky = world.getObjectByName('Marine sky')?.clone()
  if (sky) scene.add(sky)
  scene.background = world.fog.color
  const sun = world.children.find(c=>c.isDirectionalLight)
  const direct = new T.DirectionalLight(sun.color,sun.intensity)
  direct.position.copy(world.userData.sunDirection)
  const ambient = new T.HemisphereLight(0xc9dfff,0xffcf9a,1.05)
  const fill = world.children.find(c=>c.isHemisphereLight)
  scene.add(direct,ambient)
  scene.fog = world.fog.clone()
  const road = reflectedStreet(world)
  scene.add(road.mesh)
  const batches = []
  for (const source of world.children) {
    if (!source.isInstancedMesh || !(source.userData.streetReflection || source.userData.nightReflection)) continue
    const nightOnly=!source.userData.streetReflection
    const {map,side,alphaTest,vertexColors} = source.material
    const material = nightOnly ? source.material : new T.MeshLambertMaterial({map,side,alphaTest,vertexColors})
    const mesh = new T.InstancedMesh(source.geometry,material,source.instanceMatrix.count)
    if (source.instanceColor) mesh.instanceColor = source.instanceColor.clone()
    scene.add(mesh)
    batches.push({source,mesh,material,nightOnly})
  }
  let traffic
  const fixed=scene.children.length
  function place(origin,subject) {
    scene.children.length=fixed
    if(night.value>0){
      traffic??=nightTraffic(cars)
      traffic.place(origin,subject)
      scene.children.push(traffic.mesh)
      // The visible lamp cores and halo batch have no cubemap dependency.
      for(const node of world.children){
        const source=nightSource(node,origin)
        if(source)scene.children.push(source)
      }
    }
    sky?.position.copy(origin)
    direct.position.copy(world.userData.sunDirection)
    direct.color.copy(sun.color)
    direct.intensity = sun.intensity
    if (fill) {
      ambient.color.copy(fill.color)
      ambient.groundColor.copy(fill.groundColor)
    }
    ambient.intensity=(fill?.intensity??.58)+.47*(1-night.value)**2
    scene.fog.color.copy(world.fog.color)
    scene.fog.near = world.fog.near
    scene.fog.far = world.fog.far
    const wet = world.userData.weather?.wet?.value ?? 0
    road.mesh.material.color.setHex(0x65636b).multiplyScalar(1-.43*wet)
    road.place(origin)
    for (const {source,mesh,material,nightOnly} of batches) {
      if(nightOnly && (!night.value || !source.visible)){
        mesh.visible=false
        continue
      }
      // Reuse illuminated windows and signs while other batches retain
      // the cheaper Lambert material.
      mesh.material=night.value>0 && source.material.userData.nightReflection ? source.material : material
      const matrices = source.instanceMatrix.array
      let count = 0
      for (let i=0; i<source.count; i++) {
        const j=i*16
        const d=(matrices[j+12]-origin.x)**2+(matrices[j+14]-origin.z)**2
        if (d>59*59) continue
        mesh.instanceMatrix.copyAt(count,source.instanceMatrix,i)
        mesh.instanceColor?.copyAt(count,source.instanceColor,i)
        count++
      }
      mesh.count = count
      mesh.visible = count>0
      if (!count) continue
      for (const attr of [mesh.instanceMatrix,mesh.instanceColor]) {
        if (!attr) continue
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,count*attr.itemSize)
        attr.needsUpdate = true
      }
      mesh.computeBoundingSphere()
    }
  }
  return {scene,place}
}

export function streetReflections(renderer, scene, camera, cars) {
  const origin = new T.Vector3()
  const streetMap = new T.Uniform(null)
  const streetOrigin = new T.Uniform(origin)
  const streetLastOrigin = new T.Uniform(new T.Vector3())
  const streetPrevious = new T.Uniform(null)
  const streetBlend = new T.Uniform(1)
  const roadPlane = new T.Uniform(new T.Vector4())
  const up = new T.Vector3()
  const shared = {streetMap,streetOrigin,streetLastOrigin,streetPrevious,streetBlend,roadPlane,probeNight:night}
  for (const car of cars) {
    const streetWeight = new T.Uniform(0)
    car.reflection = streetWeight
    for (const m of car.obj.userData.reflectionMaterials) coat(m,{...shared,streetWeight})
  }
  let local, rig, targets, face=0, write=0, swapTime=0
  function start() {
    local ??= localScene(scene,cars)
    const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType
    targets = [0,1].map(()=>new T.WebGLCubeRenderTarget(192,{
      type,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
    }))
    rig = new T.CubeCamera(.15,1800,targets[0])
    rig.coordinateSystem = renderer.coordinateSystem
    rig.updateCoordinateSystem()
  }
  function reset() {
    streetMap.value = null
    streetPrevious.value = null
    streetBlend.value = 1
    for (const car of cars) car.reflection.value = 0
    face = 0
  }
  renderer.domElement.addEventListener('webglcontextlost',()=>{
    if (targets) for (const target of targets) target.dispose()
  })
  renderer.domElement.addEventListener('webglcontextrestored',reset)
  const roof = new T.Vector3()
  const bearing = new T.Vector3(), lastDirection = new T.Vector3()
  let skyAtCapture, lastSky, startNight, lastNight, mappedNight
  function capture(car, seconds) {
    roof.copy(car.p)
    roof.y += 1.32
    const distance = origin.distanceToSquared(roof)
    const first = !streetMap.value || distance > 30*30
    // Parked cars also need a fresh probe when the sun comes back out.
    // Throttle during transitions, with one final capture at steady state.
    const sky = scene.userData.weather?.cloud?.value ?? 0
    const changed = sky!==skyAtCapture && (sky===lastSky || Math.abs(sky-skyAtCapture)>.18)
    const dusk = night.value!==startNight && (night.value===lastNight || Math.abs(night.value-startNight)>.085)
    // Exposure is constant through the middle of the day, even while the sun
    // crosses the roofs. Refresh about every two degrees, or after a seek.
    const sun = scene.userData.sunDirection
    const moved = sun && bearing.distanceToSquared(sun)>.04**2
    const jumped = sun && lastDirection.distanceToSquared(sun)>.28**2
    if (sun) lastDirection.copy(sun)
    // A stationary car sees traffic lights change. Refresh infrequently,
    // still sharing the same one-face budget as the moving capture.
    const signals = night.value>.05 && (seconds-swapTime>.65 || seconds<swapTime)
    lastSky = sky
    lastNight = night.value
    if (first || jumped || Math.abs(night.value-startNight)>.28) face=0
    if (face===0) {
      if (!first && ((!changed && !dusk && !moved && !signals && distance<4*4) || streetBlend.value<1)) return
      if (sun) bearing.copy(sun)
      skyAtCapture = sky
      startNight = night.value
      // A new view may have no previous frame, e.g. when loading a save.
      // Prime the neighbourhood's visibility buffers before copying them.
      if (first) {
        camera.updateMatrixWorld()
        scene.onBeforeRender(renderer,scene,camera)
      }
      rig.position.copy(roof)
      rig.updateMatrixWorld()
      local.place(rig.position,car)
    }
    // A moving car pays for one small face per frame. Finish all six before
    // swapping buffers, so the reflections never contain torn cube seams.
    const target = targets[write]
    const previous = renderer.getRenderTarget()
    try {
      do {
        target.texture.mipmapsAutoUpdate = face===5
        renderer.setRenderTarget(target,face)
        renderer.render(local.scene,rig.children[face++])
      } while(first && face<6)
    } finally {
      renderer.setRenderTarget(previous)
    }
    if (face===6) {
      const cut=first || Math.abs(mappedNight-startNight)>.28
      streetPrevious.value = cut ? null : streetMap.value
      streetLastOrigin.value.copy(origin)
      mappedNight=startNight
      swapTime = seconds
      streetBlend.value = cut ? 1 : 0
      streetMap.value = target.texture
      origin.copy(rig.position)
      write = 1-write
      face = 0
    }
  }
  return function reflect(car, observer=car?.p) {
    if (scene.userData.graphics.name!=='max') {
      if (targets) {
        reset()
        for (const target of targets) target.dispose()
        targets = undefined
      }
      return
    }
    if (!car) {
      if (streetMap.value) reset()
      return
    }
    if (!targets) start()
    const seconds = scene.userData.seconds ?? 0
    if (streetPrevious.value) {
      streetBlend.value = seconds<swapTime ? 1 : T.MathUtils.smoothstep(seconds-swapTime,0,.085)
      // Release the old map before reusing it as the next capture target.
      if (streetBlend.value===1) streetPrevious.value = null
    }
    up.set(0,1,0).applyQuaternion(car.obj.quaternion)
    roadPlane.value.set(up.x,up.y,up.z,-up.dot(car.p))
    capture(car,seconds)
    const match=1-T.MathUtils.smoothstep(Math.abs(mappedNight-night.value),.07,.27)
    // Share one sky and street capture with adjacent traffic. Walking past
    // the interaction radius shouldn't switch the parked car's paint.
    for (const other of cars) {
      const d = Math.max(other.p.distanceToSquared(observer),other.p.distanceToSquared(origin))
      other.reflection.value = .94*match*(1-T.MathUtils.smoothstep(d,6*6,14*14))
    }
  }
}
