import * as T from 'three'
import {record} from './obstacles.js'
import {frondMesh,palmMesh,sprayMesh} from './treeMesh.js'
import {leaflets,palmBark,broadleaf,bark} from './treeTextures.js'

const PI = Math.PI

// Share this clock across the planted beds and the palm crowns. Flex the tips
// more than the roots and let a wind front travel along the street.
function foliage(map) {
  const material = new T.MeshLambertMaterial({
    map, alphaTest: .24, side: T.DoubleSide, alphaToCoverage: true
  })
  const seconds = new T.Uniform(0)
  material.onBeforeRender = (_,scene) => {
    seconds.value = scene.userData.seconds ?? scene.userData.skyClock?.value ?? performance.now() / 1000
  }
  material.onBeforeCompile = shader => {
    shader.uniforms.breezeTime = seconds
    shader.vertexShader = 'uniform float breezeTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
      #include <begin_vertex>
      float phase = dot(instanceMatrix[3].xz, vec2(.27, .14)) + breezeTime * 1.8;
      float gust = sin(phase) + .35 * sin(phase * 2.1 + position.x * 2.0);
      float tip = uv.y*uv.y;
      transformed.x += .046 * tip * gust;
      transformed.y += .03 * tip * sin(phase + uv.y + 1.) * gust;
      `)
    // Use the shadowed sunlight from Three's lighting pass. Backlit leaf
    // tissue transmits warm light. Grazing highlights pick out the folds.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float back = saturate(dot(-geometryNormal, directLight.direction));
        float forward = saturate(dot(-geometryViewDir, directLight.direction));
        float glint = saturate(dot(reflect(-directLight.direction,geometryNormal),geometryViewDir));
        vec3 through = vec3(diffuseColor.g*1.34,diffuseColor.g*.93,diffuseColor.b*.41);
        vec3 sun = directLight.color * RECIPROCAL_PI;
        reflectedLight.directDiffuse += sun * (through * (.11+back*(.43+.88*forward))
          + .31 * pow(glint,22.) * diffuseColor.g);
        // Light scattered through overlapping layers lifts the shaded side.
        reflectedLight.indirectDiffuse += directionalLights[0].color * RECIPROCAL_PI
          * through * forward * (.019+.063*back);
      #endif
      `)
  }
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
    c.strokeStyle='#27211f'
    c.lineWidth=13
    c.strokeRect(0,0,256,256)
    c.strokeStyle='#a4947e'
    c.lineWidth=3
    c.strokeRect(3,3,250,250)
  })
}

// Fronds emerge from a short spear, splay into a backlit upper tier, then
// turn downwards. Retain a spiral from every tier in distant blocks.
const tiers=[
  // count, pitch, length scale, tint
  [5,-1.11,.77,0xfff299],
  [9,-.66,.96,0xfff7bb],
  [13,-.24,1.07,0xdfe4b1],
  [10,.17,.98,0xc1cb9c],
  [6,.45,.98,0xbba972],
  [4,.76,.84,0xc38349]
]

export function planting({batch,paint,random,height,contact,onSlope}) {
  const leaves=batch(frondMesh(),foliage(leaflets(paint,random)))
  const branch=batch(sprayMesh(),foliage(broadleaf(paint,random)))
  const poppies=batch(...meadow(paint,random))
  const palmMap=palmBark(paint,random)
  const trunk=batch(palmMesh(),new T.MeshLambertMaterial({
    map:palmMap,bumpMap:palmMap,bumpScale:.024
  }))
  const wood=bark(paint,random)
  const limb=batch(new T.CylinderGeometry(.29,.5,1,7,1,true),
    new T.MeshLambertMaterial({map:wood,bumpMap:wood,bumpScale:.009}))
  const well=batch(new T.PlaneGeometry(1,1).rotateX(-PI/2),
    new T.MeshLambertMaterial({map:treeWell(paint,random)}),false,118)

  function shrub(x,y,z,r,color,outer=false) {
    const angle=random()*PI
    for(let i=0;i<4;i++) {
      const a=angle+i*2.4
      branch(x+Math.sin(a)*r*.32,y+(random()-.5)*r*.32,z+Math.cos(a)*r*.32,
        r,r*.89,r,color,a,-.58+random()*1.16,random()-.5,i>(outer?0:1))
    }
  }

  function palmTree(x,y,z,size,h) {
    const lean=(random()-.5)*.116
    const angle=h*4.19
    const tip=x-Math.sin(lean)*h
    trunk((x+tip)/2,y+h/2-.07,z,size,h+.15,size,0xf2dfcb,0,0,lean)
    let i=0
    for(const [count,pitch,length,tint] of tiers)for(let j=0;j<count;j++){
      const a=angle+2.4*i+random()*.29
      const s=length*size*(.88+random()*.22)
      leaves(tip,y+h-.01*i,z,s*(.97+random()*.24),s,s,tint,a,
        pitch+(random()-.5)*.26,(random()-.5)*.42,i%4!==0)
      i++
    }
  }

  // Join tapered limb segments at forks, with shorter secondary shoots
  // disappearing into the outer sprays. Keep lower forks above head height.
  function stem(a,b,w,detail=false) {
    const [x,y,z]=a
    const dx=b[0]-x,dy=b[1]-y,dz=b[2]-z
    limb(x+dx*.5,y+dy*.5,z+dz*.5,w,Math.hypot(dx,dy,dz)+w*.39,w,0xf2e5d3,
      Math.atan2(dx,dz),Math.atan2(Math.hypot(dx,dz),dy),0,detail)
  }
  function shadeTree(x,y,z,size) {
    const h=(4.27+random()*.62)*size
    const lean=(random()-.5)*size*.56
    const fork=[x+lean,y+.56*h,z+(random()-.5)*size*.3]
    const tip=[x+lean*.62,y+h,z+lean*.5]
    stem([x,y-.11,z],fork,.44*size)
    stem([x,y-.16,z],[x+lean*.15,y+.63*size,z],.63*size,true)
    stem(fork,tip,.29*size)
    const color=[0xcad3a2,0xedd997,0xe0e6ad,0xabc9a8][Math.floor(random()*4)]
    for(let i=0;i<5;i++){
      const a=i*2.4+h
      const radius=(1.18+random()*.54)*size
      const dx=radius*Math.sin(a), dz=radius*Math.cos(a)
      const start=i<3 ? fork : [x+lean,y+h*.72,fork[2]]
      const elbow=[fork[0]+dx*.64,start[1]+size*(.66+random()*.44),fork[2]+dz*.64]
      const end=[fork[0]+dx,y+h+size*(random()*.52+(i<3?-.24:.42)),fork[2]+dz]
      stem(start,elbow,.202*size,i>2)
      stem(elbow,end,.142*size,true)
      stem(elbow,[end[0]+dz*.51,end[1]-.1,end[2]-dx*.51],.085*size,true)
      shrub(...end,(1.18+random()*.36)*size,color,i>2)
    }
    shrub(tip[0],tip[1]+size*1.23,tip[2],1.49*size,color)
  }
  function tree(x,z,palm,size=1,park=false,crownHeight) {
    record(x,z,(palm ? .36 : .28)*size)
    const y=height(x,z)+.15
    contact(x,z,park?3.4:2.65,park ? .018 : 0)
    if(!park)onSlope(well,x,z,1.32,.012)
    if(palm)palmTree(x,y,z,size,crownHeight??(7.23+random()*1.96)*size)
    else shadeTree(x,y,z,size)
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
