import * as T from 'three'
import {height} from './street-surface.js'
import {houses} from './victorians.js'

const blocks = new Set([-210, -150])
export const isHydeFrontageBlock = (x,z) => Math.abs(x)===30 && blocks.has(z)

// Along-street center, facade setback from Hyde, width scale, house, upper
// landing rise. Each side has its own rhythm, including paired narrow houses.
const rows = [
  [-1,-150,[[-11.1,16.3,.83,3,.54],[-2.2,19.4,.89,1,1.08],null]],
  [ 1,-150,[[-10.8,18.7,1.02,0,.90],[.4,16.2,.92,5,.36],[11.3,20.1,.81,2,1.08]]],
  [-1,-210,[[-11.9,19.2,.76,2,.90],[-3.4,17.1,.88,0,.72],[8.8,20,1.08,5,1.08]]],
  [ 1,-210,[null,[-.6,19.6,.88,3,1.08],[10.5,17.5,.99,4,.72]]]
]

const layouts = new Map(rows.map(([side,block,lots])=>[side*1000+block,lots.map(lot=>{
  if(!lot)return null
  const [offset,facade,scale,index,rise]=lot
  const x=side*(facade+3.46), z=block+offset
  const angle=-side*Math.PI/2
  const door=z+side*houses[index].door*scale
  const edge=facade-2.088
  const toe=edge-.32*(Math.round(rise/.18)+1)
  const low=height(side*toe,door)+.15
  const landing=low+rise
  const y=landing-.16
  const half=1.079*scale
  const treads=Array.from({length:Math.round(rise/.18)+1},(_,i)=>({
    from:toe+i*.32,to:toe+(i+1)*.32,top:low+i*.18
  }))
  // The lower cheeks follow the sidewalk grade at the street end. The
  // uphill end of each wing meets the wood facade just below the sill.
  const wings=[[-1,door-half,z-4.99*scale+.12],[1,door+half,z+4.99*scale-.12]]
    .map(([direction,inside,outside])=>({
      from:toe+.32,to:facade+.08,front:Math.min(inside,outside),back:Math.max(inside,outside),
      top:(u,v)=> {
        const along=(u-toe-.32)/(facade-toe-.24)
        return T.MathUtils.lerp(height(side*(toe+.32),v)+.36,
          landing+.59+(v-door)*direction*.028,along)
      }
    }))
  const hull={from:facade,to:Math.abs(x)+5.03,front:z-4.99*scale,back:z+4.99*scale}
  return {side,x,z,angle,index,scale,y,facade,door,half,treads,wings,barriers:[hull,...wings]}
})]))

export const hydePlots=(x,z)=>layouts.get(Math.sign(x)*1000+z)

// Curbside wells leave the inner sidewalk continuous. A few large spreading
// crowns bracket gaps and smaller, upright trees soften the uphill corners.
export const hydeTrees=[
  [-9.22,-229,1.05,1.15,.89],[-9.19,-217,.79,.82,1.12],
  [-9.25,-193,1.16,1.19,.87],[-9.26,-162,.92,1.05,1.01],[-9.20,-132,.82,.80,1.15],
  [9.19,-220,.86,.82,1.14],[9.23,-201,1.04,1.14,.88],
  [9.21,-168,1.13,1.12,.93],[9.20,-147,.79,.79,1.13],[9.23,-135,.93,1.01,.98]
]

export function hydeGround(x,z,block){
  const u=Math.abs(x)
  for(const lot of hydePlots(x<0?-30:30,block)){
    if(!lot)continue
    const {door,half,treads,facade,y}=lot
    if(Math.abs(z-door)>half)continue
    for(const {from,to,top} of treads)if(u>=from&&u<to)return top
    // The upper flight is the existing Victorian mesh. Use its original
    // tread positions and risers in the same transformed coordinate space.
    const depth=facade-u
    if(depth>=0 && depth<=2.088){
      const step=T.MathUtils.clamp(Math.ceil((depth-.606)/.247),0,6)
      return y+1.12-.16*step
    }
  }
}

