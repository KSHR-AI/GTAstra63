import {Color,Float32BufferAttribute,MathUtils,PlaneGeometry,Uint16BufferAttribute} from 'three'
import {height} from './street-surface.js'
import {southWidth,southEnd} from './south-ridge.js'

// On the untextured U=0 strip, use V to mark the surfaces of the cut.
// Keep the packed tree masks and terrace windows in their own U ranges.
const stone=1,asphalt=2,paving=3,steps=4,curb=5,slope=6

// Spare fractional bits give the raised curb its local height on a hill.
export function bankV(kind,top){
  return kind*8192+(kind===curb?(top?2048:-2048):0)
}

export const bankFinish=`
  if(cellId<-.5 && cellId> -1.5 && frontage.y>0. && length(vViewPosition)<185.){
    vec2 at=juniperPosition.xz;
    float surface=round(frontage.y*8.);
    // Run the same lane markings up the narrower side streets.
    if(surface==${asphalt}. && at.y<502.)at=vec2(at.y-377.,508.+(abs(at.x)-139.)*1.2);
    if(surface==${steps}. && at.y<492.)at.x=118.5+(abs(at.x)-145.16)*3.;
    vec2 pixel=clamp(fwidth(at),.001,1.);
    vec3 coat=diffuseColor.rgb;
    if(surface==${asphalt}.){
      // Worn asphalt, wheel paths and a concrete channel on each side.
      float lane=abs(at.y-508.);
      float edge=6.-lane;
      float gutter=1.-smoothstep(.36,.36+pixel.y,edge);
      float track=abs(abs(lane-1.83)-.88);
      coat*=.8+.18*smoothstep(.05,.56,track)+.21*stain+.21*grain;
      coat=mix(coat,vec3(.21,.197,.17),gutter*.76);
      coat*=.42+.58*smoothstep(.0,.33,edge);
      float drain=abs(mod(at.x+3.,12.)-6.);
      coat*=1.-gutter*(1.-smoothstep(.38,.42,drain))*(.67+.24*sin(at.x*36.));
      float crossing=abs(abs(at.x)-118.5);
      float stripes=1.-smoothstep(.25-.5*pixel.y,.25+.5*pixel.y,abs(fract(at.y)-.5));
      float paint=stripes*(1.-smoothstep(1.48,1.54,crossing))*smoothstep(.4,.72,edge);
      float park=1.-smoothstep(.045-.5*pixel.y,.045+.5*pixel.y,abs(lane-3.66));
      float ends=1.-smoothstep(.055,.055+pixel.x,abs(mod(at.x,6.)-3.));
      paint+=max(park,ends*step(3.66,lane))*step(lane,4.28)*step(2.,crossing)*step(9.,abs(at.x));
      float yellow=1.-smoothstep(.075-.5*pixel.y,.075+.5*pixel.y,abs(lane-.17));
      float wear=(.43+.29*grain+.16*stain)/(1.+pixel.y*2.);
      coat+=wear*(vec3(.78)*paint+vec3(.95,.53,.046)*yellow*step(2.2,crossing)*step(8.,abs(at.x)));
    }else if(surface==${steps}.){
      // Resolve risers on the inclined flights, down to subpixel treads.
      float t=(at.y-523.)*2.25;
      float aa=pixel.y*2.25;
      float tread=1.-smoothstep(.14-.5*aa,.14+.5*aa,abs(fract(t)-.5));
      float landing=smoothstep(.48,.63,abs(mod(at.y-523.,8.)-4.));
      coat*=.8+(.55*tread-.28)*landing*(1.-smoothstep(.24,.9,aa));
      coat*=.38+.62*smoothstep(0.,.52,2.32-abs(abs(at.x)-118.5));
    }else{
      // Split stone on the battered banks, sawn concrete on the walks.
      bool rock=surface!=${paving}.;
      vec2 grid=rock?vec2((at.x+at.y)*1.26,juniperPosition.y*2.68):at/1.56;
      if(surface==${slope}.)grid=at*vec2(1.67,2.93);
      vec2 aa=clamp(fwidth(grid),.001,.48);
      if(rock)grid.x+=.5*mod(floor(grid.y),2.);
      vec3 hash=fract(floor(grid).xyx*vec3(.1031,.11369,.13787));
      hash+=dot(hash,hash.yzx+19.19);
      float seed=fract((hash.x+hash.y)*hash.z);
      vec2 gap=abs(fract(grid)-.5);
      vec2 block=1.-smoothstep(.48-aa*.5,.495+aa*.5,gap);
      float bevel=smoothstep(.37,.46+aa.y*.3,gap.y);
      float resolved=1.-smoothstep(.18,.48,max(aa.x,aa.y));
      coat*=rock?.83+.35*(seed-.5)+.21*stain+.24*(grain-.5):.83+.25*seed;
      coat*=1.-(.3+.29*resolved)*(1.-block.x*block.y);
      coat*=1.+.32*resolved*bevel*sign(fract(grid.y)-.5);
      if(surface==${slope}.){
        float moss=smoothstep(.25,.9,stain+.31*seed+.4*grain);
        coat*=mix(vec3(1.),vec3(.64,.82,.48),moss);
        coat*=.47+.53*smoothstep(0.,.52,abs(at.y-501.4));
        if(at.y>501.4)coat+=vec3(.19,.18,.15)*block.x;
      }else if(surface==${curb}.){
        float edge=frontage.y*8.-${curb}.;
        coat*=.35+.65*smoothstep(-.25,-.12,edge);
        coat*=1.-.52*smoothstep(.04,.15,edge);
        coat=mix(coat,vec3(.49,.43,.34),smoothstep(.15,.19,edge));
      }
    }
    diffuseColor.rgb=mix(coat,diffuseColor.rgb,smoothstep(70.,185.,length(vViewPosition)));
  }
`

