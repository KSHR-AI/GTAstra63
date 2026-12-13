import * as T from 'three'
import { fishingCutter } from './trawler.js'
import {night} from './daylight.js'
import {lightScatter} from './wharf-light.js'

// One instanced batch per rig. All measurements are in metres, with
// the waterline at y=0 and the bow facing +X. Narrow rods share the hull draw.
function vessel(type,distant=false) {
  const positions=[], colors=[], cloth=[], glazing=[]
  const ivory=0xe5dcc7, brass=0xad8851, timber=0x8b5531, steel=0x69757a, glass=0x213743
  const launch=type==='launch', cutter=type==='cutter'
  const paint=launch?0x9d3420:cutter?0x215255:0x243f5c
  const rgb=new T.Color()
  function face(a,b,c,color,shade=0){
    positions.push(...a,...b,...c)
    rgb.set(color)
    for(let k=0;k<3;k++){
      colors.push(rgb.r,rgb.g,rgb.b)
      cloth.push(shade)
      glazing.push(color===glass?1:0)
    }
  }
  function panel(a,b,c,d,color,shade){
    face(a,b,c,color,shade)
    face(a,c,d,color,shade)
  }
  function rod(a,b,width,color,cloth=0){
    if(distant && width<.115)return
    const d=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const u=new T.Vector3().crossVectors(d,Math.abs(d.y)>.9?new T.Vector3(0,0,1):new T.Vector3(0,1,0)).normalize()
    const v=new T.Vector3().crossVectors(d,u)
    for(const axis of [u,v]){
      const offset=(p,s)=>new T.Vector3(...p).addScaledVector(axis,s*width*.5).toArray()
      panel(offset(a,1),offset(b,1),offset(b,-1),offset(a,-1),color,cloth)
    }
  }
  function cabin(x,y,length,width,height,color,taper=1){
    const corner=(a,b,h)=>[x+a*length*.5*(h?taper:1),y+h*height,b*width*.5*(h?taper:1)]
    for(const side of [-1,1]){
      panel(corner(side,-1,0),corner(side,1,0),corner(side,1,1),corner(side,-1,1),color)
      panel(corner(-1,side,0),corner(1,side,0),corner(1,side,1),corner(-1,side,1),color)
    }
    panel(corner(1,1,1),corner(1,-1,1),corner(-1,-1,1),corner(-1,1,1),color)
  }
  // A rising sheer line, flared bow, recessed waterline and teak cap rail.
  const sections=[[-6,1.07,1.23],[-5.4,1.47,1.16],[-3.7,1.8,1.08],[-1.6,1.94,1.04],
    [.7,1.9,1.07],[2.6,1.62,1.14],[4.5,1,1.32],[5.9,.37,1.49],[6.65,0,1.62]]
  const edge=([x,w,h],side,y=1,width=1)=>[x,y*h,w*side*width]
  const step=distant?2:1
  for(let i=step;i<sections.length;i+=step){
    const a=sections[i-step],b=sections[i]
    panel(edge(a,-1),edge(b,-1),edge(b,1),edge(a,1),timber)
    for(const side of [-1,1]){
      function strake(lo,hi,w,v,color){
        panel(edge(a,side,lo,w),edge(a,side,hi,v),edge(b,side,hi,v),edge(b,side,lo,w),color)
      }
      if(distant){
        strake(-.52,.79,.63,.99,paint)
        strake(.79,1,.99,1,cutter?brass:ivory)
        continue
      }
      strake(-.8,.13,.43,.81,0x352e2e)
      strake(.13,.25,.81,.87,ivory)
      strake(.25,.79,.87,.99,paint)
      strake(.79,.94,.99,1,cutter?brass:ivory)
      strake(.94,1,1,1,0x35281e)
      const high=s=>{const p=edge(s,side);p[1]+=.57;return p}
      rod(high(a),high(b),.038,steel)
      rod(edge(a,side),high(a),.047,steel)
    }
  }
  const stern=sections[0]
  panel(edge(stern,-1),edge(stern,1),edge(stern,1,-.6,.61),edge(stern,-1,-.6,.61),paint)
  cabin(-.15,1,5.9,2.75,.52,ivory,.89)
  cabin(-.15,1.5,5.2,2.52,.43,glass,.88)
  cabin(-.15,1.92,4.96,2.5,.11,ivory)
  for(const s of [-1,1]){
    for(let k=-2;k<=2;k++)rod([k,1.5,s*1.265],[k*.88,1.94,s*1.12],.1,ivory)
    rod([-5.88,1.2,s],[-5.88,1.93,s],.085,steel)
    for(let k=-2;k<=2;k+=2)rod([k,1.05,1.91*s],[k,.55,1.91*s],.19,0xb7bab4)
  }
  // A helmsman in an oilskin jacket. At fleet distances the jacket, cap and
  // stance read in silhouette, so a few crossed sections suffice.
  function sailor(x,z,coat){
    if(distant)return
    const hip=[x,1.95,z]
    for(const side of [-1,1]){
      rod([x+.08*side,1.127,z+.158*side],hip,.159,0x32383f)
      rod([x,2.351,z+.177*side],[x+.236,2.018,z+.227*side],.125,coat)
    }
    rod(hip,[x,2.431,z],.411,coat)
    rod([x,2.407,z],[x+.027,2.656,z],.207,0xb37554)
    rod([x,2.589,z],[x,2.716,z],.249,0x273749)
  }
  if(launch){
    cabin(.7,2,2.9,2.2,.38,paint)
    cabin(.7,2.38,2.8,2.2,.94,glass,.9)
    cabin(.7,3.32,3.1,2.36,.16,ivory)
    for(const s of [-1,1]){
      for(const x of [-.67,.46,1.15,2.07])rod([x,2.36,s*1.11],[x*.9+.07,3.34,s],.124,ivory)
      rod([-4.3,1.1,s*1.4],[-3.3,2.4,s*1.4],.12,steel)
      rod([-3.33,2.414,s*1.398],[0,5.711,0],.039,brass)
      rod([1.075,3.42,s*.93],[.81,4.723,s*.95],.045,steel)
      rod([-.673,3.558,s*1.031],[-.364,3.558,s*1.031],.155,s<0?0xfd5435:0x4cdd94)
      if(distant)continue
      const hoop=t=>[1.456+.291*Math.cos(t),2.298+.291*Math.sin(t),s*1.168]
      for(let i=0;i<10;i++){
        rod(hoop(i*Math.PI/5),hoop((i+1)*Math.PI/5),.137,i%3?0xff6525:ivory)
      }
    }
    for(const k of [-1,1]){
      rod([2.104,2.373,.369*k],[1.962,3.321,.325*k],.092,ivory)
      rod([2.43,1.477,.427*k],[2.12,1.94,.367*k],.075,ivory)
    }
    sailor(-4.636,.726,0xebaf35)
    sailor(-3.683,-.845,0xb45638)
    rod([0,3.4,0],[0,5.9,0],.14,steel)
    rod([-.72,4.25,0],[.72,4.25,0],.18,ivory)
    rod([0,5.788,0],[5.934,1.557,0],.044,steel)
    face([0,5.864,0],[0,5.283,0],[-1.522,5.393,.232],0xf0ad27,-1)
    cabin(-4.351,1.106,1.636,.688,.504,timber)
    rod([-1.7,2,0],[-2,3.54,0],.42,0x433d3b)
    rod([-2,3.54,0],[-2.1,3.91,0],.45,paint)
  }else{
    sailor(-4.784,-.809,cutter?0xffb733:0xc94526)
    const mast=cutter?1.3:.68,top=cutter?14.6:16.4
    rod([mast,1,0],[mast,top,0],.16,cutter?timber:steel)
    rod([mast,2.32,0],[cutter?-3.08:-4.81,2.25,.36],.17,timber)
    rod([-5.81,1.27,0],[mast,top,0],.043,steel)
    rod([6.6,1.59,0],[mast,top-.65,0],.048,steel)
    for(const s of [-1,1]){
      rod([mast,top*.57,0],[mast,top*.57,1.29*s],.08,steel)
      rod([-.65,1.1,s*1.9],[mast,top*.57,s*1.29],.043,steel)
      rod([mast,top*.57,s*1.29],[mast,top,0],.045,steel)
    }
    face([mast,top,0],[mast,top-.54,0],[mast-1.39,top-.34,.17],0xb52e1b,-1)
    // Different camber and twist on each tack. Broad cloth panels and seams
    // transmit part of the back light, with the leech and foot reinforced.
    function sail(base,span,foot,peak,belly){
      const point=(u,v)=>[base+span*(1-v)*u*(1+.24*v),foot+(peak-foot)*v+(.31*u-.24*Math.sin(Math.PI*u))*(1-v),
        (1-v)*(Math.sin(u*3.142)*belly+u*(.35+v*.86))]
      // Preserve the painted band and wind deformation on the small rig,
      // but let the sail span several courses of cloth between vertices.
      const strips=distant?3:7
      const rows=distant?[0,3,5,6,7,9]:[0,1,2,3,4,5,6,7,8,9]
      for(let i=0;i<strips;i++)for(let row=0;row<rows.length-1;row++){
        const j=rows[row],u=i/strips,v=j/9,b=(i+1)/strips,d=rows[row+1]/9
        const shade=.16+.19*(1-u)+.09*v
        const tone=cutter?(j===5||j===6?0x994123:0xd8b387):j===6?0x697d87:0xf0eadc
        if(d===1)face(point(u,v),point(b,v),point(b,d),tone,shade)
        else panel(point(u,v),point(b,v),point(b,d),point(u,d),tone,shade)
        if(j%2===0)rod(point(u,v),point(b,v),j===0 ? .083 : .036,0xac9e83,.001)
      }
      rod(point(1,0),point(1,1),.062,0x8b7357,.001)
    }
    sail(mast-.12,cutter?-4.24:-5.69,2.46,top-.65,1.22)
    sail(mast+.23,5.18,1.9,top-1.24,-.78)
    if(cutter){
      rod([-3.55,1.06,0],[-3.55,8.54,0],.135,timber)
      sail(-3.68,-2.29,2.35,8.31,.46)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('cloth',new T.Float32BufferAttribute(cloth,1))
  g.setAttribute('glazing',new T.Float32BufferAttribute(glazing,1))
  g.computeVertexNormals()
  return g
}

// Constant-speed racetrack with rounded turns, offshore of every mooring.
function sailRoute(boat,seconds){
  const r=30, leg=468, turn=Math.PI*r
  let d=(boat.start+seconds*boat.speed)%(2*(leg+turn))
  const returning=d>=leg+turn
  if(returning)d-=leg+turn
  const sign=returning?-1:1
  const angle=Math.max(0,d-leg)/r
  boat.x=sign*(Math.min(d,leg)-leg/2+r*Math.sin(angle))
  boat.z=-451+sign*r*Math.cos(angle)
  boat.heading=angle+(returning?Math.PI:0)
}

// Fraction of mainsail and jib set, canvas tint, and height of the mast.
// Neighbouring boats at the moorings stow their sails in different ways.
function sailPlan(b){
  if(b.type!=='sloop')return [1,1,0,1]
  if(b.speed)return [.91,1,.11,1]
  if(b.z<-460){
    if(b.x< -40)return [.88,.036,.17,.95]
    if(b.x< -30)return [.025,.03,.52,.89]
    if(b.x<0)return [.71,.69,.09,.87]
    if(b.x<50)return [1,.92,.33,1]
    return [.025,.03,.72,.86]
  }
  if(b.x<0)return [.027,.03,.51,.89]
  if(b.x<90)return [.028,.03,.8,.92]
  return [.71,.035,.48,.96]
}

// A single draw per rig. Select the detailed shape if any visible boat
// in that batch is close enough. Compact the sail plans in lockstep with
// the poses, including when a paused camera changes the visible subset.
function fleetRig(type,group,material){
  const close=vessel(type),far=vessel(type,true)
  const plans=group.map(sailPlan),poses=group.map(()=>new T.Matrix4())
  const order=[]
  const attribute=new T.InstancedBufferAttribute(new Float32Array(group.length*4),4)
  attribute.setUsage(T.DynamicDrawUsage)
  for(const shape of [close,far])shape.setAttribute('sailPlan',attribute)
  const mesh=new T.InstancedMesh(close,material,group.length)
  mesh.name=type==='sloop'?'Bay sailboats':'Bay '+type
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  const bounds=new T.Sphere()
  function submit(camera,frustum,range,moved){
    let count=0,changed=false,detailed=!camera
    for(let i=0;i<group.length;i++){
      const {x,z,size}=group[i]
      bounds.center.set(x,6*size-1,z)
      bounds.radius=12.5*size
      if(camera && !frustum.intersectsSphere(bounds))continue
      if(camera && camera.position.distanceToSquared(bounds.center)<(range*size)**2)detailed=true
      if(order[count]!==i){
        order[count]=i
        attribute.array.set(plans[i],count*4)
        changed=true
      }
      if(changed||moved)mesh.setMatrixAt(count,poses[i])
      count++
    }
    order.length=count
    mesh.geometry=detailed?close:far
    mesh.count=count
    mesh.visible=count>0
    if(changed)attribute.needsUpdate=true
    if(count && (changed||moved))mesh.instanceMatrix.needsUpdate=true
  }
  return {group,mesh,poses,submit}
}

// Local +X is forward, so port is -Z and starboard is +Z. The side
// sectors meet at the bow and end 22.5 degrees abaft the beam. Keep
// the point positions on the full rolling hull, including the stowed
// mast height of each moored boat.
function runningLights(scene,boats){
  const {points,lights,positions,facing}=lightScatter(scene,boats.length*4,'Bay running lights')
  const layouts=boats.map((boat,i)=>{
    const base=i*4
    lights.setXYZW(base,2.76,.042,.017,1.16)
    lights.setXYZW(base+1,.015,1.75,.39,1.16)
    lights.setXYZW(base+2,1.32,1.19,.88,1.04)
    lights.setXYZW(base+3,1.21,.94,.57,.92)
    const launch=boat.type==='launch',cutter=boat.type==='cutter'
    const [x,y,z]=i===0?[2.89,4.19,1.541]:launch?[-.516,3.558,1.031]:[1.99,2.062,1.18]
    const mast=2.24+((cutter?14.6:16.4)-2.24)*sailPlan(boat)[3]
    return [[x,y,-z],[x,y,z],i===0?[-1.567,9.304,0]:launch?[0,5.9,0]:[cutter?1.3:.68,mast,0],
      i===0?[-7.09,1.84,0]:[-5.88,1.886,0]]
  })
  points.frustumCulled=false
  positions.setUsage(T.DynamicDrawUsage)
  facing.setUsage(T.DynamicDrawUsage)
  const point=new T.Vector3()
  return {
    points,
    update(i,pose){
      const yaw=pose.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw)
      for(let k=0;k<4;k++){
        const j=i*4+k
        point.fromArray(layouts[i][k]).applyMatrix4(pose.matrix)
        positions.setXYZ(j,point.x,point.y,point.z)
        if(k<2){
          const across=k===0?-.83147:.83147
          facing.setXYZ(j,.55557*c+across*s,-.55557*s+across*c,.55557)
        }else if(k===3)facing.setXYZ(j,-c,s,.38268)
      }
    },
    commit(){positions.needsUpdate=facing.needsUpdate=true}
  }
}

export function harbor(scene,random,waves) {
  const moorings=[[-27,-352],[46,-332],[-81,-385],[110,-391]]
  for(let i=0;i<32;i++){
    const x=random()*610-305,z=i<21?-320-random()*75:330+random()*76
    if(Math.abs(x)>35 && moorings.every(([a,b])=>Math.hypot(a-x,b-z)>34))moorings.push([x,z])
  }
  // Move the launch under Juniper's west lane into the inlet. Do this
  // after spacing the seeded moorings so later boats keep their slots.
  const westLane=moorings.findIndex(([x,z])=>x< -132 && x>=-146 && z>=370)
  if(westLane>=0)moorings[westLane]=[-228,341]
  moorings.push([-52,-517,.61],[-22,-574,.67],[-36,-509,.56],[36,-524,.55],[82,-514,.71])
  const boats=moorings.map(([x,z,size],i)=>({
    x,z,size:size??.72+random()*.51,heading:random()*2-1,phase:random()*6.28,
    type:size?'sloop':['cutter','launch','sloop','sloop','launch'][i%5], speed:0
  }))
  boats.push({type:'sloop',start:170,speed:4.6,size:1,phase:.73},
             {type:'launch',start:655,speed:4.6,size:1.16,phase:4.7})
  scene.userData.boats=boats
  const wakes=waterline(scene,boats,waves)
  const lamps=runningLights(scene,boats)
  const fabric=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  fabric.onBeforeCompile = shader => {
    shader.uniforms.harborTime=wakes.material.uniforms.clock
    shader.uniforms.wharfNight=night
    shader.uniforms.bayCloud=scene.userData.weather?.cloud??{value:0}
    shader.vertexShader='attribute float cloth,glazing; attribute vec4 sailPlan; varying float canvasLight; varying vec4 cabin; uniform float harborTime;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        canvasLight=max(0.,cloth);
        cabin=vec4(position,glazing*(.41+.59*fract(dot(instanceMatrix[3].xz,vec2(.614,.369)))));
        float gust=harborTime*2.4+instanceMatrix[3].x+position.y*.46;
        if(cloth<0.)transformed.z+=position.z*1.36*sin(gust*3.);
        if(cloth>0.) {
          // Gather the mainsail along its boom and the jib along the stay.
          bool jib=position.x>.8;
          float spread=jib?sailPlan.y:sailPlan.x;
          float stowed=jib?15.75-2.37*(position.x-.68):2.31;
          transformed.y=mix(stowed,position.y,spread);
          transformed.z*=mix(.17,1.,spread)*(1.+.058*sin(gust));
          vColor.rgb*=mix(vec3(.91,.91,.88),vec3(.33,.39,.44),sailPlan.z);
          canvasLight*=spread;
        }
        transformed.y-=max(0.,transformed.y-2.24)*(1.-sailPlan.w);
      `)
    shader.fragmentShader='varying float canvasLight; varying vec4 cabin; uniform float bayCloud,wharfNight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
      if(canvasLight>0.) {
        outgoingLight+=diffuseColor.rgb*vec3(1.,.9,.74)*canvasLight*(.85-.71*bayCloud)*(1.-.975*wharfNight);
        outgoingLight/=1.+.49*outgoingLight;
      }
      if(cabin.w>0. && wharfNight>0.){
        float ceiling=cabin.y>2.?smoothstep(2.38,3.32,cabin.y):smoothstep(1.5,1.93,cabin.y);
        float pane=fract(cabin.x+.913*cabin.z+3.*cabin.w);
        float blind=smoothstep(.18,.43,pane)*(1.-smoothstep(.58,.84,pane));
        float lamp=cabin.w*(.18+ceiling)*(1.-.86*blind*(1.-ceiling));
        outgoingLight+=lamp*vec3(1.7,.82,.278)*wharfNight;
      }
      #include <opaque_fragment>
    `)
  }
  const hulls = ['sloop','cutter','launch'].map(type=>{
    const group=boats.filter(b=>b.type===type && b!==boats[0])
    const rig=fleetRig(type,group,fabric)
    scene.add(rig.mesh)
    return rig
  })
  // Keep the original fishing cutter's index, phase and mooring. It uses
  // a local LOD so the high detail rig isn't submitted from across town.
  const cutter=fishingCutter(wakes.material.uniforms.clock)
  scene.add(cutter)
  hulls.push({group:[boats[0]],mesh:cutter})
  const pose=new T.Object3D()
  let last
  function bob(){
    const t=scene.userData.skyClock?.value ?? scene.userData.seconds ?? 0
    const refresh=lamps.points.visible!==(night.value>0)
    lamps.points.visible=night.value>0
    if(last===t&&!refresh)return false
    last=t
    wakes.material.uniforms.clock.value=t
    for(const {group,mesh,poses} of hulls) group.forEach((boat,i)=>{
      if(boat.speed)sailRoute(boat,t)
      const {x,z,size,heading,phase}=boat
      const swell=t*1.36+phase
      const yaw=heading+(boat.speed?0:.086*Math.sin(t*.26+phase))
      pose.position.set(x,-1,z)
      pose.rotation.set(0,yaw,0,'YXZ')
      pose.scale.setScalar(size)
      pose.updateMatrix()
      wakes.setMatrixAt(boat.index,pose.matrix)
      pose.position.y+=Math.sin(swell)*.128
      pose.rotation.x=.059*Math.sin(swell)
      pose.rotation.z=.028*Math.cos(swell)
      pose.updateMatrix()
      if(lamps.points.visible)lamps.update(boat.index,pose)
      if(mesh===cutter){
        cutter.position.copy(pose.position)
        cutter.quaternion.copy(pose.quaternion)
        cutter.scale.copy(pose.scale)
        cutter.updateMatrixWorld(true)
      }else poses[i].copy(pose.matrix)
    })
    wakes.instanceMatrix.needsUpdate=true
    if(lamps.points.visible)lamps.commit()
    return true
  }
  const frustum=new T.Frustum(),projection=new T.Matrix4()
  function update(camera){
    const moved=bob()
    let range=0
    if(camera){
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      if(camera.name!=='Water reflection')range=206*Math.max(1,camera.projectionMatrix.elements[5]/2.4)
    }
    for(const rig of hulls)rig.submit?.(camera,frustum,range,moved)
  }
  update()
  // Update before Three uploads instance matrices, including on the first
  // frame following an arbitrary seek in the camera tour.
  const previous=scene.onBeforeRender
  scene.onBeforeRender=function(...args){
    previous.apply(this,args)
    update(args[2])
  }
}

