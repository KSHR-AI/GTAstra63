import * as T from 'three'
import {buildings} from './buildings.js'
import {props} from './props.js'
import {bay} from './bay.js'
import {pier} from './pier.js'

export const clamp=T.MathUtils.clamp
export const parks=new Set(['-30,-30','30,-30','-30,-90','30,-90','150,90','-150,150'])
export const block=v=>Math.floor(v/60)*60+30

// Keep intersections almost level. Steeper grades fall between the cross streets.
const grades=[
  [-300,0],[-285,0],[-250,1.5],[-230,2],[-190,7],[-170,8],
  [-130,15],[-110,16],[-70,25],[-50,26],[-10,37],[10,38],
  [50,50],[70,51.4],[110,50],[130,49],[170,42],[190,41],
  [230,36],[250,35],[300,27]
]
const ridge=[.58,.68,.75,.88,.98,1,.94,.8,.65,.55,.46]
export function height(x,z){
  if(z<=-285)return 0
  let i=1
  while(i<grades.length-1 && z>grades[i][0])i++
  const [a,start]=grades[i-1], [b,end]=grades[i]
  const t=clamp((x+300)/60,0,10)
  const k=Math.min(9,Math.floor(t))
  return T.MathUtils.lerp(start,end,(z-a)/(b-a))*T.MathUtils.lerp(ridge[k],ridge[k+1],t-k)
}

const pathCenter=(x,z)=>x+8*Math.sin(z*Math.PI/9)
export function ground(x,z){
  if(z<=-286)return .15
  const a=block(x),b=block(z)
  const span=Math.max(Math.abs(x-a),Math.abs(z-b))
  let h=height(x,z)
  if(span<=22)h+=.15
  if(span<=18 && parks.has(a+','+b)){
    h+=.01
    if(Math.abs(a)===30 && Math.abs(x-pathCenter(a,z-b))<2)h+=.036
  }
  return h
}

export function wall(x,z,r=0){
  if(Math.abs(x)>294-r||z>294-r)return true
  if(z< -286){
    if(r>1)return true
    return z< -369+r || (z< -297.5+r && Math.abs(x)>6.1-r)
  }
  const a=block(x),b=block(z)
  // The seaward row faces onto the promenade, with an open pedestrian arcade behind it.
  if(b===-270 && z< -275.2-r)return false
  return Math.abs(x-a)<16+r&&Math.abs(z-b)<16+r&&!parks.has(a+','+b)
}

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
      if(paint)grain=grain< -54?-132:grain*.7-8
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

