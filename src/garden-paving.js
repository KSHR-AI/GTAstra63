import * as T from 'three'

// Metres per repeat. The same mortar relief drives the bump and roughness
// maps, packed into two linear channels alongside the sRGB surface colour.
const finishes = {
  brick:   {width:1024, height:1024, metres:3.36, base:[167,91,64]},
  border:  {width:512, height:64, metres:1.68, base:[134,68,47]},
  masonry: {width:1024, height:256, metres:3.84, base:[162,136,110]},
  stone:   {width:512, height:128, metres:2.56, base:[198,183,165]}
}

// Bilinearly interpolated noise wraps in both axes, even on the slim kerb
// and soldier course strips. Larger stains span multiple pieces of stone.
function field(width,height,random) {
  const values=new Float32Array(width*height)
  for(const [step,strength] of [[64,18],[16,11],[4,8]]) {
    const cols=width/step, rows=height/step
    const grid=Float32Array.from({length:cols*rows},()=>strength*(2*random()-1))
    for(let y=0;y<height;y++) {
      const a=Math.floor(y/step)*cols, b=(a+cols)%grid.length, t=(y%step)/step
      for(let j=0;j<cols;j++) {
        const k=(j+1)%cols
        const left=grid[a+j]+(grid[b+j]-grid[a+j])*t
        const right=grid[a+k]+(grid[b+k]-grid[a+k])*t
        const offset=y*width+j*step
        for(let i=0;i<step;i++) values[offset+i]+=left+(right-left)*i/step
      }
    }
  }
  return values
}

export function gardenFinish(kind) {
  const {width,height,metres,base}=finishes[kind]
  const face=new Uint8ClampedArray(width*height*4), relief=new Uint8ClampedArray(width*height*2)
  let seed=width*163+height
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const stains=field(width,height,random)
  const wall=kind==='masonry', cap=kind==='stone'
  const tones=Array.from({length:1024},()=>({
    kiln:(random()-.5)*(wall||cap?30:53),
    rust:(random()-.5)*(wall||cap?8:23),
    level:random()*22
  }))
  // A 32-pixel unit is half a brick. Group consecutive pairs of cells on
  // alternating diagonals to lay interlocking 210 x 105 mm clay pavers.
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const i=y*width+x
    let u=x%32, v=y%32, col=x>>5, row=y>>5, w=32,h=32
    if(kind==='brick') {
      const phase=(col+row)%4
      if(phase<2) {
        if(phase===1) {u+=32; col=(col+31)%32}
        w=64
      } else {
        if(phase===3) {v+=32; row=(row+31)%32}
        h=64
      }
    } else if(wall) {
      // Stagger the stone courses, including the seams crossing the tile.
      w=128; h=48
      row=Math.floor(y/h)
      const shifted=(x+(row%2)*64)%width
      col=Math.floor(shifted/w); u=shifted%w; v=y%h
    } else if(cap) {
      w=128; h=128; col=x>>7; row=0; u=x%w; v=y
    } else {
      h=64; v=y; row=0
    }
    const block=tones[col+row*32]
    const stain=stains[i], grit=(random()-.5)*32
    const chip=Math.max(0,-stain-11)*.19+(random()<.032?2.8:0)
    const edge=Math.min(u,w-1-u,v,h-1-v)+.5+grit*.027-chip
    const bevel=T.MathUtils.smoothstep(edge,wall?1:0,wall?4:2.8)
    const pit=random()<.017?38:0
    const mineral=Math.max(0,stain-12)
    const mortar=(wall?96:74)+stain*.45+grit
    const fired=block.kiln+grit+stain*.65-pit
    // Water collects at the bottom of retaining walls and leaves pale
    // deposits where it evaporates. Recessed joints catch darker sediment.
    const foot=wall?1-T.MathUtils.smoothstep(y+.5*stain,0,38):0
    const bleed=wall?Math.max(0,stains[x]-4)*foot:0
    const red=base[0]+fired+block.rust
    const green=base[1]+fired*.91+mineral*.51
    const blue=base[2]+fired*.81+mineral*.87
    face[4*i]=mortar+(red-mortar)*bevel-foot*51-bleed
    face[4*i+1]=mortar-5+(green-mortar+5)*bevel-foot*34-bleed*.6
    face[4*i+2]=mortar-12+(blue-mortar+12)*bevel-foot*40-bleed
    face[4*i+3]=255
    relief[2*i]=51+(134+block.level)*bevel+grit*.78+stain*.3-pit
    relief[2*i+1]=236-17*bevel+stain*.38-grit*.54+pit
    // Rusted weep tubes roughly two metres apart drain the first course.
    if(wall && y<38){
      const dx=x%512-182, dy=y-26
      const r2=dx*dx+dy*dy
      if(r2<100){
        const rim=r2>47
        const value=(rim?109+dy*3:29)+grit*.42
        face[4*i]=value
        face[4*i+1]=value*.73
        face[4*i+2]=value*.57
        relief[2*i]=rim?241:2
        relief[2*i+1]=rim?169:247
      } else if(dy<0 && Math.abs(dx+stain*.22)<9) {
        face[4*i]*=.78
        face[4*i+1]*=.71
        face[4*i+2]*=.65
      }
    }
  }
  // Hairline splits run from a mortar joint into a few of the pavers.
  // Stop at the next joint so each broken piece keeps its own silhouette.
  if(kind==='brick'){
    for(let j=0;j<82;j++){
      let x=32*Math.floor(random()*32), y=Math.floor(random()*height)
      if(relief[2*(y*width+x)]>100)continue
      const drift=random()*2-1
      for(let k=1;k<28;k++){
        x++
        y+=Math.round(drift+random()*1.5-.75)
        if(y<0 || y>=height)break
        const i=y*width+x
        if(k>4 && relief[2*i]<85)break
        const shade=.48+k*.017
        for(let c=0;c<3;c++)face[4*i+c]*=shade
        relief[2*i]*=shade
      }
    }
  }
  function texture(bytes,format) {
    const map=new T.DataTexture(new Uint8Array(bytes.buffer),width,height,format)
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.repeat.set(1/metres,width/(height*metres))
    map.magFilter=T.LinearFilter
    map.minFilter=T.LinearMipmapLinearFilter
    map.generateMipmaps=true
    map.anisotropy=8
    map.needsUpdate=true
    return map
  }
  const map=texture(face,T.RGBAFormat)
  map.colorSpace=T.SRGBColorSpace
  const bumpMap=texture(relief,T.RGFormat)
  return new T.MeshPhysicalMaterial({
    map,bumpMap,roughnessMap:bumpMap,bumpScale:wall ? .43 : .31,
    vertexColors:true,roughness:1,specularIntensity:cap ? .32 : .24,side:T.DoubleSide
  })
}
