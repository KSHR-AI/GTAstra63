import * as T from 'three'
import {matureTree} from './hyde-canopy.js'
import {record} from './obstacles.js'
import {frondMesh,palmMesh,sprayMesh} from './treeMesh.js'
import {leaflets,palmBark,broadleaf,bark} from './treeTextures.js'

const PI = Math.PI
const skip=()=>{}

// Only clear the sightline from the follow camera to the player. Reflections,
// lookouts, shadows and the view beyond the player keep the whole canopy.
const subjects=new WeakMap()
export function focusThroughLeaves(camera,position,driving){
  if(!position){subjects.delete(camera);return}
  let subject=subjects.get(camera)
  if(!subject)subjects.set(camera,subject=new T.Vector4())
  subject.set(position.x,position.y+(driving?.85:1.04),position.z,driving?1.43:.78)
}

const sightline=`
  if(leafSubject.w>0. && vViewPosition.z<12.){
    vec3 ray=leafSubject.xyz;
    float t=dot(-vViewPosition,ray)/max(.01,dot(ray,ray));
    if(t<1.02){
      vec3 separation=vViewPosition+ray*max(0.,t);
      separation.y*=.72;
      float radius=mix(.68,leafSubject.w,clamp(t,0.,1.));
      float edge=length(separation)/radius;
      float strength=1.-smoothstep(.86,1.02,t);
      float fade=strength*(1.-smoothstep(.71,1.22,edge));
      // Use the same coverage in overlapping cards so a dense bush can't
      // close the opening. Stable screen noise softens the outer edge.
      float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(threshold<fade)discard;
    }
  }
`

// Share this clock across the planted beds and the palm crowns. Flex the tips
// more than the roots and let a wind front travel along the street.
function foliage(map,palm=false,softEdges=palm,seconds=new T.Uniform(0)) {
  const material = new T.MeshLambertMaterial({
    map, alphaTest: softEdges && !palm ? .32 : .24, side: T.DoubleSide, alphaToCoverage: true
  })
  // Transmission tint and sheen for waxy palm blades and small glossy leaves.
  const optics=palm ? new T.Vector4(.76,.94,.62,.18) : new T.Vector4(.73,.94,.72,.34)
  const bend=shader=>{
    shader.uniforms.breezeTime=seconds
    shader.vertexShader = 'uniform float breezeTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
      #include <begin_vertex>
      float phase = dot(instanceMatrix[3].xz, vec2(.24, .14)) + breezeTime * 1.46;
      float flutter = sin(phase*2.84 + instanceMatrix[0].x*3. + 2.*position.x);
      float gust = sin(phase) + .31*sin(phase*1.57);
      float tip = uv.y*uv.y;
      // Project one world-space gust onto the local axes of each spray.
      vec3 sway = transpose(mat3(instanceMatrix))*vec3(.043,.012,.032);
      float amplitude = min(1.,.056*inversesqrt(max(dot(sway,sway),.0001)));
      transformed += sway * amplitude * tip * gust;
      transformed.y += .022 * tip * flutter;
      `)
  }
  if(softEdges){
    // The sun sees the same tips as the eye, including off-camera trees.
    // Ignore the player cutout. Three uses .5 for MSAA cutouts in its
    // single-sample depth map. Allow for the extra mip filtering of slender
    // pinnae and leaf groups when the sun sees them at a grazing angle.
    const depth=material.canopyDepth=new T.MeshDepthMaterial()
    depth.onBeforeCompile=shader=>{
      bend(shader)
      shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',
        'if(diffuseColor.a < .425) discard;')
    }
    material.addEventListener('dispose',()=>depth.dispose())
  }
  const sight=new T.Vector4(0,0,0,0)
  material.onBeforeRender = (_,scene,camera) => {
    if(!softEdges)seconds.value=scene.userData.seconds??scene.userData.skyClock?.value??0
    const subject=subjects.get(camera)
    if(subject){
      sight.set(subject.x,subject.y,subject.z,1).applyMatrix4(camera.matrixWorldInverse)
      sight.w=subject.w
    }else sight.w=0
  }
  material.onBeforeCompile = shader => {
    shader.uniforms.leafSubject = {value:sight}
    shader.uniforms.leafOptics = {value:optics}
    // Center sample coverage on the cutout contour. The default ramp starts
    // at the cutoff and erodes narrow tips as their footprint grows.
    const cutout=softEdges ? `
      #ifdef ALPHA_TO_COVERAGE
        float width = clamp(fwidth(diffuseColor.a)*.65, .04, .30);
        diffuseColor.a = smoothstep(alphaTest-width*.65, alphaTest+width, diffuseColor.a);
        if (diffuseColor.a == 0.) discard;
      #else
        #include <alphatest_fragment>
      #endif
    ` : '#include <alphatest_fragment>'
    shader.fragmentShader='uniform vec4 leafSubject, leafOptics;\n'+shader.fragmentShader.replace(
      '#include <alphatest_fragment>',cutout+'\n'+sightline)
    bend(shader)
    // Use the shadowed sunlight from Three's lighting pass. Backlit leaf
    // tissue transmits warm light. Grazing highlights pick out the folds.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float back = saturate(.12-dot(geometryNormal, directLight.direction));
        float forward = saturate(dot(-geometryViewDir, directLight.direction));
        float glint = saturate(dot(reflect(-directLight.direction,geometryNormal),geometryViewDir));
        float exposed = smoothstep(.075,.34,diffuseColor.g);
        // Thin blades and pale tips scatter light toward the eye. Concentrate
        // the amber fringe on this tissue while keeping the interior cool.
        float rim = exposed * forward * forward;
        vec3 through = diffuseColor.ggb * leafOptics.rgb *
          (vec3(.61) + exposed*.44 + rim*vec3(.85,.37,.05));
        vec3 sun = directLight.color * RECIPROCAL_PI;
        reflectedLight.directDiffuse += sun * (through * (.11+back*(.52+.86*forward))
          + leafOptics.w * pow(glint,18.) * exposed);
        // Permit some light through overlapping layers. Keep the dark
        // branches in shade while the exposed tips and veins pick up gold.
        vec3 filtered = directionalLights[0].color * RECIPROCAL_PI - sun;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * .053 +
          filtered * through * (.055 + (.13+.49*exposed)*back*forward + .12*rim);
      #endif
      `)
  }
  material.customProgramCacheKey=()=>softEdges?'canopy-coverage':'meadow-coverage'
  return material
}

