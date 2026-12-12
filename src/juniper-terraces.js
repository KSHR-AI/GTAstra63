import {BufferGeometry,Color,Float32BufferAttribute,Uint16BufferAttribute,MathUtils} from 'three'
import {bankFinish,bankV,reservoirBank,sideBank,sideGrade,cornerPlinth,inlet} from './reservoir-bank.js'
import {height} from './street-surface.js'
import {southEnd,southWidth,southStreets} from './south-ridge.js'

// The lower cross street sits in a saddle. Fold the terraces back up
// over the existing coastal range, leaving patches of its slopes exposed.
function grade(x,z){
  const run=z-southEnd
  const blend=MathUtils.smoothstep(run,0,75)
  const rise=MathUtils.smoothstep(run,26,198)
  const shoulder=MathUtils.smoothstep(-x,12,90)
  const ridge=27+rise*46+shoulder*(12-23*rise)+6*Math.sin(x*.049+run*.023)
  const street=26.9+.21*Math.max(0,run-31)
  const cross=MathUtils.smoothstep(Math.abs(x),12,46)
  const paved=MathUtils.lerp(street,ridge,Math.max(cross,MathUtils.smoothstep(run,94,151)))
  return MathUtils.lerp(height(x,z)-.07,paved,blend)
}

// Odd U values below 512 encode bay counts. V packs the style and
// storeys down from the roof. IDs 0–23 are houses, 24–30 offices and
// 31 the lenses on utility poles.
export const terraceUV=`vec3((code.x-1.)/16.,mod(code.y,2048.)/32.,-2.-floor(code.y/2048.))`

// Reuse the sashes at their actual projected mip level. Filter the borders
// in cell space before repeating, including where a window is subpixel.
export const terraceFinish=`
  ${bankFinish}
  if(cellId < -32.5){
    occupant=vec3(2.7,1.65,.65);
  }else if(cellId < -1.5){
    float id=round(-cellId-2.);
    bool office=id>=24.;
    vec2 grid=frontage.xy, p=fract(grid)-.5;
    vec2 aa=clamp(fwidth(grid)*.55,.001,.48);
    vec2 size=office?vec2(.376,.33):vec2(.265+.045*mod(id,3.),.29);
    vec2 d=abs(p)-size;
    vec2 inside=1.-smoothstep(-aa,aa,d);
    float pane=inside.x*inside.y;
    vec2 frame=1.-smoothstep(-aa,aa,d-vec2(.042,.036));
    vec2 recess=1.-smoothstep(-aa,aa,abs(p-vec2(.023,.063))-size-vec2(.055,.05));
    vec2 room=floor(grid)+id*vec2(13.,29.);
    vec3 hash=fract(room.xyx*vec3(.1031,.11369,.13787));
    hash+=dot(hash,hash.yzx+19.19);
    float seed=fract((hash.x+hash.y)*hash.z);
    float sash=floor(fract(seed*7.39)*8.);
    vec2 origin=vec2(mod(sash,4.),floor(sash/4.));
    vec2 local=clamp(.5+.5*p/size,0.,1.);
    vec2 st=(origin+.04+.92*local)*.25;
    vec2 scale=.115/size;
    vec3 glass;
    vec3 wall=diffuseColor.rgb;
    wall*=1.-.42*recess.x*recess.y;
    wall*=.42+.58*smoothstep(.0,.32,grid.y);
    if(!office){
      glass=textureGrad(juniperAtlas,st,clamp(dFdx(grid)*scale,-.04,.04),
        clamp(dFdy(grid)*scale,-.04,.04)).rgb;
      float ledge=1.-smoothstep(.015,.038+aa.y,abs(p.y-.352));
      wall=mix(wall,vec3(.62,.54,.43),ledge*.36);
    }
    vec3 trim=office?wall*.68:mix(wall,vec3(.63,.56,.45),.49);
    wall=mix(wall,trim,frame.x*frame.y);
    if(office){
      glass=vec3(.024,.061,.125)*(.68+seed*.57);
      if(id==30.){
        float stripe=smoothstep(.23,.49,abs(p.y));
        wall=mix(vec3(.035,.105,.20),vec3(.34,.46,.61),stripe);
      }
    }
    float distanceFade=smoothstep(45.,288.,length(vViewPosition));
    diffuseColor.rgb=mix(mix(wall,glass,pane),vec3(.08,.13,.20),distanceFade*(office?.21:.55));
    if(office)diffuseColor.rgb*=.51+.68*smoothstep(52.,155.,juniperPosition.y);
    float twilight=4.*juniperNight*(1.-juniperNight)*distanceFade;
    float lit=step(office?.79:.69,seed)*pane*(1.-.48*distanceFade);
    occupant=lit*(1.+twilight*1.7)*(office?vec3(.79,.67,.49):vec3(1.,.53,.19))*
      (office?.62:.18+smoothstep(.02,.31,glass.g));
  }
`

