import * as T from 'three'
import {shops,tiles} from './shop-paint.js'

// A single address for each shop, in the same 10.4m plots as the houses.
// The two open streets meet at local (+x,+z) on all three sites.
const addresses=[[19.6,79.6],[-19.6,-139.6],[19.6,-220.4]]
export function cornerAddress(x,z){
  return addresses.findIndex(([u,v])=>Math.abs(x-u)<.01 && Math.abs(z-v)<.01)
}

// The corner is cut across a 2m square. Anchor to the pavement just
// outside the doors rather than the (sometimes much higher) lot centre.
export function cornerMatrix({x,y,z,angle},height){
  const m=new T.Matrix4().makeRotationY(angle)
  const door=new T.Vector3(3.93,0,3.93).applyMatrix4(m)
  return m.setPosition(x,height?height(x+door.x,z+door.z)+.15:y,z)
}

const white=0xffffff,bronze=0x654433,brass=0xe7ad61,iron=0x293233,shade=0x251f20
const wall=4.88,cut=2.88,back=-4.98

// Four vertices per face keep the creased normals and distinct pieces of
// type at a corner, including the angled sign. Two buffers share one paint.
function batch(){
  const positions=[],colors=[],uv=[],indices=[],tint=new T.Color()
  function face(a,b,c,d,paint,tile=tiles.plain,light=1){
    const n=positions.length/3
    tint.set(paint).multiplyScalar(light)
    const [x,y,w,h]=tile,l=x/1024,r=(x+w)/1024,t=1-y/2048,f=1-(y+h)/2048
    positions.push(...a,...b,...c)
    uv.push(l,f,r,f,r,t)
    indices.push(n,n+1,n+2)
    if(d){
      positions.push(...d)
      uv.push(l,t)
      indices.push(n,n+2,n+3)
    }
    for(let i=0;i<(d?4:3);i++)colors.push(tint.r,tint.g,tint.b)
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }
  return {face,finish}
}

function outline(d=0){
  const a=wall+d,b=cut+(Math.SQRT2-1)*d,q=back-d
  return [[q,a],[b,a],[a,b],[a,q],[q,q]]
}

function streetFace(i){
  const pts=outline(),[x,z]=pts[i],[X,Z]=pts[(i+1)%5]
  const width=Math.hypot(X-x,Z-z),u=(X-x)/width,v=(Z-z)/width
  const point=(a,y,d)=>[(x+X)*.5+u*a-v*d,y,(z+Z)*.5+v*a+u*d]
  function panel(g,a,b,h,t,d,paint,tile,light){
    g.face(point(a,h,d),point(b,h,d),point(b,t,d),point(a,t,d),paint,tile,light)
  }
  function box(g,mid,h,w,t,depth,d,paint,tile){
    const a=mid-w*.5,b=mid+w*.5,y=h+t,f=d-depth
    panel(g,a,b,h,y,d,paint,tile)
    panel(g,b,a,h,y,f,paint,tile,.7)
    g.face(point(b,h,d),point(b,h,f),point(b,y,f),point(b,y,d),paint,undefined,.84)
    g.face(point(a,h,f),point(a,h,d),point(a,y,d),point(a,y,f),paint,undefined,.84)
    g.face(point(a,y,d),point(b,y,d),point(b,y,f),point(a,y,f),paint)
    g.face(point(a,h,f),point(b,h,f),point(b,h,d),point(a,h,d),paint,undefined,.54)
  }
  return {width,point,panel,box}
}

// Roof caps and continuous ledges follow the corner, including the
// mitred joints at the two ends of the marquee.
function ledge(g,h,t,d,paint){
  const outer=outline(d),inner=outline(-.04)
  for(let i=0;i<5;i++){
    const j=(i+1)%5
    const p=(k,y,line=outer)=>[line[k][0],y,line[k][1]]
    g.face(p(i,h),p(j,h),p(j,h+t),p(i,h+t),paint)
    g.face(p(i,h+t),p(j,h+t),p(j,h+t,inner),p(i,h+t,inner),paint)
    g.face(p(i,h,inner),p(j,h,inner),p(j,h),p(i,h),paint,undefined,.5)
  }
}