// Follow the wall, drop to a cross street, then retain the house lots.
// Hold the first row level along its depth so the hill cannot slice
// diagonally through the windows. The rise resumes behind the houses.
export function reservoirBank(submit,grade,columns){
  function quad(a,b,c,d,color,shade,kind){
    submit(a,b,c,d,color,shade,0,0,kind)
  }
  function span(a,b,color,shade,kind){
    quad(a[0],a[1],b[1],b[0],color,shade,kind)
  }
  for(let i=1;i<columns.length;i++){
    const l=columns[i-1],r=columns[i]
    const point=(z,y)=>[l,r].map(x=>[x,y(x),z])
    const crest=point(492,x=>grade(x,492))
    const near=point(502,x=>grade(x,502)-.58)
    const far=point(514,x=>grade(x,514)-.53)
    const lip=point(514,x=>grade(x,517)-.1)
    const lot=point(521,x=>grade(x,521))
    if(l===southWidth||r===-southWidth){
      // The side lane meets Reservoir through a break in the bank.
      const cut=(line,x)=>[x,MathUtils.lerp(line[0][1],line[1][1],(x-l)/(r-l)),line[0][2]]
      const a=l>0?134:-144,b=l>0?144:-134
      span([near[0],cut(near,a)],[crest[0],cut(crest,a)],0x968979,.75,paving)
      span([cut(near,a),cut(near,b)],[cut(crest,a),cut(crest,b)],0x42434a,.76,asphalt)
      span([cut(near,b),near[1]],[cut(crest,b),crest[1]],0x968979,.75,paving)
    }else span(near,crest,0x817862,.75,slope)
    span(far,near,0x42434a,.85,asphalt)
    if(l===-12){
      span(lot,far,0x454449)
      // Close both exposed ends of the raised walk against the junction.
      for(const s of [-1,1]){
        const end=s>0?1:0
        const a=far[end],b=lip[end],c=lot[end]
        const d=[c[0],c[1]-.55,c[2]]
        if(s>0)quad(a,d,c,b,0x837864)
        else quad(d,a,b,c,0x837864)
      }
      continue
    }
    span(lip,far,0x877e6b,1,curb)
    span(lot,lip,0xaa9b86,.46,paving)
    // Match the long edge of Hyde's road panel at the junction.
    const back=point(539,x=>{
      const rise=grade(x,547)-grade(x,521)
      return grade(x,521)+rise*(Math.abs(x)===12?18/26:.04)
    })
    span(back,lot,0x817464,.52,paving)
    span(point(547,x=>grade(x,547)),back,0x897963,.58,stone)
  }

  // The outside shoulders meet the buildings on a stone plinth.
  for(const side of [-1,1]){
    const x=side*149.7,y=cornerPlinth(side)
    const l=side>0?492:511.5,r=side>0?511.5:492
    quad([x,y-4,l],[x,y-4,r],[x,y,r],[x,y,l],0x746c61,.4,stone)
  }

  // Stairs occupy the steep easements between the last pairs of lots.
  for(const center of [-118.5,118.5]){
    // The short flight at the crossing rises through the curb to the walk.
    const gutter=grade(center,514)-.77,walk=grade(center,517)+.07
    const q=(u,t)=>[center+u,gutter+t*(walk-gutter),512+2*t]
    quad(q(-2,1),q(2,1),q(2,0),q(-2,0),0xafa38b,.72,steps)
    for(const s of [-1,1]){
      const a=q(s*2,0),b=q(s*2,1),c=[b[0],a[1],b[2]],d=[a[0],a[1]-.2,a[2]]
      if(s>0)quad(a,b,c,d,0x746958)
      else quad(d,c,b,a,0x746958)
    }

    // Sink the first tread into the sloping walk, with solid cheek walls
    // and three railings following the climb to the next street.
    const start=grade(center,521)-.29,end=grade(center,547)+.25
    const p=(u,t,h=0)=>[center+u,start+t*(end-start)+h,523+t*24]
    quad(p(-2.32,1),p(2.32,1),p(2.32,0),p(-2.32,0),0x998d75,.65,steps)
    for(const s of [-1,1]){
      const l=s*2.32,r=s*2.56
      const a=s>0?l:r,b=s>0?r:l
      quad(p(a,1,.25),p(b,1,.25),p(b,0,.25),p(a,0,.25),0xcdc1aa)
      quad(p(b,0,-.8),p(a,0,-.8),p(a,0,.25),p(b,0,.25),0x918067)
      quad(p(a,0,-10),p(a,1,-10),p(a,1,.25),p(a,0,.25),0x645d56,.39,stone)
      quad(p(b,1,-10),p(b,0,-10),p(b,0,.25),p(b,1,.25),0x645d56,.39,stone)
    }
    // The eastern stair has a deeper landing before the next row.
    if(center>0){
      const cap=grade(center,554)
      quad([111,cap,549],[126,cap,549],[126,end-2,549],[111,end-2,549],0x90806c,.55,curb)
    }
    for(const x of [-2.44,0,2.44]){
      for(let i=0;i<=6;i++){
        const t=i/6
        quad(p(x+.045,t),p(x-.045,t),p(x-.045,t,1.08),p(x+.045,t,1.08),0x223032)
      }
      quad(p(x-.055,1,1.1),p(x+.055,1,1.1),p(x+.055,0,1.1),p(x-.055,0,1.1),0x293437)
    }
  }
}

