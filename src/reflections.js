import * as T from 'three'

// Capture the actual neighbourhood from roof height. The normal scene's
// environment still supplies diffuse bounce and the wide roughness lobes.
// Only polished surfaces sample this map, with a small parallax correction
// for the difference between the camera at the roof and the shaded panel.
const radiance = T.ShaderChunk.envmap_physical_pars_fragment.replace(
  'return envMapColor.rgb * envMapIntensity;',
  `vec3 base = envMapColor.rgb * envMapIntensity;
   if (streetWeight <= 0. || roughness > .56) return base;
   vec3 point = cameraPosition - (vec4(vViewPosition,0.) * viewMatrix).xyz;
   float span = mix(16.,80.,smoothstep(.35,.95,reflectVec.y));
   float lod = clamp(roughness*9.-.32,0.,5.);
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
       uniform float streetWeight,streetBlend;
       ` + radiance)
  }
}

// Reuse the same meshes, atlas UVs and street transforms as the main camera.
// A probe doesn't need the trim, animated characters, or another shadow pass.
function localScene(world) {
  const scene = new T.Scene()
  const sky = world.getObjectByName('Marine sky')?.clone()
  if (sky) scene.add(sky)
  scene.background = world.fog.color
  const sun = world.children.find(c=>c.isDirectionalLight)
  const direct = new T.DirectionalLight(sun.color,sun.intensity)
  direct.position.copy(world.userData.sunDirection)
  scene.add(direct,new T.HemisphereLight(0xc9dfff,0xffcf9a,1.05))
  const road = new T.Mesh(new T.PlaneGeometry(180,180),new T.MeshBasicMaterial({color:0x686466}))
  road.rotation.x = -Math.PI / 2
  scene.add(road)
  const batches = []
  for (const source of world.children) {
    if (!source.isInstancedMesh || !source.userData.streetReflection) continue
    const {map,side,alphaTest,vertexColors} = source.material
    const material = new T.MeshLambertMaterial({map,side,alphaTest,vertexColors})
    const mesh = new T.InstancedMesh(source.geometry,material,source.instanceMatrix.count)
    if (source.instanceColor) mesh.instanceColor = source.instanceColor.clone()
    scene.add(mesh)
    batches.push({source,mesh})
  }
  function place(origin) {
    sky?.position.copy(origin)
    road.position.copy(origin)
    road.position.y -= 1.32
    for (const {source,mesh} of batches) {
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
  const shared = {streetMap,streetOrigin,streetLastOrigin,streetPrevious,streetBlend}
  for (const car of cars) {
    const streetWeight = new T.Uniform(0)
    car.reflection = streetWeight
    for (const m of car.obj.userData.reflectionMaterials) coat(m,{...shared,streetWeight})
  }
  let local, rig, targets, face=0, write=0, swapTime=0
  function start() {
    local ??= localScene(scene)
    const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType
    targets = [0,1].map(()=>new T.WebGLCubeRenderTarget(128,{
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
  renderer.domElement.addEventListener('webglcontextrestored',reset)
  const roof = new T.Vector3()
  function capture(car, seconds) {
    roof.copy(car.p)
    roof.y += 1.32
    const distance = origin.distanceToSquared(roof)
    const first = !streetMap.value || distance > 30*30
    if (first) face=0
    if (face===0) {
      if (!first && (distance<4*4 || streetBlend.value<1)) return
      // A new view may have no previous frame, e.g. when loading a save.
      // Prime the neighbourhood's visibility buffers before copying them.
      if (first) {
        camera.updateMatrixWorld()
        scene.onBeforeRender(renderer,scene,camera)
      }
      rig.position.copy(roof)
      rig.updateMatrixWorld()
      local.place(rig.position)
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
      streetPrevious.value = first ? null : streetMap.value
      streetLastOrigin.value.copy(origin)
      swapTime = seconds
      streetBlend.value = first ? 1 : 0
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
    capture(car,seconds)
    // Share one sky and street capture with adjacent traffic. Walking past
    // the interaction radius shouldn't switch the parked car's paint.
    for (const other of cars) {
      const d = Math.max(other.p.distanceToSquared(observer),other.p.distanceToSquared(origin))
      other.reflection.value = .94*(1-T.MathUtils.smoothstep(d,6*6,14*14))
    }
  }
}
