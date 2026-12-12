import * as T from 'three'
import {stone, shingles, scallops, carving, panel, boards, room, entry} from './victorianPaint.js'

// Local coordinates are in metres with +Z facing the street. Bays list the
// centre, width at the wall, width of the projecting face, and first floor.
export const houses = [
  {number:825, wall:'#55817d', trim:'#f3e3cb', accent:'#36565a', doorColor:'#782f21',
    rise:3.48, door:-2.77, bays:[[1.73,5.1,2.86,0]], gables:[[1.73,2.75,2.34]]},
  {number:850, wall:'#de8e71', trim:'#fbe5c8', accent:'#ac5943', doorColor:'#883729',
    rise:3.47, door:2.42, bays:[[-2.28,4.56,2.75,0]], gables:[[2.3,2.42,2.18]]},
  {number:821, wall:'#d5ae74', trim:'#fff0d7', accent:'#6b5c46', doorColor:'#345c50',
    rise:3.3, door:-.12, bays:[[-3.1,3.04,2.43,1],[3.1,3.04,2.43,1]], gables:[]},
  {number:858, wall:'#6585a0', trim:'#f3e6d1', accent:'#354c60', doorColor:'#283e50',
    rise:3.24, door:-2.52, bays:[[2.28,4.29,2.16,0],[-2.42,3.96,1.64,1]], gables:[[2.28,2.49,2.25]]},
  {number:839, wall:'#aa7670', trim:'#ffe9d5', accent:'#513f4a', doorColor:'#53424b',
    rise:3.58, door:2.76, bays:[[-2.12,3.8,1.7,1]], gables:[]},
  {number:854, wall:'#e7d6b9', trim:'#fff3d9', accent:'#b8a381', doorColor:'#446065',
    rise:3.76, door:2.62, bays:[[-2.42,4.29,1.94,1],[2.42,4.29,1.94,1]], gables:[[0,4.79,2.68]]}
]

const white='#ffffff', iron='#383437', slate='#676773', oak='#e3c88d'
const w=4.99, back=-5.03, front=3.46, bay=4.86, base=1.12
const siding=(span,offset=0)=>[16+offset,8,Math.min(1880,span*176),490]
const leftReturn=[.34,.86,.86,.34],rightReturn=[.86,.34,.34,.86]
const soffit=[.24,.24,.62,.62],cap=[1,1,.61,.61]

function geometry() {
  const pos=[],rgb=[],uv=[],idx=[],color=new T.Color()
  function quad(a,b,c,d,tint,tile=boards,value=1) {
    const start=pos.length/3
    pos.push(...a,...b,...c,...d)
    idx.push(start,start+1,start+2,start,start+2,start+3)
    color.set(tint)
    for(let i=0;i<4;i++) {
      const ao=Array.isArray(value)?value[i]:value
      rgb.push(color.r*ao,color.g*ao,color.b*ao)
    }
    const [x,y,width,height]=tile
    const l=x/2048,r=(x+width)/2048,t=1-y/2048,bottom=1-(y+height)/2048
    if(tile===boards && Math.abs(a[1]-d[1])>Math.hypot(b[0]-a[0],b[2]-a[2])) {
      uv.push(l,t,l,bottom,r,bottom,r,t)
    } else uv.push(l,bottom,r,bottom,r,t,l,t)
  }
  function triangle(a,b,c,tint,tile) {
    const start=pos.length/3
    pos.push(...a,...b,...c)
    idx.push(start,start+1,start+2)
    color.set(tint)
    for(let i=0;i<3;i++) rgb.push(color.r,color.g,color.b)
    const [x,y,width,height]=tile, bottom=1-(y+height)/2048
    uv.push(x/2048,bottom,(x+width)/2048,bottom,(x+width/2)/2048,1-y/2048)
  }
  function build() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.setIndex(idx)
    g.computeVertexNormals()
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
  return {quad,triangle,build}
}