// Each local patch samples the same wind waves as the bay. Intersect the
// reflected sightline with a simplified hull and sail profile, then add
// broken foam from the bow and the trailing wake of vessels under way.
function waterline(scene,boats,waves){
  const g=new T.PlaneGeometry(54,54).rotateX(-Math.PI/2)
  const craft=[]
  boats.forEach((b,i)=>{
    b.index=i
    const [main,jib,,mast]=sailPlan(b)
    const height=b.type==='sloop'?2+14*mast*Math.max(main,jib):b.type==='launch'?3.5:i===0?9.4:14
    craft.push(height,b.speed/4.6,i===0?1:b.type==='launch'?-1:0)
  })
  g.setAttribute('craft',new T.InstancedBufferAttribute(new Float32Array(craft),3))
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,fog:true,
    uniforms:{wind:{value:waves},clock:scene.userData.skyClock??{value:0},wharfNight:night,
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      bayMist:scene.userData.weather?.mist??{value:0},
      waterReflection:scene.userData.waterReflection??={value:0}},
    vertexShader:`
      #include <fog_pars_vertex>
      attribute vec3 craft;
      varying vec2 p, water;
      varying vec3 details;
      varying vec3 eye;
      void main(){
        p=position.xz;
        details=craft;
        vec4 world=instanceMatrix*vec4(position,1.);
        water=world.xz;
        vec3 delta=cameraPosition-instanceMatrix[3].xyz;
        eye=(delta*mat3(instanceMatrix))/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz);
        vec4 mvPosition=viewMatrix*world;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      uniform float clock,waterReflection,bayMist,wharfNight;
      uniform sampler2D wind;
      varying vec2 p, water;
      varying vec3 details;
      varying vec3 eye;
      void main(){
        vec2 a=texture2D(wind,water*.049-vec2(.02,.031)*clock,-.7).rg-.502;
        vec2 b=texture2D(wind,water*.14+vec2(.01,-.067)*clock,-.7).rg-.502;
        vec2 ray=normalize(p-eye.xz);
        float dist=length(p-eye.xz);
        float t=-dot(p,ray);
        float width=abs(ray.y)*4.7+1.46;
        float dx=abs(dot(p,vec2(-ray.y,ray.x))+(a.x+b.y)*min(t,5.));
        float h=t*(eye.y/max(.1,dist)+.23*a.y+.16*b.x);
        float sail=1.-smoothstep(.68,1.,dx/width+max(0.,h-2.)/details.x);
        float hull=1.-smoothstep(.74,1.14,dx/width);
        vec3 image=mix(vec3(.024,.042,.06),vec3(.56,.49,.4),smoothstep(.5,2.2,h));
        float reflection=mix(hull,sail,smoothstep(.8,2.2,h))*step(0.,t)*smoothstep(-.65,.3,h)*(1.-waterReflection);
        float shade=1.-smoothstep(.57,1.17,length((p+a*.65)/vec2(7.,3.2)));
        // Roll the leading edge of the wash against the actual waterline.
        // The large fishing cutter sits wider and carries a fuller stern.
        bool fishing=details.z>.5;
        vec2 size=fishing?vec2(7.52,2.02):vec2(6.32,1.51);
        float x=p.x/size.x;
        float beam=size.y*(1.-.45*x-.54*x*x);
        float edge=max(abs(p.y)-beam,max(-p.x-size.x*.95,p.x-size.x));
        float ripple=edge+.34*a.x+.21*b.y;
        float splash=(1.-smoothstep(.01,.24,abs(ripple-.11)))*smoothstep(.07,.44,b.x-a.y);
        float foam=splash*(.38+.58*details.y);
        if(details.y>.0){
          float lag=max(0.,6.34-p.x);
          float crest=abs(p.y)+.68*a.x+.32*b.y;
          float outer=abs(crest-.37*lag);
          float inside=abs(crest-.27*lag+.38*sin(1.45*lag-2.3*clock));
          float wake=(1.-smoothstep(.08,.41+.033*lag,outer))+.49*(1.-smoothstep(.1,.67,inside));
          wake*=smoothstep(.1,1.,lag)*(1.-smoothstep(6.,31.,lag));
          // Wash breaks around the transom, then spreads into the prop wash.
          float trail=(1.-smoothstep(.44,1.18+lag*.051,crest))*smoothstep(11.,13.,lag);
          float froth=smoothstep(-.23,.32,a.y+b.y+.1*sin(4.*lag-6.*clock));
          foam+=(wake+trail*(.55+.24*cos(1.69*lag-3.*clock)))*froth;
        }
        vec3 c=mix(image,vec3(.009,.032,.04),shade);
        c=mix(c,vec3(.67,.80,.8),smoothstep(.02,.27,foam));
        float alpha=max(.62*shade+.36*reflection,min(.89,.82*foam));
        if(wharfNight>0.){
          // Broken streaks from the wheelhouse, and the running light on
          // the visible side. Use the same wave slopes as the hull shadow.
          c*=mix(vec3(1.),vec3(.036,.067,.117),wharfNight);
          bool launch=details.z<-.5;
          vec2 lateral=vec2(-ray.y,ray.x);
          vec2 shimmer=(a+.62*b)*(.52+.14*max(t,0.));
          float lane=abs(dot(p+shimmer-vec2(fishing?1.32:0.,0.),lateral));
          float gold=1.-smoothstep(.03,1.84,lane);
          vec2 nav=fishing?vec2(2.89,1.54):launch?vec2(-.52,1.03):vec2(2.,1.18);
          nav.y*=sign(eye.z);
          float side=1.-smoothstep(.04,.46,abs(dot(p+shimmer-nav,lateral)));
          side*=smoothstep(-.04,.31,abs(ray.y))*(1.-smoothstep(.32,.45,ray.x));
          float sparkle=smoothstep(.015,.37,a.x+.6*b.x+b.y);
          float tail=smoothstep(.1,1.,t)*(1.-smoothstep(2.,15.,t));
          tail*=1.-smoothstep(2.1,6.8,h);
          float wet=wharfNight*tail*(.06+.94*sparkle);
          vec3 signal=eye.z<0.?vec3(1.,.021,.006):vec3(.008,.97,.24);
          c+=wet*(gold*vec3(.81,.364,.079)+side*signal);
          alpha=max(alpha,wet*max(gold*.72,side));
        }
        alpha*=1.-smoothstep(15.,26.,length(p));
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          alpha*=1.-smoothstep(0.,.6,bayMist)*smoothstep(fogNear,fogFar,vFogDepth);
        #endif
        gl_FragColor=vec4(c,alpha);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.InstancedMesh(g,mat,boats.length)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.name='Hull reflections and wakes'
  mesh.boundingSphere=new T.Sphere(new T.Vector3(),740)
  scene.add(mesh)
  return mesh
}
