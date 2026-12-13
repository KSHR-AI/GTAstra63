import * as T from 'three'
import {gardenFinish} from './garden-paving.js'
import {gardenGround} from './garden-ground.js'
import {aggregate,ironFinish,weathering} from './street-grit.js'
import {wetPaving} from './wet-paving.js'

// The squeegee leaves an uneven ribbon of sealer on top of each saw cut.
// Keep the black split, the overband and its crumbling lip on the same
// centre line. Coordinates are metres from the centre of the intersection.
function repairs(ctx,size,random){
  const scale=size/60
  ctx.save()
  ctx.translate(size/2,size/2)
  ctx.scale(scale,-scale)
  function seam(points,width,filled=false){
    ctx.beginPath()
    let [x,z]=points[0]
    ctx.moveTo(x,z)
    for(const [u,v] of points.slice(1)){
      const dx=u-x,dz=v-z,d=Math.hypot(dx,dz)
      const count=Math.ceil(d/.046)
      let shift=0
      for(let k=1;k<count;k++){
        shift=shift*.72+(random()-.5)*(filled ? .019 : .061)
        const a=x+dx*k/count-dz/d*shift, b=z+dz*k/count+dx/d*shift
        ctx.lineTo(a,b)
        if(random()<.23){
          ctx.fillStyle=random()<.55?'#6355449e':'#fbe6c2b8'
          ctx.fillRect(a+.12*random()-.06,b+.12*random()-.06,.016+.034*random(),.018+.018*random())
        }
      }
      ctx.lineTo(u,v)
      x=u
      z=v
    }
    ctx.lineWidth=width*(filled?2.5:1.3)
    ctx.strokeStyle='#60594f46'
    ctx.stroke()
    ctx.lineWidth=width*(filled ? .79 : .46)
    ctx.strokeStyle=filled?'#29272aec':'#19181afa'
    ctx.stroke()
  }
  // Partial resurfacing over buried services. Break up the broad face
  // with the overlapping passes of the roller along the cut.
  for(const [x,z,w,h] of [[-1.95,9.44,.67,4.41],[4.1,-24.9,2.74,1.45],
    [-5.02,-6.86,2.29,1.08],[12.57,.78,5.9,.8],[-22.94,-7.7,1.39,4.55]]){
    ctx.fillStyle='#514e5157'
    ctx.fillRect(x,z,w,h)
    for(let j=0;j<13;j++){
      const a=random()*.85,b=random()*.52
      ctx.fillStyle=j%2?'#fcecd215':'#19171b18'
      ctx.fillRect(x+a*w,z+b*h,w*.15,h*(.37+random()*.11))
    }
    seam([[x,z],[x+w,z],[x+w,z+h],[x,z+h],[x,z]],.038,true)
  }
  // Joined fatigue cracks run out from the old trench into the crossing.
  // Several branches converge, leaving irregular islands of intact stone.
  const a=[-1.28,12.27], b=[-.83,12.88], c=[-.47,12.67], d=[-.34,13.31]
  seam([a,[-1.16,12.72],b,c,[-.11,12.8],[.15,12.53],[.7,12.43]],.024)
  seam([b,[-.98,13.25],[-.79,13.41],d,c],.021)
  seam([d,[-.03,13.34],[.15,13.74],[.13,14.2],[.44,14.53]],.026)
  seam([[-1.95,13.85],[-1.47,14.35],[-1.09,14.44],[-.76,14.93]],.024)
  seam([[-1.28,10.17],[-.86,10.44],[-.36,10.32],[.22,10.63],[.85,10.47],[1.33,10.63]],.034)
  seam([[.22,10.63],[.19,11.08],[.43,11.32],[.26,11.91]],.022)
  ctx.restore()
}

// Thin, interrupted rubber ribs along a pair of braking or turning tyres.
function scuffs(ctx,size,random){
  ctx.save()
  ctx.translate(size/2,size/2)
  ctx.scale(size/60,-size/60)
  for(const [x,z,bend,run] of [[.77,9.14,-1.51,8.37],[-3.89,-12.22,.35,-6.6],
    [4.08,7.4,1.21,7.71],[-3.16,9.84,-5.7,-6.25]]){
    for(const offset of [0,1.59])for(let j=0;j<6;j++){
      const u=x+offset+.034*j
      const rubber=ctx.createLinearGradient(0,z,0,z+run)
      rubber.addColorStop(0,'#241f1c00')
      rubber.addColorStop(.12+random()*.26,'#231f1c41')
      rubber.addColorStop(.68+random()*.14,'#1a19182b')
      rubber.addColorStop(1,'#241f1c00')
      ctx.strokeStyle=rubber
      ctx.beginPath()
      ctx.moveTo(u,z)
      ctx.bezierCurveTo(u,z+.48*run,u+.85*bend,z+.63*run,u+bend,z+run)
      ctx.lineWidth=.022+random()*.014
      ctx.stroke()
    }
  }
  ctx.restore()
}