export function victorian(index,material) {
  const {wall,trim,accent,rise,door,bays,gables}=houses[index]
  const shell=geometry(), close=geometry()
  const roof=base+3*rise
  let serial=index*103+419
  // Vary rooms independently of the plot sequence. Keep lit rooms sparse
  // at golden hour, with complementary curtain types on facing windows.
  function nextRoom() {
    serial=(Math.imul(serial,1664525)+1013904223)>>>0
    const variant=serial>>>27
    return variant>=30?variant-24:variant%6
  }

  // Every bay facet and return has its own local wall coordinates. Positive
  // depth extends towards the viewer. This keeps reveals square at corners.
  function plane(x,z,X,Z) {
    const length=Math.hypot(X-x,Z-z), dx=(X-x)/length, dz=(Z-z)/length
    const p=(u,v,d)=>[x+dx*u-dz*d,v,z+dz*u+dx*d]
    function sheet(g,l,b,r,t,d,tint,tile,shade) {
      g.quad(p(l,b,d),p(r,b,d),p(r,t,d),p(l,t,d),tint,tile,shade)
    }
    function beam(g,l,b,r,t,d,tint,depth=0,tile=boards,closed=false,openEnds=false) {
      sheet(g,l,b,r,t,d,tint,tile)
      g.quad(p(l,b,depth),p(l,b,d),p(l,t,d),p(l,t,depth),tint,boards,leftReturn)
      g.quad(p(r,b,d),p(r,b,depth),p(r,t,depth),p(r,t,d),tint,boards,rightReturn)
      if(openEnds) return
      g.quad(p(l,t,d),p(r,t,d),p(r,t,depth),p(l,t,depth),tint,boards,cap)
      g.quad(p(l,b,depth),p(r,b,depth),p(r,b,d),p(l,b,d),tint,boards,soffit)
      if(closed) sheet(g,r,b,l,t,depth,tint)
    }
    function sash(u,y,width,h,ornate=false) {
      const l=u-width/2,r=u+width/2,top=y+h
      const variant=nextRoom()
      // Coarse casing, pane and sill remain visible across the intersection.
      sheet(shell,l-.12,y-.1,r+.12,top+.13,.021,trim,boards,[.82,.82,.64,.64])
      sheet(shell,l,y,r,top,.042,white,room(variant))
      sheet(shell,l-.16,y-.12,r+.16,y-.04,.075,trim)
      for(const s of [-1,1]) {
        const k=u+s*(width/2+.058)
        // Jamb ends disappear inside the lintel and sill. Spend those
        // triangles on a recessed glazing bead and the narrow lift rail.
        beam(close,k-.057,y-.04,k+.057,top+.07,.18,trim,.016,boards,false,true)
        sheet(close,k-.018,y,k+.018,top,.188,ornate?accent:trim,boards,.88)
        const seal=k-s*.078
        sheet(close,seal-.023,y,seal+.023,top,.081,accent,boards,.68)
      }
      beam(close,l-.155,y-.104,r+.155,y+.017,.239,trim,.016)
      beam(close,l-.148,top,r+.148,top+.111,.194,trim,.016)
      const rail=y+h*.55
      beam(close,l,rail-.024,r,rail+.029,.105,trim,.042)
      if(ornate) {
        sheet(close,l,rail-.05,r,rail-.024,.091,accent,boards,.6)
        beam(close,l-.166,top+.111,r+.166,top+.165,.247,trim,.017)
        sheet(close,l-.086,top+.019,r+.086,top+.053,.201,accent)
      }
      if(width>1.35 || index===2) {
        sheet(shell,u-.024,y,u+.024,top,.057,trim)
        beam(close,u-.024,y,u+.024,top,.119,trim,.049,boards,false,true)
      }
    }
    return {sheet,beam,sash,length,point:p}
  }
  const face=plane(0,front,1,front)
  const {beam,sheet,sash}=face

  // Trailing geraniums on the sage corner and rose walk-up. Keep the leaves
  // and blossoms in the trim batch so a flower box costs no additional draw.
  function windowBox(surface,u,y) {
    const p=surface.point
    surface.beam(close,u-.707,y-.31,u+.707,y-.04,.38,accent,.065,panel)
    surface.beam(close,u-.749,y-.092,u+.749,y+.007,.407,trim)
    let seed=492
    const rand=()=>(seed=Math.imul(seed,48271)>>>0)/4294967296
    for(let i=0;i<76;i++) {
      const a=i*2.4,s=Math.sin(a),c=Math.cos(a)
      const x=u+(rand()-.5)*1.46
      const d=.176+rand()*.292
      const h=y+.04+rand()*.19-Math.max(0,d-.358)*3.6
      const size=.088+rand()*.057
      const leaf=(dx,dy,dz)=>p(x+(dx*c-dy*s)*size,h+(dy*c+dx*s)*size,d+dz*size)
      const col=['#536322','#36502d','#334523','#70833a'][i%4]
      close.quad(leaf(-.94,0,0),leaf(0,-.81,.4),leaf(1.04,0,.47),leaf(0,.83,.4),col)
      if(i%3===0) {
        const tint=i%2?'#e54e78':'#9b2944'
        close.quad(leaf(-.44,.07,.83),leaf(.04,-.47,.85),leaf(.53,0,.89),leaf(0,.56,.81),tint)
      }
    }
  }

  function foundation(surface,l,r) {
    surface.sheet(shell,l,-5,r,base,0,white,stone)
    surface.sheet(shell,l,base-.2,r,base,.02,trim)
    surface.beam(close,l,base-.15,r,base,.144,trim)
    surface.beam(close,l,base-.21,r,base-.15,.09,accent)
  }
  // Retaining walls carry the level floor all the way around the footprint.
  // The vents and basement lights become visible on the downhill return.
  const right=plane(w,front,w,back)
  for(const side of [right,plane(-w,back,-w,front),plane(w,back,-w,back)]) {
    const span=side.length
    foundation(side,0,span)
    for(const u of [1.73,span-1.65]) {
      side.sheet(shell,u-.75,base-1.8,u+.75,base-.42,.031,accent)
      side.sheet(shell,u-.64,base-1.72,u+.64,base-.51,.049,'#a6a8a9',room(0))
      for(let i=-3;i<=3;i++) side.beam(close,u+.178*i-.013,base-1.75,u+.178*i+.013,base-.5,.126,iron)
      side.beam(close,u-.79,base-1.83,u+.79,base-1.74,.164,trim)
    }
    for(let level=0;level<3;level++) {
      const y=base+level*rise
      side.sheet(shell,0,y,span,y+rise,0,wall,siding(span,117*level),[.94,.94,.83,.83])
      const places=index%2===0?[.17,.48,.79]:[.23,.57,.755]
      for(const fraction of places) side.sash(fraction*span,y+.89,1.03,rise*.54)
      if(side===right && index===0 && level===0) windowBox(side,span*places[0],y+.8)
    }
    for(const u of [.026,span-.195]) side.beam(close,u,base,u+.17,roof,.1,trim)
    // Sewer stack, collars and downspout straps.
    const pipe=span-.59
    side.beam(close,pipe-.056,-2.8,pipe+.056,roof,.14,accent)
    for(let k=0;k<=6;k++) side.beam(close,pipe-.08,base+k*rise*.46,pipe+.08,base+k*rise*.46+.062,.158,iron)
    side.beam(close,-.057,roof-.38,span+.057,roof-.23,.21,trim)
    side.beam(close,-.057,roof-.24,span+.057,roof,.126,accent)
  }

  foundation(face,-w,w)
  for(let level=0;level<3;level++) {
    const y=base+level*rise
    sheet(shell,-w,y,w,y+rise,0,wall,siding(2*w,level*96),[1,1,.86,.86])
    // Floor bands at the wall continue onto the facets of each projection.
    if(level>0) beam(shell,-w,y-.12,w,y+.05,.17,trim)
    for(const [cx,width,outer,first] of bays) {
      if(level<first) continue
      const a=cx-width/2, b=cx-outer/2, c=cx+outer/2, d=cx+width/2
      const facets=[plane(a,front,b,bay),plane(b,bay,c,bay),plane(c,bay,d,front)]
      if(level===0) {
        for(const f of facets) foundation(f,0,f.length)
        facets[1].sheet(shell,.17,base-1.11,outer-.17,base-.26,.034,accent,panel,.76)
      }
      if(level===first && first>0) {
        shell.quad([a,y-.12,front],[d,y-.12,front],[c,y-.12,bay],[b,y-.12,bay],accent,boards,.54)
        for(const x of [b+.24,c-.24]) {
          beam(close,x-.105,y-.59,x+.105,y-.15,1.07,accent)
          beam(close,x-.145,y-.37,x+.145,y-.14,1.29,trim)
        }
      }
      for(const f of facets) {
        const span=f.length
        f.sheet(shell,0,y,span,y+rise,0,wall,siding(span,level*94),[1,1,.81,.81])
        f.sheet(shell,0,y+.105,span,y+.683,.021,index===5?trim:wall,panel)
        f.sheet(shell,0,y+rise-.515,span,y+rise-.13,.023,trim,carving)
        // At a mitred corner the mouldings overlap slightly at their tips.
        f.beam(shell,-.05,y-.128,span+.05,y+.051,.18,trim)
        f.beam(close,-.047,y+.051,span+.047,y+.11,.122,accent)
        f.beam(close,-.056,y+.664,span+.056,y+.733,.19,trim)
        f.beam(close,-.064,y+rise-.203,span+.064,y+rise-.139,.212,accent)
        if(span>2.35) {
          for(const off of [.25,.75]) f.sash(span*off,y+.813,span/2-.34,rise-1.46,true)
        } else f.sash(span/2,y+.813,span-.43,rise-1.46,true)
      }
      for(const x of [b,c]) {
        beam(close,x-.092,y+.09,x+.092,y+rise-.207,1.52,trim,1.28)
        beam(close,x-.136,y+.11,x+.136,y+.305,1.558,accent,1.23)
        beam(close,x-.141,y+rise-.482,x+.141,y+rise-.258,1.573,trim,1.26,carving)
      }
    }
    // Flat sections between the projecting bays and above each portico.
    const intervals=bays.filter(v=>v[3]<=level).map(([cx,width])=>[cx-width/2,cx+width/2])
    if(!level) intervals.push([door-1.59,door+1.59])
    intervals.sort((a,b)=>a[0]-b[0])
    let edge=-w
    for(const [a,b] of [...intervals,[w,w]]) {
      const span=a-edge
      if(span>1.65) {
        const count=span>5.5?3:span>3.24?2:1
        for(let k=0;k<count;k++) {
          const u=edge+span*(k+.5)/count
          sash(u,y+.763,Math.min(1.28,span/count-.65),rise*.57,true)
          if(index===4 && level===1) windowBox(face,u,y+.65)
        }
      }
      edge=b
    }
  }
  for(const x of [-w+.1,w-.1]) beam(shell,x-.101,base,x+.101,roof,.119,trim)

  // Deep-set paired doors with transom, brass hardware, turned columns,
  // stone treads and handrails running parallel with the fall of the stairs.
  sheet(shell,door-1.25,base,door+1.25,base+2.99,.035,'#51433b')
  sheet(shell,door-.838,base,door+.838,base+2.872,.06,white,entry(index))
  beam(shell,door-1.43,base+2.92,door+1.43,base+3.07,.867,trim)
  beam(close,door-1.54,base+3.071,door+1.54,base+3.181,.94,trim)
  sheet(close,door-1.28,base+2.936,door+1.28,base+3.053,.88,accent,carving)
  const stonework=index===5?'#c1b39e':'#aea398'
  for(let i=0;i<7;i++) {
    const top=base-.16*i,d=.606+.247*i
    beam(shell,door-1.079,-.95,door+1.079,top,d,stonework,i?d-.25:0,stone)
    beam(close,door-1.104,top-.056,door+1.104,top+.009,d+.033,trim,d-.08)
  }
  for(const s of [-1,1]) {
    const x=door+s*1.071
    beam(close,door+s*.098-.024,base+.96,door+s*.098+.024,base+1.25,.141,oak)
    beam(close,x-.141,base,x+.141,base+2.96,.74,trim,.32,boards,true)
    beam(close,x-.195,base,x+.195,base+.64,.785,accent,.26,panel,true)
    beam(close,x-.22,base+.64,x+.22,base+.75,.819,trim,.26,boards,true)
    beam(close,x-.212,base+2.683,x+.212,base+2.931,.82,trim,.25,carving,true)
    const lamp=x+s*.549
    beam(close,lamp-.109,base+1.67,lamp+.109,base+2.163,.28,iron)
    beam(close,lamp-.091,base+1.74,lamp+.091,base+2.091,.352,'#ffdfa0')
    beam(close,lamp-.154,base+2.09,lamp+.154,base+2.17,.391,iron)
    for(let i=0;i<13;i++){
      const y=base-.08*i,d=.64+i*.124
      beam(close,x-.022,y-.24,x+.022,y+.929,d,iron,d-.046,boards,true)
    }
    // A continuous sloped handrail with both outward faces.
    for(const dir of [-1,1]) {
      const side=x+dir*.038
      const a=[side,base+.855,4.073], b=[side,base-.142,5.588]
      const p=dir===1?b:a,q=dir===1?a:b
      close.quad(p,q,[q[0],q[1]+.085,q[2]],[p[0],p[1]+.085,p[2]],iron)
    }
    close.quad([x-.038,base-.057,5.588],[x+.038,base-.057,5.588],
      [x+.038,base+.94,4.073],[x-.038,base+.94,4.073],iron)
    beam(close,x-.085,-.46,x+.085,1.116,2.084,iron,1.924,boards,true)
    beam(close,x-.11,1.116,x+.11,1.184,2.11,oak,1.891,boards,true)
  }

  // Cornice and frieze sit on individually modelled paired brackets.
  const eave=5.285
  beam(shell,-w-.09,roof-.105,w+.09,roof+.14,eave-front,trim,back-front,boards,true)
  beam(shell,-w-.032,roof+.14,w+.032,roof+.248,eave-front-.089,accent,back-front+.05,boards,true)
  beam(shell,-w-.115,roof+.248,w+.115,roof+.344,eave-front+.034,trim,back-front-.014,boards,true)
  shell.quad([-w,roof+.351,eave],[w,roof+.351,eave],[w,roof+.351,back],[-w,roof+.351,back],slate,shingles)
  for(let i=0;i<=14;i++) {
    const x=-4.79+9.58*i/14
    beam(close,x-.067,roof-.367,x+.067,roof-.105,1.699,trim)
    beam(close,x-.111,roof-.192,x+.111,roof-.106,1.76,trim)
  }
  for(const [cx,half,h] of gables) {
    const y=roof+.35,ridge=y+h,l=cx-half,r=cx+half
    const z=5.119,end=index===5?back: -1.27
    // A closed pitched roof with an ornamented tympanum on the street end.
    shell.triangle([l,y,z],[r,y,z],[cx,ridge,z],wall,index===5?siding(half*2):scallops)
    shell.triangle([r,y,end],[l,y,end],[cx,ridge,end],wall,siding(half*2))
    for(const [a,b,c,d] of [[l,y,cx,ridge],[cx,ridge,r,y]]) {
      shell.quad([a,b,z+.147],[c,d,z+.147],[c,d,end],[a,b,end],'#a5a9b0',shingles)
      shell.quad([a,b,z+.143],[c,d,z+.143],[c,d+.146,z+.143],[a,b+.146,z+.143],trim)
      close.quad([a,b-.124,z+.071],[c,d-.124,z+.071],[c,d,z+.071],[a,b,z+.071],accent)
      close.quad([a,b,z],[c,d,z],[c,d,z+.142],[a,b,z+.142],trim,boards,.51)
      close.quad([a,b+.146,z+.144],[c,d+.146,z+.144],[c,d+.146,end],[a,b+.146,end],slate,shingles)
    }
    const cy=y+h*.384
    if(index===5) {
      for(const [radius,depth,col] of [[.539,1.725,trim],[.427,1.739,accent],[.36,1.755,iron]]) {
        const pt=a=>[cx+radius*Math.cos(a),cy+radius*Math.sin(a),front+depth]
        for(let i=0;i<10;i++) {
          const a=i*Math.PI/5
          shell.quad([cx,cy,front+depth],pt(a),pt(a+Math.PI/10),pt(a+Math.PI/5),col)
        }
      }
      sheet(shell,cx-.024,cy-.36,cx+.024,cy+.36,1.764,trim)
      sheet(shell,cx-.36,cy-.022,cx+.36,cy+.022,1.766,trim)
    } else {
      beam(shell,cx-.37,cy-.39,cx+.37,cy+.39,1.754,trim,1.656)
      sheet(shell,cx-.277,cy-.295,cx+.277,cy+.295,1.762,iron)
      for(let n=-3;n<=3;n++) beam(close,cx-.275,cy+n*.071,cx+.275,cy+n*.071+.035,1.79,accent,1.764)
      beam(shell,cx-.065,ridge-.21,cx+.065,ridge+.36,1.823,trim,1.612,boards,true)
    }
  }
  const chimney=index%2?-3.52:3.53,top=roof+2.4+(index%3)*.357
  beam(shell,chimney-.364,roof+.351,chimney+.364,top,-4.76,'#af644e',-5.631,stone,true)
  beam(shell,chimney-.452,top,chimney+.452,top+.16,-4.67,'#944939',-5.72,stone,true)
  beam(close,chimney-.421,top-.292,chimney+.421,top-.184,-4.698,'#ad6653',-5.698,stone,true)
  for(const x of [chimney-.19,chimney+.19]) beam(close,x-.119,top+.16,x+.119,top+.372,-4.981,iron,-5.2,boards,true)

  return {mesh:shell.build(),detail:close.build(),material}
}