function meadow(paint, random) {
  const map = paint(256,256,ctx => {
    for(let i=0; i<190; i++) {
      const x = random()*190+33
      const tip = x+(random()-.45)*60
      const y = 35+random()*160
      ctx.fillStyle = ['#748536','#71874b','#bfbd68','#34592b'][i%4]
      ctx.beginPath()
      ctx.moveTo(x-3,256)
      ctx.quadraticCurveTo(x,y+10,tip,y)
      ctx.quadraticCurveTo(x+10,y+40,x+3,256)
      ctx.fill()
      if (i%9===0) {
        ctx.fillStyle = i%2 ? '#ff941b' : '#ffcf39'
        ctx.beginPath()
        ctx.ellipse(tip,y,7,9,(tip-x)/34,0,PI*2)
        ctx.fill()
      }
    }
    const shade = ctx.createLinearGradient(0,84,0,256)
    shade.addColorStop(0,'#17260d00')
    shade.addColorStop(1,'#0a1905cc')
    ctx.globalCompositeOperation='source-atop'
    ctx.fillStyle=shade
    ctx.fillRect(0,0,256,256)
  })
  return [new T.PlaneGeometry(1,1),foliage(map),false,92]
}

function treeWell(paint, random) {
  return paint(256,256,c=>{
    c.fillStyle='#514337'
    c.fillRect(0,0,256,256)
    for(let i=0;i<2000;i++){
      c.fillStyle=['#81664e','#b88a58','#342923','#675138'][i%4]
      c.fillRect(random()*256,random()*256,random()*13,random()*4)
    }
    const shade=c.createRadialGradient(128,128,28,128,128,133)
    shade.addColorStop(0,'#160d08e6')
    shade.addColorStop(.6,'#120a031f')
    shade.addColorStop(1,'#130d08af')
    c.fillStyle=shade
    c.fillRect(0,0,256,256)
    c.fillStyle='#aba296'
    c.fillRect(0,0,256,15)
  })
}

