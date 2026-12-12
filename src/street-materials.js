import * as T from 'three'
import {gardenFinish} from './garden-paving.js'
import {aggregate,ironFinish,weathering} from './street-grit.js'

// Bake wheel paths and gutter grime into a single city block of road.
function roadWear(ctx,size,random){
  const scale=size/60
  ctx.save()
  ctx.translate(size/2,size/2)
  ctx.scale(scale,scale)
  for(let axis=0;axis<2;axis++){
    for(const sign of [-1,1]){
      const gutter=ctx.createLinearGradient(6*sign,0,8*sign,0)
      gutter.addColorStop(0,'#342f2600')
      gutter.addColorStop(.72,'#342f2622')
      gutter.addColorStop(1,'#29252399')
      ctx.fillStyle=gutter
      ctx.fillRect(6*sign,-30,2*sign,22)
      ctx.fillRect(6*sign,8,2*sign,22)
      for(const track of [2.1,3.75]){
        const x=track*sign
        const rubber=ctx.createLinearGradient(x-.88,0,x+.88,0)
        rubber.addColorStop(0,'#27232400')
        rubber.addColorStop(.5,'#27232431')
        rubber.addColorStop(1,'#27232400')
        ctx.fillStyle=rubber
        ctx.fillRect(x-.88,-30,1.76,60)
      }
    }
    ctx.rotate(Math.PI/2)
  }
  ctx.restore()

  // Oil spots left by parked cars and queueing traffic.
  for(let i=0;i<48;i++) {
    const sign=i%2?1:-1
    const x=size/2+scale*sign*(i%3?6.55:2.94)
    const y=size/2+scale*(i%4<2?1:-1)*(13+random()*15)
    for(let drop=0;drop<8;drop++){
      ctx.beginPath()
      ctx.ellipse(x+(random()-.5)*13,y+(random()-.5)*15,1+random()*5,1+random()*8,random()*Math.PI,0,Math.PI*2)
      ctx.fillStyle='#35272135'
      ctx.fill()
    }
  }

  // Wind and tire traffic sweep grit away from the running lanes. Scatter
  // ochre dust and pale fragments along the shoulders in uneven pockets.
  for(let i=0;i<85;i++){
    const side=i%2 ? 1 : -1
    const bank=size/2+side*scale*(6.4+random()*1.55)
    const along=size/2+scale*(i%4<2 ? 1 : -1)*(9+19*random())
    for(let j=0;j<54;j++){
      const a=bank+random()*14-7, b=along+random()*90-45
      ctx.fillStyle=j%2?'#ddbd8059':'#fcf1ce83'
      ctx.fillRect(i%3?a:b,i%3?b:a,.4+random()*1.8,.6+random())
    }
  }

  // Forking hairline cracks and occasional wider tar repairs.
  function fissure(x,y,angle,length,width){
    ctx.beginPath()
    ctx.moveTo(x,y)
    let branch
    for(let j=0;j<length;j++){
      angle+=(random()-.5)*.59
      const direction=angle+(random()-.5)*1.75
      const step=2+random()*6
      x+=Math.cos(direction)*step
      y+=Math.sin(direction)*step
      ctx.lineTo(x,y)
      if(j===Math.floor(length*.42))branch=[x,y,angle+(random()<.5?-1:1)]
    }
    ctx.strokeStyle='#4d464049'
    ctx.lineWidth=width*2.6
    ctx.stroke()
    ctx.strokeStyle=width>2?'#292726b5':'#39353299'
    ctx.lineWidth=width
    ctx.stroke()
    if(length>18)fissure(...branch,Math.floor(length*.42),width*.54)
  }
  // A long transverse construction joint with spreading branches and
  // several generations of sealant. Coordinates in metres from the junction.
  function joint(z,angle,width){
    const points=[]
    for(let i=0;i<=145;i++){
      const x=-7.75+i*.107
      const y=z+angle*x+.09*Math.sin(x*2.3)+.04*Math.sin(7*x)+.07*(random()-.5)
      points.push([size/2+scale*x,size/2-scale*y])
    }
    for(const [thickness,ink] of [[4,'#52463949'],[1.8,'#7266598f'],[1,'#2c2d30de']]){
      ctx.beginPath()
      for(const [x,y] of points) ctx.lineTo(x,y)
      ctx.strokeStyle=ink
      ctx.lineWidth=thickness*width
      ctx.stroke()
    }
    for(let i=8;i<points.length;i+=9+Math.floor(random()*21)){
      fissure(...points[i],(random()>.5?1:-1)*(1+random()),18+22*random(),width*.6)
    }
  }
  ctx.lineJoin='round'
  joint(14.61,.19,1.22)
  joint(12.03,-.075,.94)
  joint(-7.25,.16,1.52)
  for(let i=0;i<130;i++){
    const x=128+random()*(size-256),y=128+random()*(size-256)
    if(Math.min(Math.abs(x-size/2),Math.abs(y-size/2))<size*.16){
      fissure(x,y,random()*Math.PI*2,12+random()*38,i%5===0?3.1:1.25)
    }
  }
}

