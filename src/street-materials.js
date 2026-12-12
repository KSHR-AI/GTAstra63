import * as T from 'three'

// Accumulate periodic noise at scales from weather stains down to loose aggregate.
function weathering(size,random){
  const field=new Float32Array(size*size)
  for(const [step,strength] of [[128,17],[32,14],[8,13],[2,16]]){
    const n=size/step
    const lattice=Float32Array.from({length:n*n},()=>strength*(random()*2-1))
    for(let y=0;y<size;y++){
      const a=Math.floor(y/step)*n,b=(a+n)%lattice.length,t=y%step/step
      for(let i=0;i<n;i++){
        const j=(i+1)%n
        const left=lattice[a+i]*(1-t)+lattice[b+i]*t
        const right=lattice[a+j]*(1-t)+lattice[b+j]*t
        const offset=y*size+i*step
        for(let k=0;k<step;k++)field[offset+k]+=left+(right-left)*k/step
      }
    }
  }
  return field
}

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
      ctx.fillStyle='#35272126'
      ctx.fill()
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
    ctx.strokeStyle='#4d46403d'
    ctx.lineWidth=width*2.6
    ctx.stroke()
    ctx.strokeStyle=width>2?'#292726b5':'#39353299'
    ctx.lineWidth=width
    ctx.stroke()
    if(length>18)fissure(...branch,Math.floor(length*.42),width*.54)
  }
  ctx.lineJoin='round'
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
  const size=canvas.width=canvas.height=kind==='asphalt'?2048:512
  const ctx=canvas.getContext('2d')
  let state=173
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  ctx.fillStyle='#e8e8e8'
  ctx.fillRect(0,0,size,size)
  if(kind==='sidewalk'||kind==='brick'){
    const brick=kind==='brick',w=brick?64:128,h=brick?32:128
    ctx.fillStyle=brick?'#998472':'#afa9a4'
    ctx.fillRect(0,0,size,size)
    for(let y=0;y<size;y+=h)for(let x=-(y/h%2)*(brick?w/2:0);x<size;x+=w){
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
  const wear=road||paint?weathering(size,random):null
  for(let i=0;i<pixels.data.length;i+=4){
    let grain=(random()-.5)*(wear?105:48)
    if(wear){
      grain+=wear[i/4]
      if(paint) {
        if(grain < -45 || wear[i/4]<-24) pixels.data[i+3]=0
        grain=grain< -31?-105:grain*.7-8
      }
      else if(random()<.055)grain-=62
    }
    for(let j=0;j<3;j++)pixels.data[i+j]+=grain
  }
  ctx.putImageData(pixels,0,0)
  const map=new T.CanvasTexture(canvas)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// Greyscale aggregate is independent of the big wear pattern. One packed
// data map carries stone relief (R) and roughness of the binder (G).
function aggregate() {
  const n=512, data=new Uint8Array(n*n*4)
  let seed=763
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const field=weathering(n,random)
  for(let i=0;i<n*n;i++){
    const grain=field[i]+random()*68-36
    const fleck=random()
    data[i*4]=T.MathUtils.clamp(200+grain+(fleck<.065?-90:fleck>.89?45:0),36,255)
    data[i*4+1]=T.MathUtils.clamp(202+field[i]+grain*.56,95,255)
    data[i*4+3]=255
  }
  const map=new T.DataTexture(data,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.setScalar(1/2.7)
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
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
    for(const x of [115,397])disk('#242223',x,256,12)
  }
  if(kind==='drain') {
    fill('#282423')
    fill('#84786c',12,6,488,500)
    fill('#463f38',21,12,470,488)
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
    fill('#302d2a',0,0,512,2)
  }
  if(kind==='tactile') {
    fill('#d79132')
    for(let x=16;x<512;x+=32)for(let y=16;y<512;y+=32) {
      disk('#9e5b18',x,y,9)
      disk('#ffdc80',x,y,7)
      disk('#efad44',x,y,5)
    }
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
    fill('#49494a',10,4,492,504)
    for(let i=0;i<160;i++) {
      disk('#363537',rand()<.5?10:502,rand()*512,rand()*9)
      disk('#353535',rand()*512,rand()<.5?4:508,rand()*5)
    }
  }
  const image=c.getImageData(0,0,512,512)
  const wear=weathering(512,rand)
  for(let i=0;i<wear.length;i++) {
    if(!image.data[i*4+3]) continue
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
    return new T.MeshStandardMaterial({color,map,roughness:.9,side:T.DoubleSide,...options})
  }
  const grain=paving('grain'),paint=paving('paint'),road=paving('asphalt')
  const slab=paving('sidewalk'),brick=paving('brick')
  const gutter=detailMap('gutter'),studs=detailMap('tactile')
  const cover=detailMap('cover'),drain=detailMap('drain')
  road.repeat.setScalar(1/60)
  road.offset.set(.5,.5)
  grain.repeat.setScalar(.6)
  slab.repeat.setScalar(1/8)
  paint.repeat.setScalar(1/4.7)
  brick.repeat.setScalar(.5)
  gutter.repeat.set(1/2,1/.42)
  studs.repeat.setScalar(1/.88)
  const grit=aggregate()
  const porous={bumpMap:grit,bumpScale:.0028,roughnessMap:grit,aoMap:grit,aoMapIntensity:.68}
  const worn={...porous,bumpScale:.0018,alphaTest:.45}
  return {
    asphalt:surface('#787776',road,{...porous,roughness:.84}),
    white:surface('#f4f1de',paint,worn),
    yellow:surface('#ffb831',paint,worn),
    sidewalk:surface('#d4cabe',slab,{...porous,bumpScale:.0014}),
    gutter:surface('#ffffff',gutter),
    redCurb:surface('#b84837',grain),
    curb:surface('#d1c6b9',grain),
    tactile:surface('#ffffff',studs,{bumpMap:studs,bumpScale:.009}),
    drain:surface('#ffffff',drain,{bumpMap:drain,bumpScale:.016,roughness:.62,metalness:.28}),
    cover:surface('#ffffff',cover,{bumpMap:cover,bumpScale:.011,roughness:.56,metalness:.32,alphaTest:.5}),
    patch:surface('#ffffff',detailMap('patch'),{roughness:.68}),
    rail:surface('#ffffff',detailMap('rail'),{roughness:.34,metalness:.32}),
    grass:surface('#82a655',grain),
    brick:surface('#b95d42',brick,{bumpMap:brick,bumpScale:.009}),
    stone:surface('#dfceb0',grain),
    masonry:surface('#a38b76',brick)
  }
}
