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
    span(near,crest,0x817862,.75,slope)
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
    const x=side*149.7,y=side>0?21.68:24.22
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
