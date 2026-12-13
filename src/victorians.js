import * as T from 'three'
import {stone, shingles, scallops, carving, panel, boards, room, entry, spray} from './victorianPaint.js'

// Local coordinates are in metres with +Z facing the street. Bays list the
// centre, width at the wall, width of the projecting face, and first floor.
export const houses = [
  {number:825, wall:'#447376', trim:'#f9edcd', accent:'#672f36', doorColor:'#782f21',
    rise:3.48, door:-2.77, bays:[[1.73,5.1,2.86,0]], gables:[[1.73,2.75,2.34]]},
  {number:850, wall:'#da8766', trim:'#ffebc3', accent:'#26575b', doorColor:'#7d3024',
    rise:3.47, door:2.42, bays:[[-2.28,4.56,2.75,0]], gables:[[2.3,2.42,2.18]]},
  {number:821, wall:'#c7ab84', trim:'#fff0df', accent:'#6b5c46', doorColor:'#345c50',
    rise:3.3, door:-.12, bays:[[-3.1,3.04,2.43,1],[3.1,3.04,2.43,1]], gables:[]},
  {number:858, wall:'#728697', trim:'#f3eadc', accent:'#354c60', doorColor:'#283e50',
    rise:3.24, door:-2.52, bays:[[2.28,4.29,2.16,0],[-2.42,3.96,1.64,1]], gables:[[2.28,2.49,2.25]]},
  {number:839, wall:'#aa8178', trim:'#ffecdb', accent:'#513f4a', doorColor:'#53424b',
    rise:3.58, door:2.76, bays:[[-2.12,3.8,1.7,1]], gables:[]},
  {number:854, wall:'#eadabc', trim:'#fff6e7', accent:'#4a6973', doorColor:'#425962',
    rise:3.76, door:2.62, bays:[[-2.42,4.29,1.94,1],[2.42,4.29,1.94,1]], gables:[[0,4.79,2.68]]}
]

// Each elevation keeps a consistent window vocabulary. Parlours, bedrooms
// and service rooms differ in how much privacy they need.
const elevations = [
  {returns:[.17,.48,.79], sill:.81, light:1.06, rooms:[3,4,0], dress:'carved'},
  {returns:[.21,.55,.79], sill:.72, light:1.02, rooms:[1,2,5], dress:'carved'},
  {returns:[.24,.69], sill:.89, light:1.25, rooms:[2,4,5], dress:'pediment'},
  {returns:[.16,.45,.78], sill:.77, light:.92, rooms:[0,3,4], dress:'carved'},
  {returns:[.25,.76], sill:.91, light:1.14, rooms:[1,5,4], dress:'plain'},
  {returns:[.18,.55,.81], sill:.95, light:1.11, rooms:[3,2,0], dress:'pediment'}
]

const white='#ffffff', iron='#2c2b2d', slate='#666873', oak='#dbb878'
const w=4.99, back=-5.03, front=3.46, bay=4.86, base=1.12
const siding=(span,offset=0)=>[16+offset,8,Math.min(1880,span*176),490]
const leftReturn=[.23,.81,.81,.23],rightReturn=[.81,.23,.23,.81]
const soffit=[.19,.19,.56,.56],cap=[1,1,.49,.49]