export function world(scene){
  bay(scene)
  pier(scene)
  const plots=[],batches=new Map()
  const asphalt='#656568',white='#dedacb',yellow='#e8b454',concrete='#d4cabe',brick='#b95d42'
  function quad(color,p,q,r,s){
    if(!batches.has(color))batches.set(color,[])
    batches.get(color).push(...p,...q,...r,...r,...q,...s)
  }
  function point(x,z,offset){return [x,height(x,z)+offset,z]}
  const rows=grades.map(([z])=>z)
  const cols=ridge.map((_,k)=>k*60-300)
  // Split markings and pavement at every grade change so parallel surfaces never intersect.
  function rect(x,z,w,d,h,color){
    const xs=[x-w/2,...cols.filter(v=>v>x-w/2&&v<x+w/2),x+w/2]
    const zs=[z-d/2,...rows.filter(v=>v>z-d/2&&v<z+d/2),z+d/2]
    for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
      const l=xs[i-1],r=xs[i],a=zs[j-1],b=zs[j]
      quad(color,point(l,a,h),point(l,b,h),point(r,a,h),point(r,b,h))
    }
  }
  // The grades vary in both axes. Subdivide the large road triangles for tyre contact.
  for(let x=-297;x<300;x+=6)for(let z=-297;z<300;z+=6)rect(x,z,6,6,0,asphalt)
  function curb(x1,z1,x2,z2){
    const n=Math.ceil(Math.hypot(x2-x1,z2-z1)/2)
    for(let k=0;k<n;k++){
      const l=T.MathUtils.lerp(x1,x2,k/n),r=T.MathUtils.lerp(x1,x2,(k+1)/n)
      const a=T.MathUtils.lerp(z1,z2,k/n),b=T.MathUtils.lerp(z1,z2,(k+1)/n)
      quad('#908779',point(l,a,-.03),point(l,a,.15),point(r,b,-.03),point(r,b,.15))
    }
  }
  function garden(x,z){
    // Two full bends and four low, terraced retaining walls on either side.
    for(let k=-18;k<18;k+=.25){
      const l=pathCenter(x,k),r=pathCenter(x,k+.25)
      for(const [a,b,c] of [[-2.18,-2,white],[-2,2,brick],[2,2.18,white]]){
        quad(c,point(l+a,z+k,.196),point(r+a,z+k+.25,.196),
          point(l+b,z+k,.196),point(r+b,z+k+.25,.196))
      }
    }
    for(let k=-13.5;k<18;k+=9){
      // A terrace starts at the inside of each bend and runs out to the lawn.
      const sign=Math.sign(pathCenter(x,k)-x)
      const start=x-sign*16
      for(let m=0;m<20;m++){
        const a=start+m*sign,b=a+sign
        const h=.45+.16*Math.sin(m/20*Math.PI)
        quad('#9e8770',point(a,z+k,.14),point(a,z+k,h),point(b,z+k,.14),point(b,z+k,h))
        quad('#e2ccb0',point(a,z+k,h),point(a,z+k+.3,h),point(b,z+k,h),point(b,z+k+.3,h))
        quad('#9e8770',point(a,z+k+.3,.14),point(a,z+k+.3,h),point(b,z+k+.3,.14),point(b,z+k+.3,h))
      }
    }
  }
  for(let i=-270;i<=270;i+=60)for(let j=-270;j<=270;j+=60){
    const park=parks.has(i+','+j)
    const front=Math.max(-286,j-22),back=j+22
    rect(i,(front+back)/2,44,back-front,.15,concrete)
    for(const s of [-1,1]){
      curb(i+s*22,front,i+s*22,back)
      if(s===1||j>-270)curb(i-22,j+s*22,i+22,j+s*22)
      rect(i+s*21.88,(front+back)/2,.24,back-front,.16,'#e6dfd3')
      if(s===1||j>-270)rect(i,j+s*21.88,44,.24,.16,'#e6dfd3')
    }
    if(park){
      rect(i,j,36,36,.16,'#82a655')
      if(Math.abs(i)===30)garden(i,j)
    }else for(const side of [-1,1]){
      if(j>-270||side===1){
        for(const dx of [-10.4,0,10.4])plot(i+dx,j+side*10.4,side===1?0:Math.PI)
      }
      plot(i+side*10.4,j,side*Math.PI/2)
    }
    function plot(x,z,angle){
      plots.push({x,z,y:height(x,z)+.15,angle,downtown:i>=90&&j>=-30,shop:j===90||i===-90||i>=150||j===-270})
    }
    for(const sign of [-1,1]){
      if(i<270){
        rect(i+30+sign*.17,j,.12,35,.024,yellow)
        rect(i+30+sign*5.8,j,.1,35,.026,white)
        rect(i+30+sign*3,j+sign*17.6,5.5,.32,.026,white)
      }
      if(j<270){
        rect(i,j+30+sign*.17,35,.12,.024,yellow)
        rect(i,j+30+sign*5.8,35,.1,.026,white)
        rect(i-sign*17.6,j+30+sign*3,.32,5.5,.026,white)
      }
      if(i<270&&j<270)for(let k=-6;k<=6;k++){
        rect(i+30+k,j+30+sign*10,.48,2.6,.025,white)
        rect(i+30+sign*10,j+30+k,2.6,.48,.025,white)
      }
    }
  }
  const grain=paving('grain'),paint=paving('paint')
  for(const [color,vertices] of batches){
    const g=new T.BufferGeometry(),uv=[]
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    const tile=color===asphalt?60:color===brick?2:8
    for(let i=0;i<vertices.length;i+=3)uv.push(vertices[i]/tile,vertices[i+2]/tile)
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.computeVertexNormals()
    const map=color===asphalt?paving('asphalt'):color===concrete?paving('sidewalk'):color===brick?paving('brick'):grain
    if(color===asphalt)map.offset.set(.5,.5)
    const marking=color===white||color===yellow
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({
      color,map:marking?paint:map,roughness:color===asphalt?.84:.91,side:T.DoubleSide
    }))
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  buildings(scene,plots,height)
  props(scene,height)
}