export function hydeBarriers(x,z,visit){
  for(const lot of hydePlots(x,z)){
    if(!lot)continue
    const {side,barriers}=lot
    for(const {from,to,front,back} of barriers){
      if(visit(side===1?from:-to,side===1?to:-from,front,back))return true
    }
  }
  return false
}

export function hydeFrontages(scene){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92})
  for(const block of blocks){
    const positions=[],colors=[],indices=[]
    const color=new T.Color()
    function quad(a,b,c,d,tint,shade=1){
      const start=positions.length/3
      positions.push(...a,...b,...c,...d)
      color.setHex(tint).multiplyScalar(shade)
      for(let i=0;i<4;i++)colors.push(color.r,color.g,color.b)
      indices.push(start,start+1,start+2,start,start+2,start+3)
    }
    const lots=[...hydePlots(-30,block),...hydePlots(30,block)].filter(Boolean)
    for(const {side,door,half,treads,wings,index} of lots){
      const stone=[0x8c8276,0x9d8c7a,0x797972,0x95918a,0x8e8075,0xa39b90][index]
      function section(from,to,front,back,top,tint,courses){
        const ring=(inset,y)=>[[from+inset,back-inset],[to-inset,back-inset],
          [to-inset,front+inset],[from+inset,front+inset]]
          .map(([u,v])=>[side*u,y(u,v),v])
        const low=ring(0,(u,v)=>height(side*u,v)-.10)
        const high=ring(0,top)
        const face=(a,b,c,d,tint,shade)=>side>0?quad(a,b,c,d,tint,shade):quad(b,a,d,c,tint,shade)
        const cap=courses ? ring(.035,(u,v)=>top(u,v)+.065) : high
        const bed=courses ? ring(.21,(u,v)=>top(u,v)+.025) : null
        if(!bed)face(...cap,tint,1.16)
        else{
          // A narrow coping encloses a recessed ground-cover bed. Break its
          // surface into small irregularly shaded patches without a new map.
          const [a,b,c,d]=bed
          const columns=Math.ceil((to-from)/.35), rows=Math.ceil((back-front)/.28)
          function at(i,j){
            const t=i/columns, v=j/rows
            return a.map((value,k)=>T.MathUtils.lerp(T.MathUtils.lerp(value,b[k],t),
              T.MathUtils.lerp(d[k],c[k],t),v))
          }
          for(let i=0;i<columns;i++)for(let j=0;j<rows;j++){
            const tint=[0x625f42,0x676848,0x6b6848,0x696047,0x716a4d,0x63664a][(i*7+j*13+i*j+index)%6]
            face(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),tint)
          }
        }
        for(let k=0;k<4;k++){
          const n=(k+1)%4
          if(bed){
            face(high[k],high[n],cap[n],cap[k],tint,1.20)
            face(cap[k],cap[n],bed[n],bed[k],tint,1.14)
          }
          const count=courses?Math.max(1,Math.ceil(Math.hypot(high[k][0]-high[n][0],high[k][2]-high[n][2])/.64)):1
          for(let j=0;j<count;j++){
            const lerp=(a,b,t)=>a.map((v,i)=>T.MathUtils.lerp(v,b[i],t))
            const a=lerp(low[k],low[n],j/count),b=lerp(low[k],low[n],(j+1)/count)
            const c=lerp(high[k],high[n],(j+1)/count),d=lerp(high[k],high[n],j/count)
            const shade=.82+.06*((j*7+k*3+index)%4)
            let lower=0
            for(const [upper,brightness] of courses ?
              [[.27,1],[.288,.62],[.57,.96],[.588,.64],[1,1.04]] : [[1,1]]){
              face(lerp(a,d,lower),lerp(b,c,lower),lerp(b,c,upper),lerp(a,d,upper),tint,shade*brightness)
              lower=upper
            }
          }
        }
      }
      for(const {from,to,top} of treads)section(from,to,door-half,door+half,()=>top,0xa99e92,false)
      for(const {from,to,front,back,top} of wings)section(from,to,front,back,top,stone,true)
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh=new T.Mesh(geometry,material)
    mesh.name='Hyde stoops and retaining walls'
    mesh.receiveShadow=true
    mesh.castShadow=true
    scene.add(mesh)
  }
}