function geometry() {
  const pos=[],rgb=[],uv=[],idx=[],rooms=[],color=new T.Color()
  function quad(a,b,c,d,tint,tile=boards,value=1,roomKey=0) {
    const start=pos.length/3
    pos.push(...a,...b,...c,...d)
    idx.push(start,start+1,start+2,start,start+2,start+3)
    color.set(tint)
    for(let i=0;i<4;i++) {
      rooms.push(roomKey)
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
    for(let i=0;i<3;i++) {
      rgb.push(color.r,color.g,color.b)
      rooms.push(0)
    }
    const [x,y,width,height]=tile, bottom=1-(y+height)/2048
    uv.push(x/2048,bottom,(x+width)/2048,bottom,(x+width/2)/2048,1-y/2048)
  }
  function build() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.setAttribute('houseRoom',new T.Uint8BufferAttribute(rooms,1))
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
  const elevation=elevations[index]
  const {returns,sill,light,rooms,dress}=elevation
  const gilt=['#e6ad53','#f2be66','#ca994e','#c08a56','#ecbf88','#b58742'][index]
  const carved=dress==='carved'
  // A room identifier belongs to the glazing quad, so it stays constant
  // across the sill, lintel and angled lights of the same bay.
  function glazing(level,slot,variant) {
    return {variant,key:1+level*32+slot}
  }

  // Every bay facet and return has its own local wall coordinates. Positive
  // depth extends towards the viewer. This keeps reveals square at corners.
  function plane(x,z,X,Z) {
    const length=Math.hypot(X-x,Z-z), dx=(X-x)/length, dz=(Z-z)/length
    const p=(u,v,d)=>[x+dx*u-dz*d,v,z+dz*u+dx*d]
    function sheet(g,l,b,r,t,d,tint,tile,shade,roomKey) {
      g.quad(p(l,b,d),p(r,b,d),p(r,t,d),p(l,t,d),tint,tile,shade,roomKey)
    }
    function beam(g,l,b,r,t,d,tint,depth=0,tile=boards,closed=false,openEnds=false) {
      // Taper the bounced light under horizontal mouldings. Long jambs
      // are occluded by the projecting sill and lintel at either end.
      const shade=t-b>1.4 && r-l<.32 ? [.94,.94,.77,.77]
        : r-l>.46 && t-b<.22 ? [.63,.63,1.13,1.13] : 1
      sheet(g,l,b,r,t,d,tint,tile,shade)
      g.quad(p(l,b,depth),p(l,b,d),p(l,t,d),p(l,t,depth),tint,boards,leftReturn)
      g.quad(p(r,b,d),p(r,b,depth),p(r,t,depth),p(r,t,d),tint,boards,rightReturn)
      if(openEnds) return
      g.quad(p(l,t,d),p(r,t,d),p(r,t,depth),p(l,t,depth),tint,boards,cap)
      g.quad(p(l,b,depth),p(r,b,depth),p(r,b,d),p(l,b,d),tint,boards,soffit)
      if(closed) sheet(g,r,b,l,t,depth,tint)
    }
    function sash(u,y,width,h,ornate,interior,stillLife=0) {
      const l=u-width/2,r=u+width/2,top=y+h
      const carvedSash=ornate && carved
      const pediment=ornate && dress==='pediment'
      // Coarse casing, pane and sill remain visible across the intersection.
      sheet(shell,l-.12,y-.1,r+.12,top+.13,.021,trim,boards,[.82,.82,.64,.64])
      // Adjacent lights in one room share their curtains and night lighting,
      // but different sheets of glass let through different amounts of light.
      const [x,,z]=p(u,y,0)
      const clarity=.85+.15*Math.sin(2.1*x+3.4*z+2.56*y)
      // First-floor keys fit in five bits. On these panes the high bit
      // marks leaded glass, bits 5 and 6 select a single sill arrangement.
      // The low bits still identify the room around the whole bay.
      // On the broad bays only the front lights carry stained glass. The
      // narrow bay at 858 wraps its band around the cants instead. Side
      // walls get one small leaded light above a potted plant.
      const fan=carved && y<base+rise &&
        (stillLife===1 || (interior.key<=2 && (index===3 || dx>.99)))
      sheet(shell,l,y,r,top,.042,white,room(interior.variant),clarity,interior.key+(fan?128+32*stillLife:0))
      if(fan){
        const rail=y+.775*h
        sheet(shell,l,rail-.031,r,rail+.028,.116,accent)
        sheet(close,l,rail-.016,r,rail+.009,.121,gilt)
      }
      sheet(shell,l-.16,y-.12,r+.16,y-.04,.075,trim)
      // A narrow band of reflected shade below each projecting stool.
      // On the bays the apron is proud of the siding, so keep the
      // shadow behind its moulded top rail.
      if(!ornate) sheet(close,l-.129,y-.245,r+.129,y-.114,.009,wall,boards,[.98,.98,.25,.25])
      for(const s of [-1,1]) {
        const k=u+s*(width/2+.058)
        // Jamb ends disappear inside the lintel and sill. Spend those
        // triangles on a recessed glazing bead and the narrow lift rail.
        beam(close,k-.057,y-.04,k+.057,top+.07,.18,trim,.016,boards,false,true)
        sheet(close,k-.018,y,k+.018,top,.188,ornate?accent:trim,boards,[.72,1.14,.95,.62])
        const seal=k-s*.078
        sheet(close,seal-.023,y,seal+.023,top,.081,accent,boards,.68)
      }
      beam(close,l-.155,y-.104,r+.155,y+.017,.239,trim,.016)
      beam(close,l-.148,top,r+.148,top+.111,.194,trim,.016)
      const rail=y+h*.55
      beam(close,l,rail-.024,r,rail+.029,.105,trim,.042)
      if(carvedSash || pediment) {
        // A separate bevel below the sill catches reflected light, with a
        // narrow drip groove between the lower cap and the apron.
        close.quad(p(l-.105,y-.154,.108),p(r+.105,y-.154,.108),
          p(r+.141,y-.104,.224),p(l-.141,y-.104,.224),trim,boards,[.41,.41,.84,.84])
        sheet(close,l,rail-.05,r,rail-.024,.091,accent,boards,.6)
        beam(close,l-.166,top+.111,r+.166,top+.165,.247,trim,.017)
        sheet(close,l-.086,top+.019,r+.086,top+.053,.201,accent)
        if(pediment) close.triangle(p(l-.16,top+.16,.231),p(r+.16,top+.16,.231),
          p(u,top+.325,.231),trim,boards)
        if(carvedSash)for(const k of [l+.045,r-.045]){
          // The haunch is a sloping wedge beneath the lip of the cornice.
          close.quad(p(k-.058,top-.108,.185),p(k+.058,top-.108,.185),
            p(k+.081,top+.102,.242),p(k-.081,top+.102,.242),trim,carving,[.57,.57,1,1])
        }
      }
      // Broad single lights on the cream house, narrow pairs on the ochre one.
      if((width>1.35 && index!==5) || index===2) {
        sheet(shell,u-.024,y,u+.024,top,.057,trim)
        beam(close,u-.024,y,u+.024,top,.119,trim,.049,boards,false,true)
      }
    }
    return {sheet,beam,sash,length,point:p}
  }
  const face=plane(0,front,1,front)
  const {beam,sheet,sash}=face

  // Several intersecting crowns form a continuous mound. Opposing yaw
  // angles keep the flowers visible on the oblique walk past the corner.
  function planter(surface,u,y,width,depth,bloom) {
    const p=surface.point
    const count=Math.ceil(width/.42)
    for(let i=0;i<count;i++) {
      const x=u+width*((i+.5)/count-.5),dir=i%2?1:-1
      const lift=.09*Math.sin(i*4.15+u)
      const h=.28+.16*Math.abs(Math.cos(x*4))
      for(const [tile,z,lo,hi,half,yaw] of [
        [0,depth-.14,-.14,.58,.409,-dir*.153],
        [3,depth+.046,-h,.159,.317,dir*.059],
        [bloom,depth+.055,-.157,.634,.419,dir*.118]
      ]) {
        const bottom=y+lo+lift,top=y+hi+lift
        close.quad(p(x-half,bottom,z-yaw),p(x+half,bottom,z+yaw),
          p(x+half-.041,top,z+yaw-.08),p(x-half+.041,top,z-yaw-.08),white,spray(tile),[.69,.80,1,1])
      }
    }
  }

  function windowBox(surface,u,y,width=1.48,bloom=2) {
    const l=u-width/2,r=u+width/2
    surface.beam(close,l,y-.342,r,y-.04,.382,accent,.02,panel)
    surface.beam(close,l-.042,y-.097,r+.042,y+.007,.409,trim)
    for(const x of [l+.165,r-.165]) {
      surface.beam(close,x-.041,y-.47,x+.041,y-.309,.324,iron)
      surface.beam(close,x-.026,y-.36,x+.026,y+.012,.395,iron,.375)
    }
    planter(surface,u,y,width,.391,bloom)
  }

  // Tapered terracotta with a rolled lip perched on a low masonry stair
  // cheek. Carry each plinth below the datum to follow the sidewalk grade.
  function porchPot(s,step) {
    const cx=door+s*1.58,cz=front+1.608-step*.39
    const y=.19+step*.244
    beam(close,cx-.302,-.866,cx+.302,y,cz-front+.301,'#b29d89',cz-front-.302,stone,true)
    beam(close,cx-.342,y,cx+.342,y+.052,cz-front+.335,trim,cz-front-.335,boards,true)
    const point=(r,h,i)=>[cx+Math.cos(i*Math.PI/4)*r,y+h,cz+Math.sin(i*Math.PI/4)*r]
    const clay=index===5?'#ad7652':'#c88158'
    for(let i=0;i<8;i++) {
      for(const [r,a,R,b,col] of [[.19,.053,.276,.463,clay],[.317,.456,.312,.561,'#d49970'],[.312,.561,.256,.561,'#95604d']]) {
        close.quad(point(r,a,i+1),point(r,a,i),point(R,b,i),point(R,b,i+1),col,boards,[.58,.64,1,.89])
      }
    }
    planter(face,cx,y+.552,.491,cz-front+.041,index===1?1:0)
    // Folded spear leaves above the trailing stems.
    for(let i=0;i<19;i++) {
      const t=i*2.4,r=.14+.342*i/19,h=1.36-.29*i/19+.108*Math.sin(i*7)
      const leaf=(radius,height,dx)=>[
        cx+radius*Math.cos(t)-dx*Math.sin(t),y+height,cz+radius*Math.sin(t)+dx*Math.cos(t)]
      const tint=['#91a461','#495523','#718844','#536932'][i%4]
      close.quad(leaf(.025,.514,0),leaf(r*.65,h-.187,.079),leaf(r,h,0),leaf(r*.65,h-.187,-.078),
        tint,boards,[.44,.74,1,.89])
    }
  }

  // Project a scrolled cartouche out of each bay apron. A chamfer round
  // the recessed panel and a fluted centre catch light at different angles.
  function cartouche(surface,y) {
    const p=surface.point,m=surface.length/2
    for(const s of [-1,1]) {
      const a=.09+s*.015
      const b=m-.141
      const x=m+s*b
      surface.sheet(close,Math.min(m,x),y+.135,Math.max(m,x),y+.187,.061,gilt)
      surface.sheet(close,Math.min(m,x),y+.598,Math.max(m,x),y+.64,.061,trim)
      surface.sheet(close,x-.023,y+.137,x+.023,y+.631,.066,gilt)
      const leaves=[p(m+s*.154,y+.318,a),p(m+s*.505,y+.431,.083),
        p(m+s*.375,y+.49,.079),p(m+s*.18,y+.401,.132)]
      if(s<0)leaves.reverse()
      close.quad(...leaves,trim,boards,[.61,1,.88,.74])
    }
    const hub=p(m,y+.391,.155)
    function rim(i) {
      const a=i*Math.PI/8,v=i%2?.146:.209
      return p(m+Math.cos(a)*v*1.36,y+.39+Math.sin(a)*v,.086)
    }
    for(let i=0;i<16;i++)close.triangle(hub,rim(i),rim(i+1),i%2?gilt:trim,boards)
  }

  // Canvas sunshade over the wide, three-light ground-floor display on the
  // rose walk-up. All edges and the flower shelves stay inside the lot.
  function displayShade(left,right,y) {
    for(let k=0;k<15;k++) {
      const l=left+k*(right-left)/15,r=left+(k+1)*(right-left)/15
      const cloth=k%2?'#e6d5af':'#435f58'
      const a=[l,y-.53,4.851],b=[r,y-.53,4.851],c=[r,y,3.57],d=[l,y,3.57]
      close.quad(a,b,c,d,cloth,boards,[1,1,.68,.68])
      close.quad(b,a,d,c,cloth,boards,.44)
      sheet(close,l,y-.675,r,y-.53,1.391,cloth)
      close.triangle([.5*(l+r),y-.739,4.851],[r,y-.675,4.851],[l,y-.675,4.851],cloth,boards)
    }
    beam(close,left,y-.543,right,y-.472,1.376,iron,1.287,boards,true)
    for(const x of [left+.072,right-.072]) {
      beam(close,x-.02,y-.583,x+.02,y-.512,1.34,iron,.036,boards,true)
      beam(close,x-.036,y-.64,x+.036,y,.148,iron)
    }
  }

  function foundation(surface,l,r) {
    const block=[stone[0],stone[1],Math.min(490,64*(r-l)),stone[3]]
    surface.sheet(shell,l,-5,r,base,0,white,block,[.5,.5,.92,.92])
    surface.sheet(shell,l,base-.2,r,base,.02,trim,boards,[.78,.78,1,1])
    surface.sheet(close,l,base-.368,r,base-.21,.011,'#b1a899',boards,[.89,.89,.26,.26])
    surface.beam(close,l,base-.15,r,base,.144,trim)
    surface.beam(close,l,base-.21,r,base-.15,.09,accent)
  }
  // Retaining walls carry the level floor all the way around the footprint.
  // The vents and basement lights become visible on the downhill return.
  const right=plane(w,front,w,back)
  for(const [sideIndex,side] of [right,plane(-w,back,-w,front),plane(w,back,-w,back)].entries()) {
    const span=side.length
    foundation(side,0,span)
    for(const u of [1.73,span-1.65]) {
      side.sheet(shell,u-.75,base-1.8,u+.75,base-.42,.031,accent)
      side.sheet(shell,u-.64,base-1.72,u+.64,base-.51,.049,'#545862',room(0))
      for(let i=-3;i<=3;i++) side.beam(close,u+.178*i-.013,base-1.75,u+.178*i+.013,base-.5,.126,iron)
      side.beam(close,u-.79,base-1.83,u+.79,base-1.74,.164,trim)
    }
    for(let level=0;level<3;level++) {
      const y=base+level*rise
      side.sheet(shell,0,y,span,y+rise,0,wall,siding(span,117*level),[.94,.94,.83,.83])
      if(carved && level>0) {
        side.sheet(shell,0,y-.36,span,y,.009,wall,boards,[.96,.96,.26,.26])
        side.sheet(close,0,y-.14,span,y-.033,.068,accent)
        side.beam(close,0,y-.033,span,y+.058,.178,trim)
      }
      for(const [slot,fraction] of returns.entries()) {
        const balconyDoor=index===1 && sideIndex===1 && level===1 && slot===2
        const finish=slot===1 && sideIndex===2 ? 5
          : balconyDoor ? 1
          : [rooms[level],(level+index+sideIndex+2)%6,(rooms[level]+3)%6][slot]
        side.sash(fraction*span,y+sill,light,rise*.53,false,glazing(level,12+3*sideIndex+slot,finish),slot===1 ? 1 : 0)
      }
      if(side===right && index===0 && level===0) {
        windowBox(side,span*returns[0],y+.792,2.062)
        windowBox(side,span*returns[1],y+.764,1.394,0)
      }
      if(side!==right && index===1 && level===0) windowBox(side,span*returns.at(-1),y+.81,1.61,1)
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
        const cellar=facets[1]
        cellar.sheet(shell,.17,base-1.11,outer-.17,base-.26,.034,accent,panel,.76)
        if(index===1 || index===0) {
          // The full basement lights emerge under the bay on the downhill side.
          cellar.sheet(close,.31,-.32,outer-.31,base-.359,.059,'#1e252b')
          for(const side of [-1,1]) {
            const u=outer/2+side*(outer-.65)/4
            const span=(outer-.99)/4
            cellar.sheet(close,u-span,-.21,u+span,base-.428,.079,'#546471')
            cellar.sheet(close,u-span,.34,u+span,.396,.096,iron)
          }
          for(let k=0;k<=12;k++) {
            const u=.337+(outer-.674)*k/12
            cellar.beam(close,u-.016,-.24,u+.016,base-.315,.146,iron,.084,boards,false,true)
          }
          cellar.beam(close,.214,base-.362,outer-.214,base-.266,.17,accent,.056)
        }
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
        f.sheet(shell,0,y+.105,span,y+.683,.021,carved || dress==='plain'?accent:wall,carved?panel:boards,[1.3,1.3,.62,.62])
        f.sheet(shell,0,y+rise-.515,span,y+rise-.13,.023,carved?trim:wall,carved?carving:boards,[1.18,1.18,.51,.51])
        // At a mitred corner the mouldings overlap slightly at their tips.
        f.beam(shell,-.05,y-.128,span+.05,y+.051,.18,trim)
        if(carved){
          // Paint the lip separately from the shadow under the projecting
          // cornice. The band continues around the canted return lights.
          f.sheet(shell,0,y+rise-.68,span,y+rise-.515,.014,wall,boards,[1,1,.23,.23])
          f.sheet(close,0,y+.576,span,y+.62,.037,gilt)
          f.sheet(close,0,y+rise-.206,span,y+rise-.159,.218,gilt)
        }
        f.beam(close,-.047,y+.051,span+.047,y+.11,.122,accent)
        f.beam(close,-.056,y+.664,span+.056,y+.733,.19,trim)
        f.beam(close,-.064,y+rise-.203,span+.064,y+rise-.139,.212,accent)
        if(carved && f===facets[1]) cartouche(f,y)
        const slot=cx<0 ? 0 : 1
        const finish=index===5 && level===1 && slot===1 ? 3 : rooms[level]
        const interior=glazing(level,slot,finish)
        // Side lights look along the room, away from the main lamp.
        if(f!==facets[1]){
          // Keep tiebacks on the salmon parlour. On the adjoining cream
          // and rose houses the same light meets a pull shade or linen.
          interior.variant=[4,0,4,4,1,2][finish]
          if(index===1 && level===1 && f===facets[0])interior.variant=3
        }
        const bottom=y+sill
        const height=rise-sill-1.01
        if(span>2.35) {
          f.sash(span*.25,bottom,span/2-.34,height,true,interior,2)
          f.sash(span*.75,bottom,span/2-.34,height,true,
            {...interior,variant:[3,4,2,1,0,5][finish]})
        } else {
          f.sash(span/2,bottom,span-.43,height,true,interior,f===facets[1]?2:0)
        }
      }
      if(index===1 && level===1) windowBox(facets[1],outer/2,y+.695,outer-.37,2)
      if(index===0 && !level) windowBox(facets[1],outer/2,y+.694,outer-.33,1)
      if(index===3 && level===1 && cx>0) windowBox(facets[1],outer/2,y+.679,outer-.323,1)
      if(dress!=='plain') for(const x of [b,c]) {
        beam(close,x-.092,y+.09,x+.092,y+rise-.207,1.52,trim,1.28)
        if(carved){
          sheet(close,x-.064,y+.301,x+.064,y+rise-.482,1.529,accent)
          sheet(close,x-.018,y+.301,x+.018,y+rise-.482,1.536,gilt)
        }
        beam(close,x-.136,y+.11,x+.136,y+.305,1.558,accent,1.23)
        beam(close,x-.141,y+rise-.482,x+.141,y+rise-.258,1.573,trim,1.26,carving)
      }
    }
    // Flat sections between the projecting bays and above each portico.
    const intervals=bays.filter(v=>v[3]<=level).map(([cx,width])=>[cx-width/2,cx+width/2])
    if(!level) intervals.push([door-1.59,door+1.59])
    intervals.sort((a,b)=>a[0]-b[0])
    let edge=-w, slot=2
    for(const [a,b] of [...intervals,[w,w]]) {
      const span=a-edge
      if(span>1.65) {
        const count=span>5.5?3:span>3.24?2:1
        const display=index===4 && !level
        if(display)displayShade(edge+.16,a-.16,y+3.024)
        for(let k=0;k<count;k++) {
          const u=edge+span*(k+.5)/count
          const second=(index+level+4)%6
          const interior=glazing(level,slot++,display ? [1,0,4][k] : k===1 ? second : (level===0 ? 4 : rooms[level]))
          if(display) {
            sash(u,y+.315,span/count-.303,2.403,true,interior)
            windowBox(face,u,y+.213,1.792,k%2?2:1)
            continue
          }
          sash(u,y+sill,Math.min(light+.18,span/count-.65),rise*.55,true,interior)
          if(index===4 && level===1) windowBox(face,u,y+.65,1.59,2)
          if(index===5 && !level && k===0) windowBox(face,u,y+.656,1.82,1)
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
  // Thin brass transom stop, shadowed jambs and a foot-worn threshold.
  beam(close,door-.86,base+2.39,door+.86,base+2.437,.106,accent,.041)
  sheet(close,door-.814,base+2.413,door+.814,base+2.427,.112,oak)
  beam(close,door-.85,base+.014,door+.85,base+.054,.218,'#99805b',.053)
  beam(shell,door-1.43,base+2.92,door+1.43,base+3.07,.867,trim)
  beam(close,door-1.54,base+3.071,door+1.54,base+3.181,.94,trim)
  sheet(close,door-1.28,base+2.936,door+1.28,base+3.053,.88,accent,carving)
  const stonework=index===5?'#e8dfd3':'#d0c8c1'
  for(let i=0;i<7;i++) {
    const top=base-.16*i,d=.606+.247*i
    beam(shell,door-1.079,-.95,door+1.079,top,d,stonework,i?d-.25:0,[7+17*i,523,369,173-16*i])
    beam(close,door-1.104,top-.052,door+1.104,top+.009,d+.033,stonework,d-.08)
    sheet(close,door-1.057,top-.148,door+1.057,top-.053,d+.006,stonework,
      [6,561+40*i,301,28],[.59,.59,.26,.26])
  }
  for(const s of [-1,1]) {
    if(index===1 || index===5 || (index===0 && s===1)) porchPot(s,s===1?1:0)
    const x=door+s*1.071
    beam(close,door+s*.098-.024,base+.96,door+s*.098+.024,base+1.25,.141,oak)
    if(s===1) {
      beam(close,door+.256,base+.702,door+.586,base+.795,.116,oak,.061)
      sheet(close,door+.284,base+.73,door+.558,base+.763,.12,iron)
    }
    beam(close,x-.141,base,x+.141,base+2.96,.74,trim,.32,boards,true)
    beam(close,door+s*.877-.044,base+.018,door+s*.877+.044,base+2.932,.193,accent,.042)
    if(index===1 || index===5 || index===0){
      // Raised reeds down the face of the porch posts. The facets turn
      // back to the shaft rather than using a dark line painted over it.
      for(const v of [-.074,0,.074]){
        const axis=x+v
        for(const dir of [-1,1]){
          const a=face.point(axis+dir*.022,base+.77,.741)
          const b=face.point(axis,base+.77,.768)
          const p=dir>0 ? b : a,q=dir>0 ? a : b
          close.quad(p,q,[q[0],base+2.682,q[2]],[p[0],base+2.682,p[2]],
            trim,boards,dir>0?[.37,.73,.49,.26]:[.85,1,.76,.63])
        }
      }
    }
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
      if(i%3===1)beam(close,x-.042,y+.65,x+.042,y+.704,d+.018,'#77634e',d-.066,boards,true)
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