// Soft occlusion under street-facing walls, stoops and ground-floor bays.
// Following the height sampler at short intervals keeps the shadow on the
// pavement across grade changes. One shared draw, no shadow-map pass.
export function contactShadows(batches,height) {
  const pos=[],colors=[],indices=[]
  for(const {index,shop,downtown,items} of batches) {
    if(shop||downtown) continue
    const {door,bays}=houses[index]
    for(const matrix of items) {
      const m=matrix.elements
      function strip(x,z,X,Z,radius=1.16) {
        const dx=X-x,dz=Z-z, length=Math.hypot(dx,dz)
        const segments=Math.ceil(length)
        for(let i=0;i<=segments;i++) {
          for(const [depth,alpha] of [[-.11,.58],[radius*.32,.18],[radius,0]]) {
            const u=x+dx*i/segments-depth*dz/length,v=z+dz*i/segments+depth*dx/length
            const px=m[12]+m[0]*u+m[8]*v,pz=m[14]+m[2]*u+m[10]*v
            const k=pos.length/3
            pos.push(px,height(px,pz)+.157,pz)
            colors.push(.017,.011,.023,alpha)
            if(i && depth>0) indices.push(k-4,k-3,k-1,k-1,k-3,k)
          }
        }
      }
      strip(-w,front,w,front,1.57)
      strip(door-1.13,5.55,door+1.13,5.55,.77)
      strip(door-1.13,front,door-1.13,5.55,.73)
      strip(door+1.13,5.55,door+1.13,front,.73)
      for(const [cx,width,outer,first] of bays) if(!first) {
        strip(cx-width/2,front,cx-outer/2,bay)
        strip(cx-outer/2,bay,cx+outer/2,bay)
        strip(cx+outer/2,bay,cx+width/2,front)
      }
      // Only the outside return of a corner plot is visible from the street.
      const dx=m[12]-(Math.floor(m[12]/60)*60+30)
      const dz=m[14]-(Math.floor(m[14]/60)*60+30)
      const side=dx*m[0]+dz*m[2]
      if(side>1) strip(w,front,w,back)
      if(side<-1) strip(-w,back,-w,front)
    }
  }
  if(!pos.length) return
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  g.setIndex(indices)
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})
  const shadows=new T.Mesh(g,mat)
  shadows.name='Building contact shadows'
  shadows.renderOrder=-1
  return shadows
}