// Deterministic, tileable paving maps with embedded seams, repairs and aggregate.
function paving(kind){
  const canvas=document.createElement('canvas')
  const size=canvas.width=canvas.height=kind==='asphalt'?2048:kind==='paint'?1024:512
  const ctx=canvas.getContext('2d')
  let state=173
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  ctx.fillStyle='#e8e8e8'
  ctx.fillRect(0,0,size,size)
  if(kind==='sidewalk'){
    const w=128,h=128
    ctx.fillStyle='#afa9a4'
    ctx.fillRect(0,0,size,size)
    for(let y=0;y<size;y+=h)for(let x=0;x<size;x+=w){
      const gray=210+Math.floor(43*random())
      ctx.fillStyle='rgb('+gray+','+gray+','+gray+')'
      ctx.fillRect(x+1,y+1,w-2,h-2)
      ctx.fillStyle='#ffffff59'
      ctx.fillRect(x+1,y+1,w-2,1.5)
    }
  }
  const road=kind==='asphalt',paint=kind==='paint'
  if(road){
    ctx.fillStyle='#c6c6c6'
    ctx.fillRect(0,0,size,size)
    roadWear(ctx,size,random)
  }
  const pixels=ctx.getImageData(0,0,size,size)
  const wear=road||paint||kind==='sidewalk'?weathering(size,random):null
  for(let i=0;i<pixels.data.length;i+=4){
    let grain=(random()-.5)*(wear?105:48)
    if(wear){
      grain+=wear[i/4]
      if(paint) {
        // Chunks split off on the scale of centimetres, with faded grey
        // aggregate exposed around the edges of remaining paint.
        const pit=wear[i/4]+(random()-.5)*43
        if(pit < -19 || wear[i/4]<-18 || random()<.045) pixels.data[i+3]=0
        grain=pit< -9 ? -97+grain*.33 : grain*.72-9
      } else if(road) {
        grain*=.51
        if(random()<.048)grain-=48
      } else grain*=.42
    }
    for(let j=0;j<3;j++)pixels.data[i+j]+=grain
  }
  ctx.putImageData(pixels,0,0)
  const map=new T.CanvasTexture(canvas)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}

// Vary the width of paint loss along each edge independently. Use a
// different period than the islands of paint sampled in street coordinates.
function paintEdges() {
  const size=256, data=new Uint8Array(size*size*4)
  let state=589
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  const chips=weathering(size,random)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const i=y*size+x
    const edge=Math.min(x,size-1-x)
    data[i*4+1]=T.MathUtils.clamp((edge-8+chips[i]*1.29+random()*7)*22+126,0,255)
  }
  const map=new T.DataTexture(data,size,size)
  map.channel=1
  map.wrapT=T.RepeatWrapping
  map.repeat.y=1/1.73
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