function entrance(g,fine,face,index){
  const {width,panel,box}=face
  const {paint,trim}=shops[index]
  const w=width/2
  // The Paloma has an open passage and articulated glass leaves.
  if(index!==0){
    panel(g,-w,w,-3,3.35,-.38,shade)
    panel(g,-1,1,.125,2.45,-.37,white,tiles.door)
  }
  box(g,0,-3,width,3.12,.64,.21,0x867868,tiles.stucco)
  box(g,0,.10,width-.08,.023,.49,.12,0xe4d5bc,tiles.mosaic)
  for(const s of [-1,1]){
    box(g,s*(w-.16),.12,.32,3.24,index===0?.36:.57,.18,paint)
    box(g,s*1.056,.12,.12,2.49,index===0?.04:.20,-.18,trim)
    box(fine,s*(w-.16),.32,.22,2.65,.06,.21,brass)
    box(fine,s*(w-.16),.39,.15,2.51,.04,.23,paint)
    if(index===0)continue
    box(fine,s*.095,.91,.035,.46,.095,-.274,brass)
    box(fine,s*.095,.89,.071,.062,.106,-.266,bronze)
    box(fine,s*.095,1.35,.071,.062,.106,-.266,bronze)
  }
  if(index!==0)box(g,0,.12,.06,2.36,.07,-.31,brass)
  box(g,0,2.45,2.18,.63,.25,-.13,paint)
  panel(g,-1.06,1.06,2.57,2.955,-.12,white,tiles.subtitle(index))
  box(g,0,3.04,width,.31,.68,.22,paint)
  box(fine,0,2.42,2.25,.075,.18,-.065,brass)
  box(fine,0,3.03,width,.05,.35,.25,trim)
}

function display(g,fine,face,index,right){
  const {width,panel,box,point}=face
  const {paint,trim}=shops[index]
  const end=width/2,divisions=index===0?3:2,pitch=(width-.34)/divisions
  panel(g,-end,end,-3,3.35,0,paint)
  for(let k=0;k<divisions;k++){
    const x=(k-(divisions-1)/2)*pitch,l=x-pitch*.5+.125,r=x+pitch*.5-.125
    // Bay Street rises 1.1m along the Hyde return. Step the tile wall
    // below each successive display, keeping a continuous transom.
    const sill=index===2 && right ? .99+.54*k : .62
    const poster=index===0 && k!==1
    panel(g,l,r,-3,sill,.026,trim,tiles.mosaic)
    box(g,x,sill-.063,pitch,.102,.19,.18,trim)
    if(right && index===1 && k===1){
      // The seaward end exposes a deeper plinth above the bakery cellar.
      for(const mid of [x-.81,x+.81]){
        box(g,mid,-.393,1.09,.536,.079,.093,paint)
        panel(g,mid-.476,mid+.476,-.34,.09,.098,iron)
        for(let j=0;j<6;j++)box(fine,mid,-.306+j*.063,.949,.023,.078,.145,bronze)
        box(fine,mid,-.464,1.19,.078,.176,.173,trim)
      }
    }
    if(poster){
      box(g,x,.8,1.24,2.33,.095,.084,iron)
      panel(g,x-.54,x+.54,.9,3.04,.091,white,tiles.poster(k/2))
      for(const s of [-1,1])box(fine,x+s*.579,.84,.031,2.243,.052,.112,brass)
      for(const y of [.84,3.085])box(fine,x,y,1.17,.037,.052,.112,brass)
      box(fine,x,3.12,1.31,.058,.19,.25,bronze)
      box(fine,x,3.104,1.12,.013,.075,.187,trim)
    }else{
      const pane=tiles.pane(index)
      if(index!==0 && k===1){
        pane[0]+=pane[2]
        pane[2]*=-.87
        pane[3]*=.83
      }
      panel(g,l,r,sill,3.24,.034,white,pane,k ? .65 : .91)
      const mullion=x+(k===0?-.18:.18)
      box(g,mullion,sill,.054,3.28-sill,.081,.102,bronze)
      box(g,x,2.61,pitch,.07,.12,.122,paint)
      for(const pos of [(l+mullion)/2,(mullion+r)/2]){
        box(fine,pos,2.68,.031,.57,.07,.09,brass)
      }
      for(const pos of [l,r])box(fine,pos,sill,.036,3.24-sill,.091,.12,brass)
      box(fine,x,sill+.036,pitch-.25,.039,.123,.148,brass)
      if(index===2){
        // A handful of outward-facing dust jackets on the display shelf.
        box(fine,x,sill+.06,pitch-.34,.071,.18,.19,bronze)
        for(let j=0;j<6;j++){
          const q=x-1.12+j*.442,h=.29+.071*(j%3),ink=[0xb3422d,0xe4ac5e,0x395564][(j+k)%3]
          box(fine,q,sill+.13,.265,h,.08,.156,ink)
          box(fine,q,sill+h+.03,.22,.024,.009,.163,trim)
          box(fine,q,sill+h-.02,.164,.012,.009,.163,trim)
        }
      }
    }
  }
  for(let k=0;k<=divisions;k++){
    const x=(k-divisions*.5)*pitch
    box(g,x,-3,.29,6.36,.195,.187,paint)
    box(g,x,2.96,.37,.27,.236,.22,paint)
    box(fine,x,.31,.055,2.67,.045,.204,trim)
    box(fine,x,2.97,.387,.061,.28,.262,brass)
  }
  box(g,0,3.21,width,.14,.24,.224,bronze)
  if(index===1){
    for(let k=0;k<divisions;k++){
      const x=(k-(divisions-1)/2)*pitch,l=x-pitch*.5+.035,r=x+pitch*.5-.035
      const a=point(l,2.83,.704),b=point(r,2.83,.704),c=point(r,3.35,.074),d=point(l,3.35,.074)
      g.face(a,b,c,d,white,tiles.awning)
      g.face(d,c,b,a,trim,tiles.awning,.66)
      panel(g,l,r,2.64,2.83,.704,white,tiles.awning)
      g.face(a,d,point(l,2.83,.074),null,paint)
      g.face(b,point(r,2.83,.074),c,null,paint)
      box(fine,x,2.628,r-l,.03,.033,.714,trim)
      box(fine,x,2.815,r-l,.029,.046,.688,iron)
    }
  }
}