// Fatigue near turning tyres and cross-street joints. The trunk winds
// slowly, while each twig narrows and steps across the aggregate. Bake
// into the same filtered block as the paint mask, before adding grain.
function fatigue(ctx,scale){
  let seed=7516
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  function split(x,z,heading,length,width,depth){
    const count=Math.ceil(length/.08)
    const forks=[]
    let angle=heading
    for(let n=0;n<count;n++){
      angle+=.22*(heading-angle)+.61*(rand()-.5)
      const step=angle+1.32*(rand()-.5)
      const u=x+.08*Math.cos(step),v=z+.08*Math.sin(step)
      const w=width*(1-.71*n/count)*(.7+.58*rand())
      ctx.beginPath()
      ctx.moveTo(x,z)
      ctx.lineTo(u,v)
      ctx.lineWidth=w*3.3
      ctx.strokeStyle='#58463436'
      ctx.stroke()
      ctx.lineWidth=w
      ctx.strokeStyle='#2c2928d8'
      ctx.stroke()
      if(depth && n>1 && n%6===2){
        forks.push([u,v,angle+(rand()<.5?-1:1)*(.66+rand()*.75),
          length*(.14+.24*rand()),width*.52,depth-1])
      }
      x=u
      z=v
    }
    for(const fork of forks)split(...fork)
  }
  ctx.save()
  ctx.translate(30*scale,30*scale)
  ctx.scale(scale,-scale)
  for(const sign of [-1,1]){
    // Crossing traffic loads the approaches from both directions.
    split(-2.1*sign,sign*3.75,sign>0 ? .38 : 3.6,4.1,.032,2)
    split(3.75*sign,-2.1*sign,sign>0 ? .91 : 4.27,2.7,.027,2)
    // Shorter runs at the wheel line and the edge of the parking strip.
    for(const along of [12,21]){
      split(2.1*sign,along*sign,sign*1.4,1.87,.022,1)
      split(-along*sign,5.7*sign,sign>0 ? -.3 : 2.81,2.32,.023,1)
    }
  }
  // At the edge of each junction, short transverse splits propagate
  // from the crossing towards the turning arc. Vary their direction
  // and length separately so they do not read as another stop line.
  for(let side=0;side<4;side++){
    const turn=side%2 ? -1 : 1
    split(7.8,turn*(.65+rand()),Math.PI-turn*(.45+.6*rand()),2+rand()*1.4,.024,2)
    ctx.rotate(Math.PI/2)
  }
  ctx.restore()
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
      ctx.fillRect(6*sign,-30,2*sign,20)
      ctx.fillRect(6*sign,10,2*sign,20)
      // Continue the bank around the two-metre return. Each axis
      // supplies two opposite quadrants of the intersection.
      const centre=10*sign
      const turn=ctx.createRadialGradient(centre,centre,2,centre,centre,4)
      turn.addColorStop(0,'#29252399')
      turn.addColorStop(.28,'#342f2622')
      turn.addColorStop(1,'#342f2600')
      ctx.fillStyle=turn
      ctx.fillRect(6*sign,6*sign,4*sign,4*sign)
      // Overlapping paths from the same axle. The approach to the stop
      // bar is more burnished than the parts where vehicles turn away.
      for(const track of [2.1,3.75]) {
        const lane=track*sign
        for(let pass=-4;pass<=4;pass++){
          const offset=pass*.119, width=.24+.19*random()
          const x=lane+offset
          const rubber=ctx.createLinearGradient(x-width,0,x+width,0)
          rubber.addColorStop(0,'#211e1c00')
          rubber.addColorStop(.5,'#211e1c14')
          rubber.addColorStop(1,'#211e1c00')
          ctx.globalAlpha=.85-Math.abs(offset)*1.38
          ctx.fillStyle=rubber
          ctx.fillRect(x-width,-30,width*2,60)
          const stop=12.7*sign
          ctx.beginPath()
          ctx.moveTo(x,stop)
          ctx.bezierCurveTo(x,4*sign,4*sign,lane,13*sign,lane)
          ctx.lineWidth=.12+.15*random()
          ctx.strokeStyle='#342e2911'
          ctx.stroke()
        }
        ctx.globalAlpha=1
        for(let i=0;i<14;i++) {
          const x=lane+(random()-.5)*.58, y=sign*(11.5+random()*3)
          ctx.fillStyle='#1c1a190e'
          ctx.fillRect(x,y,.022+random()*.09,sign*(1+random()*4))
        }
      }
    }
    ctx.rotate(Math.PI/2)
  }
  ctx.restore()

  // Broad tyre sweeps through the turn. Many overlapping passes leave
  // a soft, burnished band, with just a few visible ribs from braking.
  ctx.save()
  ctx.translate(size/2,size/2)
  ctx.scale(scale,-scale)
  for(const sign of [-1,1]){
    for(const offset of [-.8,.8]){
      const tyre=ctx.createLinearGradient(0,-10,0,6)
      tyre.addColorStop(0,'#31282100')
      tyre.addColorStop(.35,'#31282109')
      tyre.addColorStop(.72,'#31282106')
      tyre.addColorStop(1,'#31282100')
      ctx.strokeStyle=tyre
      for(let pass=-5;pass<=5;pass++){
        const x=sign*(3+offset+.077*pass)
        ctx.beginPath()
        ctx.moveTo(x,-12*sign)
        ctx.bezierCurveTo(x,-1*sign,-1*sign,x,-13*sign,x)
        ctx.lineWidth=.45-.034*Math.abs(pass)
        ctx.stroke()
      }
    }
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
      angle+=(random()-.5)*.34
      const direction=angle+(random()-.5)*1.75
      const step=1+random()*3.4
      x+=Math.cos(direction)*step
      y+=Math.sin(direction)*step
      ctx.lineTo(x,y)
      if(j===Math.floor(length*.42))branch=[x,y,angle+(random()<.5?-1:1)]
    }
    ctx.strokeStyle='#52483b46'
    ctx.lineWidth=width*1.5
    ctx.stroke()
    ctx.strokeStyle=width>1?'#292726b5':'#39353299'
    ctx.lineWidth=width
    ctx.stroke()
    if(length>21)fissure(...branch,Math.floor(length*.42),width*.54)
  }
  // A transverse construction joint with spreading branches. Short runs of
  // overbanding interrupt an older, narrower crack and leave aggregate loose
  // at the edges. Coordinates in metres from the junction.
  function joint(z,angle,width){
    const points=[]
    let shift=0
    for(let i=0;i<=145;i++){
      const x=-7.75+i*.107
      shift=shift*.95+.103*(random()-.5)
      const y=z+angle*x+shift+.055*(random()-.5)
      points.push([size/2+scale*x,size/2-scale*y])
    }
    for(const [thickness,ink] of [[3.2,'#665b4749'],[1.3,'#84786a7f'],[.68,'#19191af5']]){
      ctx.beginPath()
      for(const [x,y] of points) ctx.lineTo(x,y)
      ctx.strokeStyle=ink
      ctx.lineWidth=thickness*width
      ctx.stroke()
    }
    for(let i=3;i<points.length;i+=16+Math.floor(random()*24)) {
      const length=7+Math.floor(random()*17)
      ctx.beginPath()
      for(const [x,y] of points.slice(i,i+length))ctx.lineTo(x,y)
      ctx.strokeStyle='#232326e5'
      ctx.lineWidth=(1.08+random()*1.18)*width
      ctx.stroke()
    }
    for(let i=8;i<points.length;i+=9+Math.floor(random()*21)){
      fissure(...points[i],(random()>.5?1:-1)*(1+random()),18+22*random(),width*.6)
    }
  }
  ctx.lineJoin='round'
  ctx.lineCap='round'
  repairs(ctx,size,random)
  scuffs(ctx,size,random)
  fatigue(ctx,scale)
  joint(14.03,.21,.72)
  joint(11.95,-.075,.6)
  joint(-7.25,.16,.74)
  for(let i=0;i<130;i++){
    const x=128+random()*(size-256),y=128+random()*(size-256)
    if(Math.min(Math.abs(x-size/2),Math.abs(y-size/2))<size*.16){
      fissure(x,y,random()*Math.PI*2,9+random()*26,i%5===0?1.05:.48)
    }
  }
}