// Sample a second, rotated scale for the dust mask so streaks and pebbles
// never repeat together. Use the colour variation under sun as well as sky.
function asphaltDetail(shader) {
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    vec2 dustUV = mat2(.31,.19,-.19,.31)*vRoughnessMapUv;
    float dust = texture2D(roughnessMap,dustUV).a;
    float mineral = texelRoughness.b;
    float chips = smoothstep(.43,.92,mineral);
    vec3 gritTint = mix(vec3(.89,.91,.96),vec3(1.24,1.12,.94),dust);
    // Most of the glint belongs to reflected light. Keep the diffuse
    // contrast of limestone against the binder modest in deep shade.
    vec3 stone = vec3(.3 + mineral*1.5) + vec3(1.32,1.17,.96)*chips;
    diffuseColor.rgb *= gritTint * stone * (.5 + texelRoughness.a);
    #ifdef HYDE_TRACKS
      // Irregular tar seal between asphalt and the embedded tracks.
      vec2 p = abs((vMapUv-.5)*60.);
      float railDistance = min(abs(p.x-3.),abs(abs(p.x-3.)-.75));
      float seal = 1.-smoothstep(.062,.12+.066*mineral,railDistance);
      float amount = seal*(1.-smoothstep(279.,282.,p.y));
      diffuseColor.rgb *= 1.-amount*.54;
      roughnessFactor = mix(roughnessFactor,.68,amount);
    #endif
  `)
}

// Continue cracks and dark repairs through the thermoplastic paint.
// The block map is shared, so no second crack texture or draw is needed.
function wornPaint(material,road) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.streetWear={value:road}
    shader.fragmentShader='uniform sampler2D streetWear;\n'+shader.fragmentShader.replace(
      '#include <alphamap_fragment>',`
      #include <alphamap_fragment>
      float bond=texture2D(streetWear,vMapUv*(7.19/60.)+.5).r;
      float abrasion=smoothstep(.105,.325,bond);
      diffuseColor.a *= abrasion;
      diffuseColor.rgb *= mix(.56,1.,abrasion);
    `)
  }
  return material
}

function detailMap(kind) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d')
  let seed=638
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  function fill(color,x=0,y=0,w=512,h=512) {
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function disk(color,x,y,r) {
    c.fillStyle=color
    c.beginPath()
    c.arc(x,y,r,0,2*Math.PI)
    c.fill()
  }
  if(kind==='cover') {
    for(const [r,color] of [[245,'#252323'],[224,'#5b524c'],[209,'#b3a391'],[202,'#262729'],
      [190,'#151517'],[182,'#857971'],[175,'#4c4644']]) disk(color,256,256,r)
    c.save()
    c.clip()
    c.translate(256,256)
    c.rotate(.3)
    for(let i=0;i<2;i++){
      for(let j=-160;j<=160;j+=20) {
        fill('#2d2b29',j-4,-180,8,360)
        fill('#91877a',j-3,-180,6,360)
      }
      c.rotate(Math.PI/2)
    }
    c.restore()
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8
      const x=256+214*Math.cos(a), y=256+214*Math.sin(a)
      disk('#282620',x,y,7)
      disk('#baaa95',x,y-1,5)
      fill('#504638',x-3,y-1,6,2)
    }
    for(const x of [115,397]) {
      disk('#a08f78',x,256,16)
      disk('#161617',x,254,12)
    }
  }
  if(kind==='drain') {
    fill('#282423')
    fill('#84786c',12,6,488,500)
    fill('#463f38',21,12,470,488)
    for(const x of [19,493]) for(const y of [12,500]) {
      disk('#161719',x,y,8)
      disk('#9b9485',x,y-1,4)
    }
    for(let j=23;j<=480;j+=39)for(const x of [34,270]) {
      fill('#a19888',x,j,207,26)
      fill('#191817',x,j,207,23)
    }
  }
  if(kind==='rail') {
    fill('#463934')
    fill('#7c7062',34,0,430)
    fill('#958879',60,0,380)
    fill('#c4b9a5',76,0,348)
    fill('#393532',158,0,198)
    fill('#1a1714',172,0,170)
    fill('#756757',150,0,15)
    fill('#757269',351,0,12)
    for(let i=0;i<185;i++) {
      const u=rand()*105+56
      fill(i%2?'#74655355':'#f0ead644',rand()>.5?u:512-u,rand()*512,.6+rand(),4+rand()*136)
    }
    fill('#302d2a',0,0,512,2)
    fill('#b2a18d',0,2,512,1)
  }
  if(kind==='tactile') {
    fill('#d79132')
    for(let x=16;x<512;x+=32)for(let y=16;y<512;y+=32) {
      disk('#9e5b18',x,y,9)
      disk('#ffdc80',x,y,7)
      disk('#efad44',x,y,5)
    }
  }
  if(kind==='curb'||kind==='redCurb') {
    const red=kind==='redCurb'
    fill(red?'#a64c3e':'#b8ada1')
    fill(red?'#b1594e':'#d0c5b8',0,0,512,301)
    fill(red?'#c3725c':'#e6dcc7',0,290,512,36)
    fill(red?'#81382e':'#84786b',0,461,512,51)
    // Flakes along the moulded lip expose the concrete of a painted curb.
    for(let i=0;i<66;i++){
      const x=rand()*512, y=290+rand()*62
      for(let j=0;j<16;j++) {
        const px=x+14*rand()-7, py=y+34*rand()-17
        c.fillStyle=red?(j%3?'#ada294bb':'#685c5099'):(j%3?'#71685c88':'#e0d8c599')
        c.beginPath()
        c.ellipse(px,py,.6+rand()*2,1+rand()*10,.1,0,Math.PI*2)
        c.fill()
      }
    }
    fill('#524737',0,0,2,512)
    fill('#d8c9aa',2,0,1,512)
  }
  if(kind==='gutter') {
    const grad=c.createLinearGradient(0,0,0,512)
    grad.addColorStop(0,'#413a36')
    grad.addColorStop(.21,'#82766a')
    grad.addColorStop(.93,'#a69a8f')
    grad.addColorStop(.94,'#443d39')
    grad.addColorStop(1,'#423e3a')
    c.fillStyle=grad
    c.fillRect(0,0,512,512)
    for(let i=0;i<280;i++) {
      disk(i%3?'#4e3f3444':'#b6955a77',rand()*512,rand()**3*490,rand()*4.5)
    }
    fill('#312e2b',0,0,2,512)
  }
  if(kind==='patch') {
    fill('#302e2d')
    fill('#4e4c4a',10,4,492,504)
    for(let i=0;i<160;i++) {
      disk('#363537',rand()<.5?10:502,rand()*512,rand()*9)
      disk('#353535',rand()*512,rand()<.5?4:508,rand()*5)
    }
  }
  const image=c.getImageData(0,0,512,512)
  const wear=weathering(512,rand)
  for(let i=0;i<wear.length;i++) {
    if(!image.data[i*4+3]) continue
    if(kind==='patch'){
      const x=i%512,y=i>>9
      const edge=Math.min(x,511-x,4*y,4*(511-y))
      if(edge<3+wear[i]*.24+rand()*3) image.data[i*4+3]=0
    }
    const noise=wear[i]*.55+rand()*43-21
    for(let channel=0;channel<3;channel++)image.data[i*4+channel]+=noise
  }
  c.putImageData(image,0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=8
  return map
}

export function streetMaterials() {
  function surface(color,map,options={}) {
    return new T.MeshPhysicalMaterial({color,map,roughness:.95,specularIntensity:.23,side:T.DoubleSide,...options})
  }
  const grain=paving('grain'),paint=paving('paint'),road=paving('asphalt')
  const slab=paving('sidewalk')
  const gutter=detailMap('gutter'),studs=detailMap('tactile')
  const cover=detailMap('cover'),drain=detailMap('drain')
  const curb=detailMap('curb'),redCurb=detailMap('redCurb')
  curb.repeat.set(1/2.21,1/.37)
  redCurb.repeat.copy(curb.repeat)
  road.repeat.setScalar(1/60)
  road.offset.set(.5,.5)
  grain.repeat.setScalar(.6)
  slab.repeat.setScalar(1/8)
  paint.repeat.setScalar(1/7.19)
  gutter.repeat.set(1/2,1/.42)
  studs.repeat.setScalar(1/.88)
  const grit=aggregate()
  const porous={bumpMap:grit,bumpScale:.32,roughnessMap:grit}
  const worn={...porous,vertexColors:true,bumpScale:.21,alphaTest:.51,alphaMap:paintEdges(),specularIntensity:.27}
  const asphalt=surface('#747576',road,{...porous,roughness:.98,specularIntensity:.47})
  asphalt.defines.HYDE_TRACKS=1
  asphalt.onBeforeCompile=asphaltDetail
  const patchMap=detailMap('patch')
  patchMap.channel=1
  const patch=surface('#ffffff',patchMap,{...porous,alphaTest:.48,bumpScale:.22,roughness:.91,specularIntensity:.4})
  patch.onBeforeCompile=asphaltDetail
  const steel=ironFinish('rail'),iron=ironFinish('cover')
  return {
    asphalt,
    white:wornPaint(surface('#e3dccb',paint,worn),road),
    yellow:wornPaint(surface('#eeb34c',paint,worn),road),
    sidewalk:surface('#cfc5b8',slab,{...porous,bumpScale:.084}),
    gutter:surface('#ffffff',gutter),
    redCurb:surface('#ffffff',redCurb,{bumpMap:redCurb,bumpScale:.14}),
    curb:surface('#ffffff',curb,{bumpMap:curb,bumpScale:.14}),
    tactile:surface('#ffffff',studs,{bumpMap:studs,bumpScale:.31}),
    drain:surface('#ffffff',drain,{bumpMap:drain,bumpScale:.42,roughness:.68,metalness:.25,specularIntensity:.67}),
    cover:surface('#ffffff',cover,{bumpMap:cover,bumpScale:.48,roughnessMap:iron,metalnessMap:iron,metalness:.91,specularIntensity:.86,alphaTest:.5}),
    patch,
    rail:surface('#f1f0ee',detailMap('rail'),{roughnessMap:steel,metalnessMap:steel,metalness:.94,specularIntensity:.85}),
    grass:surface('#82a655',grain),
    brick:gardenFinish('brick'),
    border:gardenFinish('border'),
    stone:gardenFinish('stone'),
    masonry:gardenFinish('masonry')
  }
}