export const cornerPlinth=side=>side>0?21.68:24.22

// One cut per pair of houses. The last cut follows the two panels at
// the Reservoir junction exactly, including the break at x = ±160.
export function sideGrade(side,x,i){
  const crest=u=>height(side*u,southEnd)-.07
  if(i<6)return [1.6,2.6,5.8,9.4,12.8,15.9][i]+(side<0?.5*i:0)
  const l=x<160?southWidth:160,r=x<160?160:208
  return crest(l)+(crest(r)-crest(l))*(x-l)/(r-l)
}

export function sideBank(quad,side){
  // Work outwards from the parapet, reversing winding on the west bank.
  const same=(a,b)=>a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2]
  function span(a,b,c,d,color,kind,shade=.76){
    if(side<0)[a,b,c,d]=[b,a,d,c]
    // Curb and cut faces close to a triangle at the ends.
    if(same(b,c))c=d
    if(c===d||same(a,d))d=null
    quad(a,b,c,d,color,shade,0,0,kind)
  }
  const p=(x,y,z)=>[side*x,y,z]
  const edge=z=>p(southWidth,height(side*southWidth,z)-.07,z)
  // Flare the middle yards to support the furthest projecting house.
  const rear=z=>z===433||z===453?209:208
  const lot=(x,i,z)=>p(x===208?rear(z):x,sideGrade(side,x,i),z)
  const road=(x,i,z)=>p(x,sideGrade(side,x,i)-(i===6?0:.58),z)
  const lip=(x,i,z)=>p(x,sideGrade(side,x,i)-(i===6?0:.36),z)
  // Hold the mouth of the inlet open to the moorings. Start the lane
  // on a low apron above the water instead of planting houses in it.
  const quay=370
  let f=294
  for(const b of [311,333,352,quay]){
    const toe=z=>z===quay?road(134,0,z):p(151,-5,z)
    span(edge(b),toe(b),toe(f),edge(f),0x726750,slope)
    f=b
  }
  for(let i=1;i<=6;i++){
    const b=i===6?southEnd:373+20*i
    const near=x=>road(x,i-1,f),far=x=>road(x,i,b)
    span(edge(b),far(134),near(134),edge(f),0x817862,slope)
    span(far(134),far(144),near(144),near(134),0x42434a,asphalt)
    span(near(144),far(144),lip(144,i,b),lip(144,i-1,f),0x877e6b,curb)
    span(lip(144,i,b),lip(146,i,b),lip(146,i-1,f),lip(144,i-1,f),0xaa9b86,paving)
    span(lip(146,i-1,f),lip(146,i,b),lot(146,i,b),lot(146,i,f),0x857663,stone,.48)
    for(const [l,r] of i<6?[[146,208]]:[[146,160],[160,208]]){
      span(lot(l,i,b),lot(r,i,b),lot(r,i,f),lot(l,i,f),0x948570,paving,.66)
      const below=x=>i===1?p(x,-3,f):lot(x,i-1,f)
      span(below(r),below(l),lot(l,i,f),lot(r,i,f),0x786a58,stone,.46)
    }
    span(p(rear(b),-3,b),p(rear(f),-3,f),lot(208,i,f),lot(208,i,b),0x786a58,stone)
    // Short stoops run up the grade from the sidewalk. Return the
    // exposed stringer into the landing and pin the iron rail to it.
    if(i>=2&&i<=5){
      // Continue the guard along the open edge of the forecourt.
      const rail=(z,h)=>p(146.1,sideGrade(side,146,i)+h,f+z)
      for(let j=0;j<=5;j++){
        const z=.12+j*1.84
        span(rail(z,0),rail(z+.1,0),rail(z+.1,.95),rail(z,.95),0x283637)
      }
      span(rail(.1,.89),rail(9.45,.89),rail(9.45,1),rail(.1,1),0x283637)
      const start=lip(146,i-1,f)[1],end=lip(146,i,b)[1]
      const tread=(x,t,h=0)=>p(x,MathUtils.lerp(start,end+.36,t)+h,f+t*9.6)
      const outside=(t,h=0)=>tread(144.36,t,h)
      span(outside(1),tread(146,1),tread(146,0),outside(0),0xb0a38d,steps)
      span(outside(0,-.22),outside(1,-3),outside(1),outside(0),0x8c7f6e,stone)
      span(outside(1,-3),tread(146,1,-3),tread(146,1),outside(1),0x756859,stone)
      for(let j=0;j<=3;j++){
        const t=j/3
        span(outside(t,-.05),outside(t+.01,-.05),outside(t+.01,.94),outside(t,.94),0x253337)
      }
      span(outside(0,.9),outside(1,.9),outside(1,1),outside(0,1),0x253337)
    }
    f=b
  }
  for(const x of [134,144]){
    const r=x===134?144:146
    const deck=x===134?road:lip
    span(p(r,-3,quay),p(x,-3,quay),deck(x,0,quay),deck(r,0,quay),0x726858,stone)
  }
}