// RG8 has no hardware sRGB decode. Convert the canvas before generating
// mipmaps so filtering takes place in linear light, like the original map.
const linearByte=Float32Array.from({length:256},(_,i)=>
  255*new T.Color().setRGB(i/255,0,0,T.SRGBColorSpace).r)

function pavingMask(pixels,size){
  const data=new Uint8Array(size*size*2)
  for(let i=0;i<pixels.length;i+=4){
    const alpha=pixels[i+3]
    // Unpainted holes in a transparent canvas have black RGB.
    if(alpha)data[i/2]=Math.round(.2126*linearByte[pixels[i]]+
      .7152*linearByte[pixels[i+1]]+.0722*linearByte[pixels[i+2]])
    data[i/2+1]=alpha
  }
  const map=new T.DataTexture(data,size,size,T.RGFormat)
  map.flipY=true
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

// Four by four pours in the existing eight-metre sidewalk repeat. The
// aggregate map carries the fine grain separately from the construction wear.
function concreteSlabs(ctx,size,random){
  const slab=size/4
  const pours=['#d5d1c8','#cbc6bb','#d1cbc0','#cccac6','#d9d5ca','#c1beb6']
  ctx.fillStyle='#827c71'
  ctx.fillRect(0,0,size,size)
  for(let row=0;row<4;row++)for(let col=0;col<4;col++){
    const x=col*slab,y=row*slab
    const index=row*4+col
    ctx.save()
    ctx.translate(x,y)
    ctx.beginPath()
    ctx.rect(.8,.8,slab-1.6,slab-1.6)
    ctx.clip()
    ctx.fillStyle=pours[(index*7+row*3)%pours.length]
    ctx.fillRect(0,0,slab,slab)

    // Trowelled lips and dirt gathered along the low edge of the pour.
    const edge=ctx.createLinearGradient(0,0,0,slab)
    edge.addColorStop(0,'#fff8e070')
    edge.addColorStop(.05,'#fff8e000')
    edge.addColorStop(.94,'#645c4900')
    edge.addColorStop(1,'#645c494c')
    ctx.fillStyle=edge
    ctx.fillRect(0,0,slab,slab)
    for(let i=0;i<7;i++){
      const u=random()*slab,v=random()*slab,r=6+random()*33
      const stain=ctx.createRadialGradient(u,v,0,u,v,r)
      stain.addColorStop(0,i%2?'#7c6b5168':'#fff9e772')
      stain.addColorStop(1,'#9a896800')
      ctx.fillStyle=stain
      ctx.fillRect(u-r,v-r,r*2,r*2)
    }
    if(index===2||index===9||index===12){
      // A utility cut has a cooler infill and a narrow seal at its edge.
      const left=18+random()*35,top=26+random()*30
      const depth=37+random()*35
      ctx.fillStyle='#847d72'
      ctx.fillRect(left,top,slab-left,depth)
      ctx.fillStyle='#b8b4ac'
      ctx.fillRect(left+1.5,top+1.5,slab-left,depth-3)
      ctx.fillStyle='#e2ded055'
      ctx.fillRect(left+2,top+2,slab-left,3)
    }else if(index%3===0){
      ctx.beginPath()
      ctx.moveTo(0,slab*.39)
      ctx.lineTo(slab*.21,slab*.51)
      ctx.lineTo(slab*.43,slab*.47)
      ctx.lineTo(slab*.55,slab*.69)
      ctx.lineTo(slab*.79,slab*.86)
      ctx.lineTo(slab*.81,slab)
      ctx.strokeStyle='#726b61aa'
      ctx.lineWidth=1.4
      ctx.stroke()
    }
    ctx.restore()
  }
}

// Deterministic, tileable paving maps with embedded seams, repairs and aggregate.
function paving(kind){
  const canvas=document.createElement('canvas')
  const size=canvas.width=canvas.height=kind==='asphalt'?2048:kind==='paint'?1024:512
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  let state=173
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  ctx.fillStyle='#e8e8e8'
  ctx.fillRect(0,0,size,size)
  if(kind==='sidewalk')concreteSlabs(ctx,size,random)
  const road=kind==='asphalt',paint=kind==='paint'
  if(road){
    ctx.fillStyle='#c6c6c6'
    ctx.fillRect(0,0,size,size)
    roadWear(ctx,size,random)
  }
  const pixels=ctx.getImageData(0,0,size,size)
  // Keep large-scale ageing faint. At 60 m per road tile the 32- and
  // 128-texel fields span entire tyre lanes. Let the baked tyre sweeps
  // carry that contrast and reserve the grain for the smaller stones.
  const wear=road ? weathering(size,random,[[128,5],[32,6],[8,8],[2,8]])
    : weathering(size,random)
  for(let i=0;i<pixels.data.length;i+=4){
    let grain=(random()-.5)*(wear?105:48)
    if(wear){
      grain+=wear[i/4]
      if(paint) {
        // Worn bands have a fringe of grey, thin paint around the exposed
        // asphalt. Islands of intact thermoplastic keep a brighter centre.
        const pit=wear[i/4]+(random()-.5)*24
        if(pit < -19 || wear[i/4]<-16 || random()<.028) pixels.data[i+3]=0
        const film=T.MathUtils.smoothstep(pit,-19,5)
        grain=grain*.49-122*(1-film)
      } else if(road) {
        // The opaque street has a spare canvas alpha channel. Store the wear
        // before adding grain so the shader can distinguish worn paths
        // and overbanded cracks from dark stones in the asphalt itself.
        pixels.data[i+3]=Math.max(64,pixels.data[i]*(255/198))
        // Leave the millimetre-scale speckle to the rock map. This layer
        // carries larger faded and oxidised patches between the repairs.
        grain=.23*grain+.76*wear[i/4]
        if(random()<.014)grain-=32
      } else grain*=.42
    }
    for(let j=0;j<3;j++)pixels.data[i+j]+=grain
  }
  let map
  if(road||paint){
    map=pavingMask(pixels.data,size)
  }else{
    ctx.putImageData(pixels,0,0)
    map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
  }
  map.wrapS=map.wrapT=T.RepeatWrapping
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
    data[i*4+1]=T.MathUtils.clamp((edge-13+chips[i]*1.62+random()*11)*24+126,0,255)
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

// Vary repairs along each street, keeping the wheel paths, drains and
// intersections fixed. The offset eases to zero at block boundaries and
// stays below the rate that would fold the surface back on itself. Apply
// the same warp to the road, its painted film and the reflection proxy.
const blockWear=`
    vec2 blockPhase = mat2(.413,.273,-.327,.471)*(floor(wearUV)-vec2(0.,1.));
    vec2 fromCentre = abs(fract(wearUV)-.5);
    wearUV += .064*(fract(blockPhase+.5)-.5)
            * smoothstep(vec2(.134),vec2(.222),fromCentre)
            * (1.-smoothstep(vec2(.28),vec2(.5),fromCentre));
`

export const asphaltMap=`
  #ifdef USE_MAP
    vec2 wearUV=vMapUv;
    ${blockWear}
    vec2 roadSample=texture2D(map,wearUV).rg;
    // Chalky oxidised aggregate reads warmer than freshly rolled fill.
    vec3 stain=1.+vec3(.16,.024,-.18)*(1.-roadSample.g)
                  +vec3(.11,.025,-.11)*(roadSample.r-.5);
    diffuseColor.rgb*=roadSample.r*stain;
  #endif
`

// Reuse the packed maps for the last few metres. Take gradients before
// the distance test so mip selection stays stable across the transition.
// Turning the aggregate and changing its pitch to 2 mm keeps its repeat
// out of phase with the larger chips, slab joints and road repairs.
function closeDetail(body,uv='mat2(2.01,1.23,-1.23,2.01)*vRoughnessMapUv'){
  return `
    vec2 grainUV=${uv};
    vec2 grainDx=dFdx(grainUV), grainDy=dFdy(grainUV);
    float reach=1.-smoothstep(5.,30.,dot(vViewPosition,vViewPosition));
    if(reach>0.) {
      vec4 grain=textureGrad(roughnessMap,grainUV,grainDx,grainDy);
      ${body}
    }
  `
}

function concreteDetail(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    float recess=0.;
    vec2 footprint=8.*fwidth(vMapUv);
    ${closeDetail(`
      // A tooling pass rounds off the lip on either side of the groove.
      // Break that lip away where pockets in the cast surface meet it.
      vec2 panel=abs(fract(vMapUv*4.+.5)-.5)*2.;
      float blur=.5*(panel.x<panel.y?footprint.x:footprint.y);
      float pore=1.-smoothstep(.09,.29,texelRoughness.r);
      float edge=min(panel.x,panel.y)+.006*(grain.r-.48)-.012*pore;
      float groove=1.-smoothstep(.001-blur,.011+blur,edge);
      float lip=(1.-groove)*(1.-smoothstep(.013,.044,edge));
      float openFace=1.-.58*lip;
      float sand=.56*(grain.b-.37)+.34*(texelRoughness.b-.37)-.42*pore;
      vec3 fleck=vec3(.28,.07,-.17)*(texelRoughness.a-.51);
      diffuseColor.rgb*=1.+reach*(openFace*(sand+fleck)+.13*lip);
      diffuseColor.rgb*=1.-.57*reach*groove;
      roughnessFactor+=reach*(.1*groove-.073*lip+.09*(grain.g-.81));
      recess=reach*(.24*groove-.036*lip+.075*pore-.113*(grain.r-.48));
    `)}
  `).replace('#include <normal_fragment_maps>',`
    vec2 indentation=vec2(dFdx(recess),dFdy(recess));
    normal=perturbNormalArb(-vViewPosition,normal,dHdxy_fwd()-indentation,faceDirection);
  `)
}

function railDetail(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    // The section map spans twelve metres. Sample the scoring at a shorter
    // pitch along the rail, staggering each strip by its position on Hyde.
    float railX=cameraPosition.x-dot(vViewPosition,viewMatrix[0].xyz);
    // The grip slot has two tarnished lips. Only the outboard crown of
    // each running rail gets polished by the wheel, not the guard flange.
    float slot=1.-step(.15,abs(abs(railX)-3.));
    float flange=smoothstep(.51,.72,vMapUv.x);
    float oxide=max(slot,flange);
    float gap=1.-smoothstep(.132,.18,abs(vMapUv.x-.5));
    diffuseColor.rgb*=mix(vec3(1.12,1.14,1.17),vec3(.49,.38,.31),oxide)*(1.-.69*gap);
    roughnessFactor=mix(max(.36,roughnessFactor),.66+.18*texelRoughness.g,oxide);
    metalnessFactor*=1.-.57*gap;
    ${closeDetail(`
      float rust=reach*(.65*grain.a+.35*texelRoughness.a);
      float score=reach*(grain.r-.5)*texelRoughness.b;
      diffuseColor.rgb*=1.+1.42*score+rust*vec3(.16,-.32,-.57);
      metalnessFactor*=1.-.54*rust;
      roughnessFactor+=.22*rust-.13*score;
    `,'vec2(vRoughnessMapUv.x,vRoughnessMapUv.y*10.37+.31*railX)')}
  `)
}

// Cast track beds are part of the road surface. Work in metres so the
// expansion joints meet the rail seals without adding a second depth layer.
// Fade the cuts as they become subpixel on steep, foreshortened streets.
const trackBed=`
  vec2 pixel=fwidth(street);
  float lane=abs(p.x-3.);
  float endBed=smoothstep(-282.,-281.9,street.y)*(1.-smoothstep(279.9,280.,street.y));
  if(lane<1.25 && endBed>0.) {
    float margin=lane-1.04+.62*brokenEdge;
    float blur=min(.12,.5*pixel.x);
    float bed=(1.-smoothstep(-.008-blur,.008+blur,margin))*endBed;
    // Offset the two pours. Old and new concrete differ in both cement
    // colour and aggregate exposure, particularly beside the cable slot.
    float run=(street.y+.71*sign(street.x))/4.5;
    float pour=(fract(floor(run+.5)*.38197+.17*sign(street.x))-.5)
              *(1.-smoothstep(.32,2.25,pixel.y));
    float seam=4.5*abs(fract(run)-.5)+brokenEdge;
    float crossFade=1.-smoothstep(.035,.32,pixel.y);
    float transverse=(1.-smoothstep(.003,.018+.19*pixel.y,seam))*crossFade;
    float border=(1.-smoothstep(.004,.025+blur,abs(margin)))*(1.-smoothstep(.05,.32,pixel.x));
    float oxide=1.-smoothstep(.065,.23,railDistance+.12*(dust-.5));
    float scour=1.-smoothstep(.12,.47,lane+.15*(dust-.5));
    vec3 cement=vec3(.242,.234,.224)*(.68+.64*roadSample.r+.24*pour);
    cement*=.81+.43*coarse.b+.21*(dust-.5)+.48*resolved*(mineral-.37);
    cement*=1.-.21*polish-.19*scour;
    cement*=1.-vec3(.28,.4,.51)*oxide;
    diffuseColor.rgb=mix(diffuseColor.rgb,cement,bed);
    roughnessFactor=mix(roughnessFactor,.83+.09*coarse.g-.12*polish,bed);
    float caulk=max(.76*bed*transverse,.71*border*endBed);
    joint=max(joint*(1.-.72*bed),caulk);
    relief=mix(relief,.15*joint+.052*oxide,bed)+.09*caulk;
  }
`

// Asphalt and trench fills share the aggregate atlas with the other paving.
// Use a smaller, rotated repeat on the road and the same sampled grain for
// colour, roughness and relief so the facets stay registered in motion.
function asphaltDetail(shader) {
  shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    vRoughnessMapUv = mat2(1.24,.43,-.43,1.24)*vRoughnessMapUv;
  `)
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    vec2 coarseUV = mat2(.41,.26,-.26,.41)*vRoughnessMapUv;
    vec4 coarse = texture2D(roughnessMap,coarseUV);
    float dust = mix(coarse.a,texelRoughness.a,.24);
    float mineral = texelRoughness.b;
    float chips = smoothstep(.44,.76,mineral);
    vec2 grainDx = 1024.*dFdx(vRoughnessMapUv);
    vec2 grainDy = 1024.*dFdy(vRoughnessMapUv);
    float footprint = max(dot(grainDx,grainDx),dot(grainDy,grainDy));
    float resolved = 1.-smoothstep(.64,12.25,footprint);
    float grading = .99 + .51*(coarse.b-.37) + .28*(dust-.5);
    vec3 mineralTint = vec3(.11,.025,-.105)*(texelRoughness.a-.5);
    diffuseColor.rgb *= grading * (1.+resolved*(.75*(mineral-.37)+mineralTint));
    roughnessFactor += .13*(coarse.g-.81) - .039*chips*resolved;
    float tar = 0.;
    float relief = 0.;
    #ifdef HYDE_TRACKS
      float wear = roadSample.g;
      float polish = 1.-smoothstep(.78,.996,wear+.18*(coarse.a-.5));
      // Dust in the binder broadens the response. Wheel-polished stone
      // stays satin even under the low afternoon sun.
      roughnessFactor=clamp(roughnessFactor+.19*(dust-.5)-.086*polish,.62,1.);
      #ifdef STREET_RUNOFF
        // Water fills small voids in the wheel paths before it pools.
        roughnessFactor-=pavingWet*(.055+.12*polish);
      #endif
      float brokenEdge = .049*(coarse.r-.5) + .029*(mineral-.37);
      float joint = 1.-smoothstep(.33,.63,wear+brokenEdge*4.);
      relief = .23*joint;
      // Irregular tar around the slot, rail heads and crest service lid.
      vec2 street = (vMapUv-.5)*60.;
      vec2 p = abs(street);
      float railDistance = min(abs(p.x-3.),abs(abs(p.x-3.)-.75));
      ${trackBed}
      float seal = 1.-smoothstep(.074,.111,railDistance+brokenEdge);
      float rim = distance(street,vec2(-2.62,73.55));
      float collar = 1.-smoothstep(.305,.385,rim+brokenEdge*2.);
      tar = max(max(seal*endBed,collar),joint);
    #else
      vec2 trench = abs(vMapUv-.5);
      tar = smoothstep(.457,.494,max(trench.x,trench.y)+.032*(mineral-.37));
      relief = .13*tar;
    #endif
    // A seal fills the cavities between stones. The bitumen is darker
    // than the surrounding stone but catches a narrow sun reflection.
    float pitchTone = .39+.93*coarse.b+.59*dust;
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.018,.017,.018)*pitchTone,tar);
    roughnessFactor = mix(clamp(roughnessFactor,.34,1.),.434+.2*coarse.r+.11*dust,tar);
  `).replace('#include <normal_fragment_maps>',`
    // Attenuate the slope after taking derivatives so the transition to
    // a wider pixel footprint does not introduce a ridge of its own.
    float grainHeight = .25*texelRoughness.r + .043*coarse.r;
    vec2 grainSlope = vec2(dFdx(grainHeight),dFdy(grainHeight));
    vec2 cutSlope = vec2(dFdx(relief),dFdy(relief));
    normal = perturbNormalArb(-vViewPosition,normal,grainSlope*resolved*(1.-.78*tar)-cutSlope,faceDirection);
  `)
}