// Against the cool headlands, keep a blue-grey silhouette on distant
// masonry at dusk. Limit this finish to the background, taper it out in
// fog and retain the warm colour of occupied windows.
export const terraceTint=`
  #ifdef USE_FOG
    float dusk=4.*juniperNight*(1.-juniperNight);
    if(dusk>0. && juniperPosition.z>512.){
      float distanceTint=smoothstep(140.,530.,vFogDepth)*(1.-smoothstep(.72,1.,vFogDepth/fogFar));
      float tint=dusk*distanceTint*smoothstep(350.,950.,fogFar);
      float shade=clamp(.83+diffuseColor.g,.8,1.21);
      vec3 pigment=vec3(.43,.59,.84)*shade;
      gl_FragColor.rgb*=mix(vec3(1.),pigment,tint*(1.-min(1.,occupant.r)));
    }
  #endif
`

const paint=[0x758c8f,0xc4ab8e,0x995e4d,0xc4bca2,0xa17962,0x70847a,0x977471,0xc69b6a]
const trim=0xd5c5a8,zinc=0x45464a

function panels(submit){
  const tint=new Color()
  const positions=[],colors=[],uv=[],indices=[]
  function quad(a,b,c,d,color,shade=1,bays=0,floors=0,id=0){
    const start=positions.length/3
    tint.set(color)
    positions.push(...a,...b,...c)
    if(d)positions.push(...d)
    for(let i=0;i<(d?4:3);i++){
      const s=i<2?shade:1
      colors.push(tint.r*s,tint.g*s,tint.b*s)
      if(bays)uv.push(1+(i===1||i===2?16*bays:0),id*2048+(i<2?32*floors:0))
      else uv.push(0,bankV(id,i<2))
    }
    indices.push(start,start+1,start+2)
    if(d)indices.push(start,start+2,start+3)
  }
  function flush(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(positions,3))
    g.setAttribute('color',new Float32BufferAttribute(colors,3))
    g.setAttribute('uv',new Uint16BufferAttribute(uv,2,true))
    g.setIndex(indices)
    g.computeVertexNormals()
    submit(g)
    positions.length=colors.length=uv.length=indices.length=0
  }
  return {quad,flush,positions}
}

export function sideBanks(submit){
  const {quad,flush}=panels(submit)
  for(const side of [-1,1]){
    sideBank(quad,side)
    submit(inlet(side))
  }
  flush()
}