// Share the rock shelf and grass crest vertices across the coves.
// The inland edge matches the two outer Reservoir panels exactly.
export function inlet(side){
  // Distance from Hyde, waterline Z, crest height.
  const profile=[[208,388,2],[221,388,9],[233,373,14],[244,377,11],
    [258,394,24],[274,404,33],[289,403,30],[301,386,24],[311,393,20],
    [325,410,28],[338,403,29],[355,424,23],[370,436,14],[380,464,12]]
  if(side<0)profile.reverse()
  const g=new PlaneGeometry(1,1,profile.length-1,4)
  const pos=g.attributes.position,colors=new Float32Array(3*pos.count)
  for(const [i,[x,z,rise]] of profile.entries()){
    const l=x<274?208:274,r=x<274?274:380
    const y=u=>height(side*u,southEnd)-.07
    const h=side<0?rise:rise*.83
    const spur=Math.sin(x*1.35+side)
    function point(row,v,t,color){
      const k=i+row*profile.length
      pos.setXYZ(k,side*x,v,t)
      new Color(color).toArray(colors,k*3)
    }
    point(0,-2,z-6,0x202429)
    point(1,Math.min(h*.48,3+spur*1.8),z,spur>0?0x554f46:0x414448)
    point(2,h*(.58+.19*spur),z+7+spur*5,spur<0?0x4a5630:0x897e51)
    point(3,h,z+11+h,spur<0?0x858440:0x44532f)
    point(4,MathUtils.lerp(y(l),y(r),(x-l)/(r-l)),southEnd,0x465139)
  }
  g.setAttribute('color',new Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new Uint16BufferAttribute(pos.count*2,2,true))
  g.computeVertexNormals()
  return g
}