// Continue cracks and dark repairs through the thermoplastic paint.
// The block map is shared, so no second crack texture or draw is needed.
function wornPaint(material,road) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.streetWear={value:road}
    shader.fragmentShader='uniform sampler2D streetWear;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
      diffuseColor *= texture2D(map,vMapUv).rrrg;
    `).replace('#include <alphamap_fragment>',`
      #include <alphamap_fragment>
      vec2 wearUV=vMapUv*(7.19/60.)+.5;
      ${blockWear}
      vec2 bond=texture2D(streetWear,wearUV).rg;
      float abrasion=smoothstep(.34,.58,bond.g)*smoothstep(.052,.18,bond.r);
      float edge = smoothstep(.31,.5,abs(vAlphaMapUv.x-.5));
      abrasion *= 1.-edge*(1.-smoothstep(.24,.63,bond.r));
      // Keep paint out of the ironwork. The brittle film breaks back
      // beyond the seal where tyres climb onto the running surface.
      vec2 roadPoint=vMapUv*7.19;
      float track=abs(abs(roadPoint.x)-3.);
      float iron=min(track,abs(track-.75));
      float chip=iron+.083*(bond.r-.45);
      float wearBack=1.-smoothstep(.066,.149,chip);
      if(roadPoint.y>-282. && roadPoint.y<280.)abrasion*=1.-wearBack;
      diffuseColor.a *= abrasion;
      float scuff = 1.-smoothstep(.67,.965,bond.g);
      diffuseColor.rgb *= mix(.56,1.,abrasion)*(1.-.24*scuff);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      // Sand and aggregate show through the thin, scuffed film.
      diffuseColor.rgb *= .66+.77*texelRoughness.b+.19*texelRoughness.a;
      roughnessFactor = max(.43,roughnessFactor-.07*scuff);
      ${closeDetail(`
        float thin=reach*(.32+.46*scuff+.22*edge);
        diffuseColor.rgb*=1.+thin*(grain.b-.37);
      `)}
    `)
  }
  return material
}

function detailMap(kind) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d',{willReadFrequently:true})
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
    // Cast initials on the blank above the lifting holes. Draw the
    // strokes directly so they do not depend on a system font.
    fill('#242221',190,348,132,62)
    fill('#625348',194,351,124,54)
    for(const [dy,ink] of [[-3,'#2b2826'],[0,'#bfad91']]){
      for(const [x,y,w,h] of [[212,392,35,7],[212,376,7,19],[212,375,35,7],
        [240,358,7,19],[212,358,35,7],[265,358,7,41],[265,392,34,7],[265,375,27,7]]){
        fill(ink,x,y+dy,w,h)
      }
    }
    for(const x of [115,397]) {
      disk('#a08f78',x,256,16)
      disk('#161617',x,254,12)
    }
  }
  if(kind==='drain') {
    // Two banks of short slots with rounded ends. The exposed edge of
    // each rib and the return down into the throat are separate values
    // in the bump map. Recess the grate in a continuous cast frame.
    for(const [d,ink] of [[0,'#292320'],[7,'#66493a'],[12,'#aa9177'],
      [17,'#6b6054'],[35,'#272422'],[43,'#121315'],[48,'#8d8070'],[53,'#554e48']]){
      fill(ink,d,d/2,512-2*d,512-d)
    }
    for(const x of [71,441])for(const y of [39,473]){
      disk('#2c2019',x,y,17)
      disk('#ae9981',x,y-2,11)
      fill('#372e28',x-7,y-3,14,3)
    }
    for(let j=64;j<=448;j+=32)for(const x of [92,299]){
      for(const [dy,ink] of [[3,'#ab9985'],[0,'#362821'],[-3,'#111215']]){
        c.beginPath()
        c.moveTo(x,j+dy)
        c.lineTo(x+121,j+dy)
        c.lineWidth=17
        c.lineCap='round'
        c.strokeStyle=ink
        c.stroke()
      }
    }
    fill('#948274',248,35,5,442)
    fill('#362c24',261,35,6,442)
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
    // One metre of sloped concrete across the run. The near tile fans
    // around the bend, the other follows the straight crosswalk apron.
    fill('#a19a8e')
    fill('#7c7469',0,379,512,6)
    fill('#b9afa1',0,385,512,9)
    fill('#60554a',0,501,512,11)
    for(const [left,right,columns] of [[15,189,9],[190,493,16]]){
      fill('#594d3e',left,62,right-left,318)
      fill('#887048',left+2,65,right-left-4,310)
      fill('#c89943',left+4,69,right-left-8,302)
      fill('#e2b762',left+4,69,right-left-8,3)
      for(let i=0;i<columns;i++)for(let j=0;j<10;j++){
        const x=left+6+(i+.5)*(right-left-12)/columns,y=86+j*30
        for(const [dy,color,r] of [[2,'#775323',5],[0,'#f1d58b',4],[0,'#d5a348',3]]){
          c.fillStyle=color
          c.beginPath()
          c.ellipse(x,y+dy,r,r*1.55,0,0,Math.PI*2)
          c.fill()
        }
      }
      for(const x of [left+8,right-8])for(const y of [77,220,363])disk('#554a36',x,y,2.4)
    }
  }
  if(kind==='curb'||kind==='redCurb') {
    const red=kind==='redCurb'
    fill(red?'#a64c3e':'#b8ada1')
    fill(red?'#b1594e':'#d0c5b8',0,0,512,301)
    fill(red?'#c3725c':'#e6dcc7',0,290,512,36)
    fill(red?'#81382e':'#84786b',0,461,512,51)
    // Scrapes along the parking face leave worn concrete behind.
    for(let i=0;i<24;i++){
      const x=rand()*512,y=332+rand()*114
      fill(red?'#c9b49791':'#53494252',x,y,7+rand()*78,1+rand()*6)
    }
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
    grad.addColorStop(0,'#403c39')
    grad.addColorStop(.08,'#655e56')
    grad.addColorStop(.44,'#888076')
    grad.addColorStop(.82,'#817971')
    grad.addColorStop(.95,'#a19a8f')
    grad.addColorStop(.96,'#504942')
    grad.addColorStop(1,'#393633')
    c.fillStyle=grad
    c.fillRect(0,0,512,512)
    for(let i=0;i<280;i++) {
      disk(i%3?'#4e3f3444':'#b6955a77',rand()*512,rand()**3*490,rand()*4.5)
    }
    for(let i=0;i<440;i++){
      const y=512*rand()**3
      fill(i%4?'#372f2866':'#dfd6be55',rand()*512,y,1+rand()*3,rand()*21)
    }
    // A broom finish across the channel catches silt at the toe.
    for(let i=0;i<170;i++){
      const x=rand()*512
      fill(i%2?'#352b2440':'#eadabe44',x,28+rand()*212,.5+rand(),95+rand()*142)
    }
    fill('#312e2b',0,0,3,512)
    fill('#b2a796',3,0,1,512)
  }
  if(kind==='patch') {
    fill('#302e2d')
    fill('#3b3e42',10,4,492,504)
    // Overlapping roller passes inside the seal. Their edges feather
    // towards the centre, leaving a rougher strip along the saw cut.
    for(const x of [12,196,352]){
      const pass=c.createLinearGradient(x,0,x+156,0)
      pass.addColorStop(0,'#10111558')
      pass.addColorStop(.18,'#77757238')
      pass.addColorStop(1,'#63636500')
      c.fillStyle=pass
      c.fillRect(x,6,156,500)
    }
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

export function streetMaterials(weather) {
  function surface(color,map,options={}) {
    return new T.MeshPhysicalMaterial({color,map,roughness:.95,specularIntensity:.23,side:T.DoubleSide,...options})
  }
  const paint=paving('paint'),road=paving('asphalt')
  const slab=paving('sidewalk')
  const gutter=detailMap('gutter'),studs=detailMap('tactile')
  const cover=detailMap('cover'),drain=detailMap('drain')
  const curb=detailMap('curb'),redCurb=detailMap('redCurb')
  curb.repeat.set(1/2.21,1/.37)
  redCurb.repeat.copy(curb.repeat)
  road.repeat.setScalar(1/60)
  road.offset.set(.5,.5)
  slab.repeat.setScalar(1/8)
  paint.repeat.setScalar(1/7.19)
  gutter.repeat.set(1/2,1/.42)
  studs.wrapS=studs.wrapT=T.ClampToEdgeWrapping
  const grit=aggregate()
  const porous={bumpMap:grit,roughnessMap:grit}
  const worn={...porous,vertexColors:true,bumpScale:.23,alphaTest:.51,alphaMap:paintEdges(),specularIntensity:.33}
  const asphalt=surface('#848482',road,{...porous,roughness:.97,specularIntensity:.49})
  asphalt.defines.HYDE_TRACKS=1
  asphalt.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',asphaltMap)
    asphaltDetail(shader)
  }
  const patchMap=detailMap('patch')
  patchMap.channel=1
  const patch=surface('#ffffff',patchMap,{...porous,alphaTest:.48,roughness:.91,specularIntensity:.48})
  patch.onBeforeCompile=asphaltDetail
  const steel=ironFinish('rail'),iron=ironFinish('cover')
  const rail=surface('#f1f0ee',detailMap('rail'),{roughnessMap:steel,metalnessMap:steel,metalness:.94,specularIntensity:.85})
  rail.onBeforeCompile=railDetail
  const sidewalk=surface('#cfc5b8',slab,{...porous,bumpScale:.084})
  sidewalk.onBeforeCompile=concreteDetail
  return wetPaving({
    asphalt,
    white:wornPaint(surface('#d8d3c5',paint,worn),road),
    yellow:wornPaint(surface('#ffbf42',paint,worn),road),
    sidewalk,
    gutter:surface('#ffffff',gutter,{bumpMap:gutter,bumpScale:.072}),
    redCurb:surface('#ffffff',redCurb,{bumpMap:redCurb,bumpScale:.14}),
    curb:surface('#ffffff',curb,{bumpMap:curb,bumpScale:.14}),
    tactile:surface('#ffffff',studs,{bumpMap:studs,bumpScale:.16}),
    drain:surface('#ffffff',drain,{bumpMap:drain,bumpScale:.42,roughness:.68,metalness:.25,specularIntensity:.67}),
    cover:surface('#ffffff',cover,{bumpMap:cover,bumpScale:.48,roughnessMap:iron,metalnessMap:iron,metalness:.91,specularIntensity:.86,alphaTest:.5}),
    patch,
    rail,
    grass:gardenGround(weather),
    brick:gardenFinish('brick'),
    border:gardenFinish('border'),
    stone:gardenFinish('stone'),
    masonry:gardenFinish('masonry')
  },weather)
}
