import {BufferGeometry,Color,Float32BufferAttribute,Uint16BufferAttribute} from 'three'
import {height} from './street-surface.js'
import {tile,tileOrigin} from './juniper-paint.js'

const plaster=[0x98a6a4,0xd8bd92,0xb88062,0x899ba4,0xe0cdab,0x9e6560]
const enamel=[0x294942,0x62372e,0x253444,0x453734]
const stone=0xcab99c,slate=0x383939,half=7.2,cut=1.68
const white=0xede0c3

// A block contains four corner lots. Rotate their uses between blocks but
// keep one shop per block, including the southeast corner of Hyde / Myrtle.
export function frontageLot(row,lot,sx,sz){
  const corner=(sx>0?1:0)+(sz>0?2:0)
  const shop=(row*3+lot+3)%4
  const garage=shop^(lot%2?2:3)
  const kind=shop===corner?'shop':garage===corner?'garage':'walkup'
  const id=lot*17+row*27+sx*3+sz*5+16
  const x=lot*60-90+sx*8.15,z=row*60+330+sz*8.15
  // A level floor over a steep lot. Raise it just enough that the high
  // sidewalk cannot bury a sill. Steps still meet the actual door grade.
  const ground=height(x,z)+.15
  const high=Math.max(...[-half,half].flatMap(a=>[-half,half].map(b=>height(x+a,z+b)+.15)))
  const y=Math.max(ground,high-.35)
  const floors=2+id%4
  const roofRise=kind==='walkup'?1.55+(id%3)*.23:0
  const eaves=floors*3.1
  const crown=kind==='walkup'?Math.max(roofRise,1.79):kind==='garage'?1.18:.21
  return {x,z,sx,sz,id,kind,y,floors,eaves,roofRise,width:2*half,shellHeight:eaves+crown,
    trade:(row+lot*3+1)%4}
}

// All surfaces face out with the first two vertices along the bottom.
// Split at material/normal seams, sharing indices within each quad.
function batch(){
  const position=[],color=[],uv=[],index=[],tint=new Color()
  function quad(a,b,c,d,paint,cell=-1,shade=1){
    const start=position.length/3
    position.push(...a,...b,...c)
    if(c!==d)position.push(...d)
    const origin=cell>=0?tileOrigin(cell):null
    tint.set(paint)
    for(let i=0;i<(c===d?3:4);i++){
      const light=Array.isArray(shade)?shade[i]:shade
      color.push(tint.r*light,tint.g*light,tint.b*light)
      if(cell<0)uv.push(0,0)
      else uv.push((origin[0]+(i===1||i===2?248:8))*64,
        (origin[1]+(i<2?(cell>=tile.sign?120:248):8))*64)
    }
    index.push(start,start+1,start+2)
    if(c!==d)index.push(start,start+2,start+3)
  }
  function finish(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(position,3))
    g.setAttribute('color',new Float32BufferAttribute(color,3))
    g.setAttribute('uv',new Uint16BufferAttribute(uv,2,true))
    g.setIndex(index)
    g.computeVertexNormals()
    return g
  }
  return {quad,finish}
}

// Horizontal coordinates are metres along a wall and out from its face.
// The short diagonal at the shop uses the same builder as the long walls.
function wall(a,b,base,trim){
  const width=Math.hypot(b[0]-a[0],b[2]-a[2])
  const dx=(b[0]-a[0])/width,dz=(b[2]-a[2])/width
  const p=(u,y,d=0)=>[a[0]+dx*u-dz*d,a[1]+y,a[2]+dz*u+dx*d]
  function panel(l,r,y,t,d,paint,cell=-1,shade=1,draw=base){
    draw(p(l,y,d),p(r,y,d),p(r,t,d),p(l,t,d),paint,cell,shade)
  }
  function ledge(l,r,y,t,back,d,paint,draw=trim){
    panel(l,r,y,t,d,paint,-1,[.7,.7,1,1],draw)
    draw(p(l,y,back),p(r,y,back),p(r,y,d),p(l,y,d),paint,-1,.42)
    draw(p(l,t,d),p(r,t,d),p(r,t,back),p(l,t,back),paint)
    for(const u of [l,r]){
      const [s,e]=u===l?[back,d]:[d,back]
      draw(p(u,y,s),p(u,y,e),p(u,t,e),p(u,t,s),paint,-1,.74)
    }
  }
  // The recess sits behind the outer frame but in front of the shell.
  // A backing panel keeps the trim outline when the near jambs drop out.
  function inset(u,y,w,h,depth,paint,cell,glass=slate){
    const l=u-w/2,r=u+w/2,t=y+h
    const face=depth+.145,well=depth+.024
    const ring=(x,d)=>[p(l-x,y-x,d),p(r+x,y-x,d),p(r+x,t+x,d),p(l-x,t+x,d)]
    const outside=ring(.102,depth)
    const lip=ring(0,face),rim=ring(.102,face),inside=ring(-.045,well)
    panel(l-.11,r+.11,y-.12,t+.12,depth+.009,paint,-1,.68)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      trim(rim[i],rim[j],lip[j],lip[i],paint)
      trim(lip[i],lip[j],inside[j],inside[i],paint,-1,i===0?.68:.21)
      trim(rim[j],rim[i],outside[i],outside[j],paint,-1,.62)
    }
    base(...inside,glass,cell)
    ledge(l-.16,r+.16,y-.16,y-.065,depth,depth+.235,paint)
    return inside
  }
  function grade(u,d=0){
    const [x,,z]=p(u,0,d)
    return height(x,z)+.15-a[1]
  }
  return {width,p,panel,ledge,inset,grade}
}