// Integral cast surround. Reuse the well instance stream and mulch map:
// the soil has its own UVs and the bevel samples a pale stone swatch.
function treeWellMesh(){
  const position=[],uv=[],indices=[]
  const corners=[[-1,1],[1,1],[1,-1],[-1,-1]]
  function quad(a,b,c,d,stone){
    const first=position.length/3
    for(const [x,y,z] of [a,b,c,d]){
      position.push(x,y,z)
      uv.push(stone ? .5 : x+.5,stone ? .98 : z+.5)
    }
    indices.push(first,first+1,first+2,first,first+2,first+3)
  }
  const ring=(radius,y)=>corners.map(([x,z])=>[radius*x,y,radius*z])
  const rings=[ring(.50,0),ring(.473,.056),ring(.415,.056),ring(.39,.004)]
  for(let n=1;n<rings.length;n++){
    const outer=rings[n-1],inner=rings[n]
    for(let i=0;i<4;i++){
      const next=(i+1)%4
      quad(outer[i],outer[next],inner[next],inner[i],true)
    }
  }
  quad(...rings.at(-1),false)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Retain a spiral from every tier in distant blocks. The layout shares
// its seed with roadside fixtures, so keep the count and sampling stable.
const tiers=[
  // count, pitch, length scale, tint
  [7,-.84,.95,0xfff6bd],
  [9,-.58,1.02,0xf5f2c4],
  [9,-.29,1.05,0xdce3d0],
  [8,.035,1.04,0xcddacb],
  [8,.31,1,0xe0d299],
  [6,.64,.85,0xe8af69]
]

export function planting({batch,paint,random,height,contact,onSlope,breeze}) {
  const fronds=foliage(leaflets(paint,random),true,true,breeze)
  const leaves=batch(frondMesh(),fronds)
  const spear=batch(frondMesh(true),fronds,true,154)
  const sprays=batch(sprayMesh(),foliage(broadleaf(paint,random),false,true,breeze))
  const poppies=batch(...meadow(paint,random))
  const palmMap=palmBark(paint,random)
  const trunk=batch(palmMesh(),new T.MeshLambertMaterial({
    map:palmMap,bumpMap:palmMap,bumpScale:.032
  }))
  const wood=bark(paint,random)
  const limb=batch(new T.CylinderGeometry(.315,.5,1,6,1,true),
    new T.MeshLambertMaterial({map:wood,bumpMap:wood,bumpScale:.017}))
  const well=batch(treeWellMesh(),
    new T.MeshLambertMaterial({map:treeWell(paint,random)}),false,118)

  function shrub(x,y,z,r,color,outer=false,branch=sprays) {
    const angle=random()*PI
    for(let i=0;i<4;i++) {
      const a=angle+i*2.4
      const spread=.33+.14*Math.sin(x+z+a)
      const length=r*(.94+.16*Math.cos(y+2*a))
      branch(x+Math.sin(a)*r*spread,y+(random()-.5)*r*.47,z+Math.cos(a)*r*spread,
        r,length,r,color,a,-.61+random()*1.18,random()-.5,i>(outer?0:1))
    }
  }

  function palmTree(x,y,z,size,h) {
    const lean=(random()-.5)*.116
    const angle=h*4.19+x*.68-z*.53
    const vigor=Math.sin(x*1.35+z*.61)
    // One side of each crown grows further out into the light. The same
    // bias carries through successive whorls, including distant silhouettes.
    const axis=x*.47+z*.26
    const open=.075*Math.sin(axis+h)
    // Prune the lowest skirt on shorter palms for sidewalk clearance.
    const trim=Math.min(1,Math.max(0,7.3-h))
    const tip=x-Math.sin(lean)*h
    const girth=size*(1+.1*vigor)
    // Turn the bark around the existing tilted axis without moving either
    // attachment point. Undo the yaw when projecting lean onto local axes.
    const tilt=-Math.atan(Math.tan(lean)*Math.sin(axis))
    const roll=Math.asin(Math.sin(lean)*Math.cos(axis))
    trunk((x+tip)/2,y+h/2-.07,z,girth,h+.15,girth,0xe7e0d7,axis,tilt,roll)
    // Young ascending fronds form a denser centre at street distance.
    // Stagger their attachment, colour and lean around the growing point.
    for(let j=0;j<15;j++){
      const a=angle+2.4*j+.27*Math.sin(j*7.29+axis)
      const length=size*(1.12-.007*j+.125*Math.sin(a+z)+.05*vigor)
      const reach=.11+.012*j
      spear(tip+Math.sin(a)*reach,y+h-.015*j,z+Math.cos(a)*reach,
        length*1.1,length*1.14,length*.93,j%5===1?0xfff3a2:0xdbe8b7,a,
        -.07+.057*j+.11*Math.cos(a*1.75)+open,.49*Math.sin(a+axis))
    }
    // Short, heavy flower sprays arc out of the bases of the lower
    // leaves. Reuse the narrow spear and its distance cut for these.
    for(let j=0;j<4;j++){
      const a=axis+2.4*j+.47*Math.sin(j*axis)
      const scale=size*(.51+.083*Math.sin(a+angle))
      spear(tip+.32*Math.sin(a),y+h-.48,z+.32*Math.cos(a),
        .71*size,scale,scale,j%2?0xffb44f:0xff9239,a,1.68+.21*Math.sin(a),.34*Math.cos(a))
    }
    let i=0
    for(const [count,pitch,length,tint] of tiers)for(let j=0;j<count;j++){
      const a=angle+2.4*i+random()*.29
      const side=Math.cos(a-axis)
      const age=Math.sin(1.57*i+axis+.8*side)
      const s=length*size*(.87+random()*.235+.067*side)*(pitch>.25 ? 1-.18*trim : 1)
      const reach=.15+.006*i
      // Adjacent leaf bases turn down at different ages. A curled,
      // desiccated leaf contracts and fades from olive to warm straw.
      const old=pitch>.2&&age<-.45
      const color=old?(pitch>.4?0xd8884a:0xe6b567):tint
      leaves(tip+reach*Math.sin(a),y+h-.016*i,z+reach*Math.cos(a),
        s*(.98+random()*.33),s,s*(old ? .74 : .89+.052*age),color,a,
        pitch+open+.061*side+(random()-.5)*.30-(pitch>.4 ? .08*trim : 0),(random()-.5)*.98,i%4!==0)
      i++
    }
  }

  // Join tapered limb segments at forks, with shorter secondary shoots
  // disappearing into the outer sprays. Keep lower forks above head height.
  function segment(a,b,w,detail=false) {
    const [x,y,z]=a
    const dx=b[0]-x,dy=b[1]-y,dz=b[2]-z
    limb(x+dx*.5,y+dy*.5,z+dz*.5,w,Math.hypot(dx,dy,dz)+w*.39,w,0xf2e5d3,
      Math.atan2(dx,dz),Math.atan2(Math.hypot(dx,dz),dy),0,detail)
  }
  function shadeTree(x,y,z,size,spread,stature,form) {
    // Keep sampling the shared layout even for individually trained trees.
    if(form)matureTree(form,x,y,z,size,segment,sprays)
    const stem=form?skip:segment,branch=form?skip:sprays
    const h=(4.27+random()*.62)*size*stature
    const lean=(random()-.5)*size*.56
    const phase=x*.54+z*.83
    const fork=[x+lean,y+(.53+.04*Math.sin(phase))*h,z+(random()-.5)*size*.36]
    const tip=[x+lean*.62,y+h+.29*size,z+lean*.5]
    const base=[x,y-.11,z]
    const knee=[x+lean*.38+.09*size*Math.cos(phase),y+.31*h,z+.11*size*Math.sin(phase)]
    stem(base,knee,.52*size)
    stem(knee,fork,.38*size)
    stem([x,y-.19,z],[x+lean*.18,y+.6*size,z],.68*size,true)
    stem(fork,tip,.28*size)
    const color=[0xd5dcb5,0xeee2a1,0xdfe6c4,0xc2d8ae][Math.floor(random()*4)]
    for(let i=0;i<5;i++){
      const a=i*2.4+h+.32*Math.sin(phase+i)
      const radius=(1.26+random()*.58)*size*spread
      const dx=radius*Math.sin(a), dz=radius*Math.cos(a)
      // Stagger scaffold branches up the trunk. A slight sideways bend
      // opens each fork and prevents a straight radial fan of limbs.
      const start=fork.map((v,k)=>v+(tip[k]-v)*(.112*i))
      const crook=.26*Math.sin(phase+2*a)
      const reach=.58+.14*Math.cos(phase+a*3)
      const elbow=[start[0]+dx*reach+dz*crook,
        start[1]+size*(.62+random()*.57),start[2]+dz*reach-dx*crook]
      const end=[fork[0]+dx,y+h+size*(random()*.64+(i<3?-.12:.58)),fork[2]+dz]
      const offshoot=[end[0]+dz*.46,end[1]-.22+crook,end[2]-dx*.46]
      stem(start,elbow,.22*size,i>2)
      stem(elbow,end,.146*size,true)
      // Lower branches turn towards gaps in the crown. Let the lateral
      // forks spread first, then send thinner shoots back up into light.
      if(i<3){
        const spur=[elbow[0]+dz*.42,elbow[1]+.26*size,elbow[2]-dx*.42]
        stem(elbow,spur,.115*size,true)
        stem(spur,offshoot,.077*size,true)
      }else stem(elbow,offshoot,.102*size,true)
      shrub(...end,(1.1+random()*.36)*size,color,i>2,branch)
      const r=size*(.73+.1*Math.cos(a+phase))
      branch(offshoot[0]+dx*.29,offshoot[1]+r*.51,offshoot[2]+dz*.29,
        r,r*1.24,r,0xe9ebbc,a+.52,.35,crook,true)
    }
    shrub(tip[0]+lean,tip[1]+size*.87,tip[2],1.34*size,color,false,branch)
  }
  function tree(x,z,palm,size=1,park=false,crownHeight,omit=false,spread=1,stature=1,form) {
    if(!omit)record(x,z,(palm ? .36 : .28)*size)
    const y=height(x,z)+.15
    contact(x,z,park?3.4:2.65,park ? .018 : 0)
    if(!park)onSlope(well,x,z,1.32,.012)
    if(palm)palmTree(x,y,z,size,crownHeight??(7.23+random()*1.96)*size)
    else shadeTree(x,y,z,size,spread,stature,form)
  }

  function border(x,z,count) {
    for(let i=0;i<count;i++){
      const a=i*2.4,r=.32+random()*.19
      const fx=x+Math.sin(a)*r,fz=z+Math.cos(a)*r
      const h=.23+random()*.36
      poppies(fx,height(fx,fz)+.11+h/2,fz,.52,h,.52,0xfff0cd,a,.18)
    }
  }

  // Keep a clear view of the bay through the centre of each garden.
  for (const side of [-1,1]) for (const z of [-30,-90]) {
    const x=30*side
    for (const [dx,dz] of [[13,-12],[14,-5],[14,5],[13,12],[-14,-11],[-13,9]]) {
      const cx=x+dx*side+random()-.5,cz=z+dz
      tree(cx,cz,dx===13,dx>0?1.45:.86,true)
      for(let i=0;i<8;i++) {
        const sx=cx+random()*3.5-1.75,sz=cz+random()*5-2.5
        const radius=.6+random()*.8
        if(Math.abs(sx-x)<10.5+radius)continue
        shrub(sx,height(sx,sz)+radius*.52,sz,radius,i%2?0xb7be86:0x89a788)
        contact(sx,sz,radius*2,.018)
      }
      for(let i=0;i<43;i++) {
        const a=random()*2*PI,r=2+random()*2.4
        const fx=cx+Math.cos(a)*r*.46,fz=cz+Math.sin(a)*r
        if(Math.abs(fx-x)<11)continue
        const h=.36+random()*.55
        poppies(fx,height(fx,fz)+.1+h/2,fz,.92,h,.92,0xffffff,a,.12)
      }
    }
  }
  return {tree,border}
}