// Wide backlit sign with stainless frame, rows of round incandescent lamps
// and a letterboard on both street approaches.
function sign(g,fine,face,index,corner,right){
  const {width,box,panel,point}=face,{paint,trim,accent}=shops[index]
  const cinema=index===0,depth=cinema ? .629 : .239
  const w=corner?(cinema?3.29:2.91):width-.08
  box(g,0,3.34,w,.995,depth+.02,depth,paint)
  const title=cinema && !corner ? tiles.marquee
    : !cinema && right ? tiles.subtitle(index)
    : corner && !cinema ? [139,128*index+4,490,120] : tiles.fascia(index)
  panel(g,-w*.5+.086,w*.5-.086,3.414,4.24,depth+.009,white,title)
  for(const y of [3.325,4.238]){
    box(g,0,y,w+.058,.099,.117,depth+.041,cinema?accent:trim)
    box(fine,0,y+.029,w+.054,.035,.065,depth+.073,brass)
    if(cinema)for(let x=-w*.5+.09;x<w*.5-.04;x+=.156){
      const cy=y+.051
      fine.face(point(x-.034,cy,depth+.076),point(x,cy-.036,depth+.076),
        point(x+.034,cy,depth+.076),point(x,cy+.036,depth+.076),0xffe899,undefined,2.7)
    }
  }
  if(!corner)return
  const h=[6.92,3.88,3.12][index],span=[1.46,.916,.73][index]
  box(g,0,4.38,span+.27,h+.09,.44,.34,paint)
  box(g,0,4.44,span+.066,h-.033,.21,.5,trim)
  panel(g,-span/2,span/2,4.49,4.38+h,.516,white,tiles.blade(index))
  for(const s of [-1,1]){
    box(fine,s*(span/2+.095),4.49,.05,h-.14,.109,.41,brass)
    if(cinema){
      box(g,s*1.015,4.455,.28,5.25,.295,.277,accent)
      box(g,s*1.265,4.455,.184,4.78,.26,.24,paint)
      box(fine,s*1.015,4.455,.095,5.27,.143,.355,trim)
    }
  }
  if(cinema){
    for(let j=0;j<3;j++){
      box(g,0,11.36+.183*j,1.72-j*.309,.189,.535,.421,paint)
      box(fine,0,11.43+.183*j,1.63-j*.309,.039,.099,.464,brass)
    }
    box(g,0,11.9,.106,.85,.14,.25,brass)
  }
}