export function frontage(lot,display){
  const {x,y,z,sx,sz,id,kind,floors,trade}=lot
  const shop=kind==='shop',walkup=kind==='walkup'
  const paint=shop?[0xb26952,0x935949,0x98523d,0xb77757][trade]:plaster[id%6]
  const frame=walkup?white:stone,accent=enamel[trade]
  const h=lot.eaves
  const shell=batch(),detail=batch()
  const base=shell.quad,trim=detail.quad
  const point=(u,v)=>[x+u,y,z+v]
  const corner=point(sx*half,sz*half)
  const endX=shop?point(sx*half,sz*(half-cut)):corner
  const endZ=shop?point(sx*(half-cut),sz*half):corner
  // The horizontal axis runs left to right as seen from the street.
  function face(a,b,dir){
    return dir>0?wall(a,b,base,trim):wall(b,a,base,trim)
  }
  const front=face(point(-sx*half,sz*half),endZ,sx*sz)
  const side=face(point(sx*half,-sz*half),endX,-sx*sz)
  const diagonal=shop?face(endZ,endX,sx*sz):null
  const walls=diagonal?[front,side,diagonal]:[front,side]

  function windowCell(floor,n){
    const seed=Math.imul(1+id*173+floor*37+n*11+trade*53,0x9e3779b9)>>>0
    return (seed>>>30)+(seed%10<3?4:0)
  }
  function entrance(f,u){
    const low=f.grade(u,.56),step=walkup?.32:.12
    const t=low+step
    const lintel=Math.min(t+2.52,2.91)
    f.inset(u,t,1.56,lintel-t-.24,0,accent,tile.door)
    f.ledge(u-.97,u+.97,low-.31,t-.02,0,.39,stone,base)
    if(walkup)f.ledge(u-1.03,u+1.03,low-.33,low+.15,.39,.60,stone,base)
    for(const s of [-1,1]){
      const j=u+s*.95
      f.ledge(j-.09,j+.09,t,lintel-.1,0,.28,frame)
    }
    f.ledge(u-1.1,u+1.1,lintel-.13,lintel,0,.4,frame,base)
  }

  function upper(f,centers,n){
    for(const [i,u] of centers.entries()){
      const bay=walkup?i!==1:!shop&&i===1
      const d=bay?.36:0
      if(bay){
        // Canted cheeks rise continuously through the upper storeys.
        const l=u-1.32,r=u+1.32
        f.panel(l,r,3,h,d,paint,-1,[.64,.64,.91,.91])
        for(const s of [-1,1]){
          const a=u+s*1.85,b=u+s*1.32
          const cheek=face(f.p(a,3),f.p(b,3,d),-s)
          cheek.panel(0,cheek.width,0,h-3,0,paint)
          for(let k=1;k<floors;k++)cheek.panel(.08,cheek.width-.08,
            k*3.1-2.26,k*3.1-.46,.012,slate,windowCell(k,n+i))
        }
        for(const k of [3,h-.14])f.ledge(l-.12,r+.12,k,k+.17,0,.48,frame,base)
      }
      for(let k=1;k<floors;k++){
        const bottom=k*3.1+.69
        const glass=(id+k+i-1)%3?0x304651:0x3e5966
        f.inset(u,bottom,bay?2.1:1.67,1.89,d,frame,windowCell(k,n+i),glass)
        if(bay)for(const s of [-1,1]){
          f.panel(u+s*.52-.025,u+s*.52+.025,bottom,bottom+1.89,d+.064,frame,-1,1,trim)
        }
      }
    }
  }
  for(const [j,f] of walls.entries()){
    const w=f.width,short=f===diagonal
    const shift=shop&&!short?(j===0?sx*sz:-sx*sz)*cut/2:0
    const mid=w/2+shift
    const centers=short?[mid]:[mid-4.032,mid,mid+4.032]
    f.panel(0,w,-2.6,3.1,0,shop?accent:paint,-1,[.24,.24,.85,.85])
    for(let k=1;k<floors;k++){
      const bottom=k*3.1
      const spans=shop&&!short?4:1
      for(let n=0;n<spans;n++){
        f.panel(w*n/spans,w*(n+1)/spans,bottom,bottom+3.1,0,paint,
          shop?tile.brick:-1,[.94,.94,.58,.58])
      }
      if(k>1)f.ledge(0,w,bottom-.09,bottom+.045,0,.14,frame)
    }
    f.panel(0,w,-2.6,.48,.012,slate,-1,[.32,.32,.96,.96])
    f.ledge(0,w,2.94,3.1,0,.22,frame,base)
    f.ledge(0,w,h-.26,h+.13,0,.38,frame,base)
    f.ledge(0,w,h-.38,h-.26,0,.21,accent)
    f.ledge(0,w,h+.13,h+.21,0,.43,slate)
    if(shop){
      if(short)entrance(f,mid)
      else{
        for(const [i,u] of centers.entries()){
          const sill=Math.max(.4,f.grade(u)+.32)
          const pane=f.inset(u,sill,2.56,2.29-sill,0,accent,tile.display+(i+j)%3,i===1?0x425851:0x304651)
          display?.(j,i,pane)
          // A sloping canvas shade, with a folded edge below its ribs.
          const left=u-1.52,right=u+1.52
          trim(f.p(left,2.14,.61),f.p(right,2.14,.61),f.p(right,2.38,.23),f.p(left,2.38,.23),accent)
          f.panel(left,right,2.01,2.14,.61,accent,-1,.71,trim)
          f.panel(left,right,2.04,2.07,.62,stone,-1,.82,trim)
        }
        f.panel(mid-2.98,mid+2.98,2.4,3.08,.29,accent,tile.sign+trade)
        for(const u of [mid-2.02,mid+2.02])f.ledge(u-.15,u+.15,-1.1,2.96,0,.20,frame,base)
      }
      if(!short){
        f.ledge(0,w,2.34,3.1,0,.25,accent,base)
        f.ledge(0,w,2.3,2.38,0,.28,accent)
      }
    }else{
      if(f===front){
        entrance(f,mid)
        if(!walkup){
          const u=centers[0]
          const sill=f.grade(u)+.055
          f.inset(u,sill,3.6,Math.min(2.44,2.74-sill),0,accent,tile.garage)
        }
      }
      for(const [i,u] of centers.entries()){
        if(f===front&&(i===1||(!walkup&&i===0)))continue
        f.inset(u,.73,1.86,1.84,0,frame,windowCell(0,i+j*3),i===1?0x425851:0x304651)
      }
      for(const u of [.1,w-.1])f.ledge(u-.096,u+.096,-1,h,0,.12,frame)
    }
    upper(f,centers,j*3)
    if(!shop&&!walkup){
      for(const [r,b,k] of [[3.3,0,.46],[2.2,.46,.83],[1.31,.83,1.1]]){
        f.ledge(mid-r,mid+r,h+b,h+k,-.24,.12,paint,base)
        f.ledge(mid-r,mid+r,h+k,h+k+.08,-.27,.18,frame)
      }
    }
  }
  // Alley walls and roof extend all the way to the two finished returns.
  const a=point(-sx*half,-sz*half),b=point(sx*half,-sz*half),c=point(-sx*half,sz*half)
  const alleys=[face(a,b,-sx*sz),face(a,c,sx*sz)]
  for(const f of alleys){
    f.panel(0,f.width,-2.6,h,0,paint,-1,[.34,.34,.81,.81])
    for(let k=0;k<floors;k++)for(const u of [3,7,11]){
      f.panel(u-.73,u+.73,.82+k*3.1,2.51+k*3.1,.01,slate,windowCell(k,u))
    }
  }
  const m=[x,h+y,z]
  const rise=lot.roofRise
  for(const f of [...walls,...alleys]){
    // A clipped hip and paired pediments distinguish the walk-ups
    // down the length of Hyde, even before the fine trim appears.
    const l=f.p(0,h),r=f.p(f.width,h)
    if(!walkup){
      base(l,r,m,m,slate)
      continue
    }
    const a=f.p(1.72,h+rise,-1.72),b=f.p(f.width-1.72,h+rise,-1.72)
    const top=[x,h+y+rise,z]
    base(l,r,b,a,slate,-1,[.58,.58,1,1])
    base(a,b,top,top,slate)
    if(alleys.includes(f))continue
    for(const u of [half-4.032,half+4.032]){
      const peak=f.p(u,h+1.54,.38)
      base(f.p(u-1.56,h,.38),f.p(u+1.56,h,.38),peak,peak,paint)
      for(const s of [-1,1]){
        const eave=u+s*1.7
        const a=f.p(eave,h,.45),b=f.p(u,h+1.64,.45)
        const c=f.p(u,h+1.64,-1.88),d=f.p(eave,h,-1.88)
        if(s<0)base(a,b,c,d,slate)
        else base(b,a,d,c,slate)
        const left=s<0?a:b,right=s<0?b:a
        base(left,right,[right[0],right[1]+.15,right[2]],[left[0],left[1]+.15,left[2]],frame)
      }
      f.panel(u-.33,u+.33,h+.34,h+.9,.39,frame)
      for(let j=0;j<4;j++)f.panel(u-.26,u+.26,h+.4+.12*j,h+.47+.12*j,.41,accent,-1,1,trim)
    }
  }
  return {shell:shell.finish(),detail:detail.finish()}
}