// Submit static chunks to the existing scenery draw. A south-facing
// camera cannot see the back or underside of any of the southern blocks.
export function terraces(submit){
  const {quad,flush,positions}=panels(submit)
  function face(x,z,u,v,y,h,color,id,columns){
    const bays=id===undefined?0:columns??Math.max(1,Math.round(Math.hypot(x-u,z-v)/2.95))
    quad([x,y,z],[u,y,v],[u,y+h,v],[x,y+h,z],color,bays?.26:.76,bays,Math.round(h/3.18),id)
  }
  function block(x,z,w,d,y,h,color,id,back=false,detailedHouse=false){
    const l=x-w/2,r=x+w/2,f=z-d/2,b=z+d/2,t=y+h
    face(r,f,l,f,y,h,color,detailedHouse?undefined:id)
    face(l,f,l,b,y,h,color,id)
    face(r,b,r,f,y,h,color,id)
    if(back)face(l,b,r,b,y,h,color,id)
    // Detailed houses have a wider cornice covering the entire roof.
    // Above the highest playable sightline, roof planes face away.
    if(!detailedHouse && t<65)quad([l,t,b],[r,t,b],[r,t,f],[l,t,f],id===undefined?color:zinc)
  }

  // A coarser grid under the roofs funds the extra silhouette geometry.
  // Match the edge samples between the two corners of Reservoir Avenue.
  function strip(l,r,f,b,color,shade=1){
    const p=(x,z)=>[x,grade(x,z),z]
    quad(p(l,b),p(r,b),p(r,f),p(l,f),color,shade)
  }
  const widths=[12,24,36,48,60,72,84,96,108,120,southWidth,160,208,274,380]
  reservoirBank(quad,grade,[...widths.map(x=>-x).reverse(),...widths])
  const depths=[521,547,577,594,634,688]
  for(let i=1;i<depths.length;i++){
    const f=depths[i-1],b=depths[i]
    if(i>1)for(const s of [-1,1]){
      let u=12
      for(const x of widths.slice(1)){
        strip(s<0?-x:u,s<0?-u:x,f,b,0x454339,.87)
        u=x
      }
    }
    if(i>3){
      strip(-12,12,f,b,0x514e4a)
      continue
    }
    // Level the pavement across the hill, with a shaded parking lane,
    // gutter and narrow paired lines climbing to the next cross street.
    strip(-.1,.1,f,b,0x35353a)
    for(const s of [-1,1]){
      let u=.1
      for(const [x,color] of [[.24,0xc99436],[3.8,0x38393c],[5.8,0x313033],[6.1,0x55504a],
        [6.36,0xab9b80],[9.7,0x645d59],[12,0x403934]]){
        strip(s<0?-x:u,s<0?-u:x,f,b,color)
        u=x
      }
    }
  }
  flush()

  // Rails sit behind the existing coping at the five street ends. Leave
  // the view through them open so they read as an overlook, not a ramp.
  const iron=0x293536
  for(const center of southStreets){
    const z=southEnd+.55
    for(let i=-2;i<=2;i++){
      const x=center+i*4,y=height(x,z)
      block(x,z,.12,.12,y+.54,.81,iron)
      if(i===2)continue
      const end=height(x+4,z)
      quad([x+4,end+1.21,z],[x,y+1.21,z],[x,y+1.31,z],[x+4,end+1.31,z],iron)
      quad([x,y+1.31,z],[x+4,end+1.31,z],[x+4,end+1.31,z-.09],[x,y+1.31,z-.09],0x455257)
    }
  }
  flush()

  // Distribution poles just beyond the crest. Keep the span thin, with
  // a shallow sag between attachments and no separate line material.
  function pole(x,z){
    const y=grade(x,z)
    block(x,z,.24,.24,y-.4,10.8,0x4e392b)
    block(x,z-.09,2.56,.14,y+9.66,.16,0x45362e)
    block(x,z-.32,.77,.74,y+7.4,.22,zinc)
    face(x+.29,z-.7,x-.29,z-.7,y+7.15,.26,trim,31)
  }
  for(const z of [544,573])pole(-7.5,z)
  const poles=[-86,-47,-8,8,46,85]
  for(const x of poles)pole(x,517)
  for(const [i,x] of poles.entries()){
    if(!i)continue
    const l=poles[i-1],a=grade(l,517),b=grade(x,517)
    for(const h of [9.76,8.96]){
      function wire(j,offset){
        const t=j/6
        return [l+(x-l)*t,a+(b-a)*t+h+offset-(x-l)*.12*t*(1-t),517]
      }
      for(let j=0;j<6;j++)quad(wire(j+1,0),wire(j,0),wire(j,.055),wire(j+1,.055),0x29282a)
    }
  }
  flush()

  // Parked silhouettes climb the grade in the two curb lanes.
  for(const [x,z,color] of [[4.75,533,0x783c2b],[-4.7,545,0x989995],[4.7,560,0x47555d]]){
    const start=positions.length
    const y=grade(x,z)
    block(x,z,1.86,4.6,y-.14,.48,0x1a1819)
    block(x,z,1.84,4.5,y+.34,.61,color)
    block(x,z,1.54,2.61,y+.95,.49,0x202e37)
    block(x,z,1.58,2.63,y+1.44,.09,color)
    face(x+.27,z-2.28,x-.27,z-2.28,y+.49,.17,trim)
    for(const s of [-1,1])face(x+s*.62+.2,z-2.28,x+s*.62-.2,z-2.28,y+.7,.13,0x9b2718)
    // Align the sill to the same linear segment used by the road mesh.
    const f=z<547?521:547,b=z<547?547:577
    for(let i=start;i<positions.length;i+=3){
      positions[i+1]+=MathUtils.lerp(grade(x,f),grade(x,b),(positions[i+2]-f)/(b-f))-y
    }
  }
  flush()

  // Narrow lots with projecting angled bays, stepped cornices and roof vents.
  function house(x,z,w,d,floors,id,near){
    const base=grade(x,z-d/2),top=base+floors*3.18
    const color=paint[id%8],front=z-d/2
    block(x,z,w,d,base-9.54,top-base+9.54,color,id,false,near)
    if(near){
      face(x+w/2,front-.02,x-w/2,front-.02,base-2,2.8,0x554d45)
      for(const u of [x-w*.235,x+w*.235]){
        const a=w*.196,b=a-.77
        const path=[[a,0],[b,-.84],[-b,-.84],[-a,0]]
        for(let i=1;i<path.length;i++){
          const [l,f]=path[i-1],[r,g]=path[i]
          face(u+l,front+f,u+r,front+g,base+1,top-base-1,color,(id+i+(u>x?4:0))%24,i===2?2:1)
        }
        face(u+a,front-.9,u-a,front-.9,top-.22,.26,trim)
        face(u+a,front-.9,u-a,front-.9,base+.79,.27,trim)
      }
      block(x,z,w+.46,d+.52,top,.32,trim)
      face(x+w/2,front-.16,x-w/2,front-.16,top+.32,.18,zinc)
      block(x+w*.34,z-2,.78,1.14,top+.5,2.7,0x814b3a)
    }
    if(id%3===1 || (near&&id%5===0)){
      const y=top+(near?.32:0),h=near?2.8:2.1
      const a=[x-w/2,y,front],b=[x+w/2,y,front]
      const c=[x+w*.29,y+h,front+3],e=[x-w*.29,y+h,front+3]
      quad(b,a,e,c,0x5f5551)
      quad(a,[a[0],y,front+d],[e[0],y+h,front+d],e,zinc)
      quad([b[0],y,front+d],b,c,[c[0],y+h,front+d],zinc)
      quad(e,[e[0],y+h,front+d],[c[0],y+h,front+d],c,zinc)
    }else if(id%2===0)block(x-2,z+1,4.7,5,top,2.2,0x77695e)
  }
  for(const side of [-1,1]){
    for(let row=0;row<6;row++){
      const pitch=12+row*1.2
      for(let j=0;j<11;j++){
        const id=(row*11+j*13+j*j*3+(side>0?4:17))%21
        const x=side*(12+pitch*(j+.5)+Math.floor(j/4)*7)
        const z=531+row*32+2*Math.sin(id*7+row)
        const floors=row===0?2+id%2:2+(id+row)%3
        house(x,z,pitch-1.2,17+row*2,floors,id,row===0&&j<8)
      }
      flush()
    }
  }
  for(let i=0;i<4;i++)house(i%2?-1:1,598+i*29,20,16,2+i%2,3*i+1,false)
  flush()

  // The old first pair stood below the waterline. Begin on the quay,
  // preserving the original indices, colours and heights uphill.
  for(const side of [-1,1]){
    for(let row=0;row<2;row++){
      for(let i=1;i<8;i++){
        const x=side*(161+row*34+4*Math.sin(i*5)),z=363+20*i
        const id=(i*13+row*7+(side>0?1:5))%23
        const top=height(x,z)-46*(1-MathUtils.smoothstep(z,311,438))+9+id%4*3+row*5
        // Keep the roofline. End glazing on the same bench as the yard.
        const base=i===7&&!row?cornerPlinth(side)-.12:sideGrade(side,Math.abs(x)-9.5,i)-.14
        if(i>=6){
          // The last two lots slope across the depth of each house.
          const foot=(u,v,a,b)=>face(u,v,a,b,base-5,5,0x665b4d)
          const l=x-9.5,r=x+9.5,f=z-8.5,b=z+8.5
          foot(r,f,l,f)
          foot(l,f,l,b)
          foot(l,b,r,b)
          foot(r,b,r,f)
        }
        block(x,z,19,17,base,top-base,paint[id%8],id,true)
        if(!row&&i>=2&&i<=5){
          // Double doors under a sloping metal hood, in
          // the third or fourth bay at the head of the outside stair.
          const door=z+(id%2?1:-1)*17/12
          const at=(depth,u,h)=>[x-side*(9.5+depth),base+h,door+side*u]
          const panel=(d,w,h,color)=>quad(at(d,-w,0),at(d,w,0),at(d,w,h),at(d,-w,h),color,.62)
          panel(.035,1.24,2.8,trim)
          panel(.063,.98,2.57,0x302d2a)
          for(const u of [-.46,.46])quad(at(.085,u-.35,1),at(.085,u+.35,1),
            at(.085,u+.35,2.39),at(.085,u-.35,2.39),0x48606a)
          quad(at(1.64,-1.55,2.52),at(1.64,1.55,2.52),at(0,1.55,2.94),at(0,-1.55,2.94),0x42635b)
        }
        if(id%2)block(x,z,7,9,top,2.3,zinc,undefined,true)
        face(x-side*9.7,z-8.6*side,x-side*9.7,z+8.6*side,top-.32,.35,trim)
      }
      flush()
    }
  }

  // An offset second rank shows through the notches in the first. Keep
  // the tallest spires close to the vanishing point of the approach.
  const highrise=[0x72848d,0x877c72,0x526a78,0xa59989,0x6b757e]
  for(const [row,heights] of [
    [94,87,103,84,101,90,86,110,87,109,92,84,94],
    [95,112,132,96,119,93,121,154,112,126,105,95,110]
  ].entries()){
    for(const [i,h] of heights.entries()){
      const id=row*13+i,x=(i-6)*34+row*14,z=745+row*94+id%3*12
      const w=24+id%4*2,paint=highrise[id%5]
      if(row===1&&i===7){
        // Bowed glass crown, faceted only on its visible arc.
        for(let j=0;j<8;j++){
          const p=k=>[x+17*Math.cos(k*Math.PI/8),z-17*Math.sin(k*Math.PI/8)]
          face(...p(j),...p(j+1),47,h-47,0x497d90,30,3)
        }
        block(x,z,21,21,h,6,0x708a97,28)
        continue
      }
      block(x,z,w,28,40,h-40,paint,24+id%7)
      if(id%3!==0)block(x,z,w*.72,21,h,9,paint,24+id%7)
      if(id%2)block(x,z,w*.45,15,h+(id%3?9:0),4,zinc)
    }
    flush()
  }
  // Limestone pyramid with two projecting shafts and a thin mast.
  const x=-41,z=798
  for(const side of [-1,1]){
    block(x+side*13,z,6,16,64,54,0xb4aea2,25)
    block(x+side*10,z,3,12,114,21,0xb4aea2,25)
  }
  const base=19,peak=187
  const corner=(j,r,y)=>[x+[1,-1,-1,1][j%4]*r,y,z+[-1,-1,1,1][j%4]*r]
  for(let i=0;i<4;i++){
    for(let j=0;j<4;j++){
      const r=base-j*4.5,y=50+j*(peak-50)/4,t=y+(peak-50)/4
      quad(corner(i,r,y),corner(i+1,r,y),corner(i+1,r-4.5,t),corner(i,r-4.5,t),0xc6bfaa,.93,14-j*3,10,24)
    }
  }
  block(x,z,1.4,1.4,peak,9,trim)
  flush()
}