function upperStorey(g,fine,face,index,base,corner){
  const {width,panel,box}=face,{paint,trim}=shops[index]
  const cinema=index===0
  const count=corner?1:cinema?4:3
  for(let k=0;k<count;k++){
    const x=(k-(count-1)/2)*(width-.55)/count
    const w=cinema?.66:1.38,y=base+(cinema?1.17:.68),h=cinema?2.59:1.94
    box(g,x,y-.12,w+.26,h+.26,.15,.13,trim)
    const room=(k+Math.floor(base)+index)%3,pane=tiles.pane(3)
    if(room===0)pane[3]=226 // shade pulled most of the way down
    if(room===1){
      pane[0]+=pane[2]
      pane[2]=-397
    }
    panel(g,x-w/2,x+w/2,y,y+h,.139,white,pane,[.16,.04,.72][room])
    box(g,x,y-.153,w+.38,.103,.27,.261,trim)
    box(g,x,y+h*.575,w+.12,.074,.107,.207,paint)
    box(g,x,y,.049,h,.091,.194,paint)
    for(const s of [-1,1])box(fine,x+s*w/2,y-.05,.064,h+.113,.121,.205,paint)
    for(const top of [y,y+h])box(fine,x,top-.04,w+.073,.055,.123,.226,paint)
    if(cinema){
      for(const s of [-1,1]){
        box(g,x+s*.631,base,.165,4.91,.247,.228,paint)
        box(fine,x+s*.631,base+.09,.048,4.62,.076,.283,trim)
      }
      for(let j=0;j<3;j++)box(fine,x,y+h+.21+j*.116,.958-j*.197,.064,.074,.063,brass)
    }else{
      box(g,x,y+h+.109,w+.4,.167,.232,.22,trim)
      box(fine,x,y+h+.234,w+.479,.069,.282,.264,paint)
      for(let j=-1;j<=1;j++)box(fine,x+j*.56,y-.369,.11,.217,.181,.177,trim)
    }
  }
}

export function cornerShop(index,material){
  const g=batch(),fine=batch(),{paint,trim}=shops[index]
  const cinema=index===0,levels=index===2?2:1
  const roof=cinema?9.39:4.48+levels*3.37
  for(let i=0;i<5;i++){
    const face=streetFace(i),{width,panel,box}=face,corner=i===1
    if(i<3){
      if(corner)entrance(g,fine,face,index)
      else display(g,fine,face,index,i===2)
      sign(g,fine,face,index,corner,i===2)
    }else panel(g,-width/2,width/2,-3,3.35,0,0x887568,tiles.stucco)
    panel(g,-width/2,width/2,3.35,4.48,0,paint)
    for(let j=0;j<levels;j++){
      const base=4.48+3.37*j,top=cinema?roof:base+3.37
      panel(g,-width/2,width/2,base,top,0,index===1?white:trim,index===1?tiles.brick:tiles.stucco)
      if(i<3 && (!corner || j===1)) upperStorey(g,fine,face,index,base,corner)
    }
    if(i<3 && index===1)for(let k=0;k<Math.floor(width/.36);k++){
      box(fine,-width*.5+.23+k*.36,roof-.39,.161,.27,.153,.142,trim)
    }
  }
  ledge(g,4.324,.171,.145,trim)
  ledge(fine,4.452,.047,.18,brass)
  if(levels===2)ledge(g,7.78,.123,.108,paint)
  ledge(g,roof-.133,.205,.196,paint)
  ledge(g,roof+.068,.091,.209,trim)
  ledge(fine,roof-.226,.087,.122,trim)
  const p=outline().map(([x,z])=>[x,roof+.08,z])
  g.face(p[0],p[1],p[2],p[3],0x595650)
  g.face(p[0],p[3],p[4],null,0x595650)
  const {box}=streetFace(0)
  box(g,-1.7,roof+.04,2.23,.829,2.19,-5.72,0x9a8b72)
  box(g,-1.7,roof+.862,2.35,.131,2.29,-5.67,iron)
  for(let j=0;j<5;j++)box(fine,-1.7,roof+.26+.103*j,1.883,.069,.13,-5.67,iron)
  return {mesh:g.finish(),detail:fine.finish(),material,roof}
}
