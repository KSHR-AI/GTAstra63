import * as T from 'three'
import {houses} from './victorians.js'
import {height} from './street-surface.js'

const iron=0x3c3937, lead=0x596063, zinc=0x818989, bronze=0xb48247
const sides=[-1,1]

// Origin at the centre of the flat roof. As in buildings(), the level
// floors are set by the doorstep, including on the two steep Hyde lots.
function lot(kit,index,x,z,sin=0){
  const house=houses[index],cos=1-Math.abs(sin)
  const y=height(x+cos*house.door+sin*5.55,z+cos*5.55-sin*house.door)+.16+1.12+3*house.rise+.351
  const place=(a,b,c)=>[x+a*cos+c*sin,y+b,z-a*sin+c*cos]
  function box(finish,color,a,b,c,w,h,d,roll=0){
    kit.box(finish,color,...place(a,b,c),w,h,d,0,sin*Math.PI/2,roll)
  }
  function turned(finish,color,a,b,c,r,R,h,n=8){
    kit.cyl(finish,color,...place(a,b,c),r,R,h,n)
  }
  function rod(color,r,...points){
    kit.tube('metal',color,r,points.map(p=>place(...p)),5)
  }
  // Separate vertices on every face keep the folds of flashing and
  // carved mouldings sharp. Bake shade into the recesses between them.
  const batches=new Map(),paint=new T.Color()
  function quad(finish,color,a,b,c,d,shade=1){
    if(!batches.has(finish))batches.set(finish,{points:[],colors:[],indices:[]})
    const {points,colors,indices}=batches.get(finish)
    const i=points.length/3
    paint.set(color)
    for(const [j,p] of [a,b,c,d].entries()){
      const k=shade[j]??shade
      points.push(...place(...p))
      colors.push(paint.r*k,paint.g*k,paint.b*k)
    }
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function submit(){
    for(const [finish,{points,colors,indices}] of batches){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(points,3))
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      g.setIndex(indices)
      kit.add(finish,0xffffff,g)
    }
  }
  return {...house,index,box,turned,rod,quad,submit}
}

function cornice(g){
  const {box,quad,trim,accent,index}=g
  // A drip edge and a second, coved lip below the existing fascia.
  box('metal',lead,0,.006,5.302,10.239,.067,.117)
  box('wood',trim,0,-.106,5.311,10.19,.047,.119)
  box('wood',accent,0,-.432,5.25,10.14,.08,.107)
  quad('wood',trim,[-5.07,-.4,5.289],[5.07,-.4,5.289],[5.07,-.28,5.384],[-5.07,-.28,5.384],[.41,.41,1,1])
  box('wood',trim,0,-.258,5.325,10.198,.062,.151)
  // Each existing corbel is 68 cm on centre. Twin cheeks step out of
  // the soffit to the edge of the overhang, flanking a dark slot.
  for(let i=0;i<=14;i++){
    const x=-4.79+9.58*i/14
    for(const dx of [-.078,.078]){
      const l=x+dx-.035,r=l+.07
      const profile=[[-.704,5.156],[-.623,5.23],[-.598,5.29],[-.477,5.29]]
      for(let j=1;j<profile.length;j++){
        const a=profile[j-1],b=profile[j]
        quad('wood',trim,[l,...a],[r,...a],[r,...b],[l,...b],[.58,.58,.99,.99])
      }
    }
    box('wood',trim,x,-.49,5.234,.252,.065,.17)
    if(i<14)box('wood',trim,x+.342,-.498,5.19,.123,.128,.206)
  }
  if(index>1)return
  // Carry the bands around both exposed corners, towards Hyde.
  const s=index===0?1:-1
  box('metal',lead,s*5.085,.006,.109,.087,.063,10.36)
  box('wood',trim,s*5.105,-.113,.104,.103,.058,10.358)
  box('wood',accent,s*5.101,-.411,.109,.083,.088,10.301)
  for(let j=0;j<14;j++){
    const z=3.259-j*.606
    box('wood',trim,s*5.151,-.54,z,.177,.163,.167)
    box('wood',trim,s*5.172,-.472,z,.207,.07,.246)
  }
}

function bayTrim(g){
  const {box,quad,bays,trim,accent,rise,wall,index}=g
  // Reeds on the two upright stiles of each canted bay end in
  // splayed capitals just under the lintel, clear of the sashes.
  for(const [cx,,width] of bays)for(const s of sides){
    const x=cx+s*width/2
    const levels=index===3||index===4?1:2
    for(let floor=0;floor<levels;floor++){
      const top=-.351-floor*rise
      const base=top-rise
      box('wood',accent,x,top-.512,5.006,.272,.064,.087)
      box('wood',trim,x,top-.253,5.022,.318,.071,.094)
      for(const dx of [-.05,0,.05]){
        const a=x+dx
        for(const u of sides){
          const l=Math.min(a,a+.022*u),r=Math.max(a,a+.022*u)
          const p=(v,y)=>[v,y,v===a?5.063:5.021]
          quad('wood',trim,p(l,base+.321),p(r,base+.321),p(r,top-.528),p(l,top-.528),[.55,.55,.87,.87])
        }
      }
      for(const u of sides){
        const a=x+.064*u,b=x+.14*u
        const left=[a,top-.489,5.044],right=[b,top-.321,5.073]
        const head=[x,top-.321,5.115],foot=[x,top-.489,5.06]
        if(u>0)quad('wood',trim,foot,left,right,head)
        else quad('wood',trim,left,foot,head,right)
      }
      box('wood',trim,x,base+.285,5.018,.284,.073,.085)
      if(floor===0){
        box('wood',index===5?accent:wall,x,base+.213,5.049,.116,.116,.044,Math.PI/4)
      }
    }
  }
}

// A turned wooden surround for 854's round attic light. The inner
// reveal stops just short of the two crossing glazing bars.
function oculus(g,x,y){
  const {quad,box,trim,accent}=g
  const rings=[[.612,5.125],[.572,5.23],[.512,5.266],[.458,5.202],[.421,5.238],[.369,5.224]]
  const pt=(i,[r,z])=>[x+r*Math.cos(i*Math.PI/12),y+r*Math.sin(i*Math.PI/12),z]
  for(let i=0;i<24;i++)for(let j=1;j<rings.length;j++){
    const a=rings[j-1],b=rings[j]
    quad('wood',j===4?accent:trim,pt(i,a),pt(i+1,a),pt(i+1,b),pt(i,b),j===3?.64:1)
  }
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2
    box('wood',trim,x+.54*Math.sin(a),y+.54*Math.cos(a),5.244,.139,.221,.11,-a)
  }
}

// The slope seen from Hyde on these three lots catches a low sun.
// Lap the slate courses with a lifted lower edge, a half-slate bond
// and a few warmer replacement slates among the blue-grey ones.
function slates(g,cx,half,h,end){
  const side=g.index===0?1:-1
  const rows=Math.ceil(Math.hypot(half,h)/.29)
  const count=Math.round((5.26-end)/.417)
  const slate=[0x49484c,0x504f51,0x544e4b,0x4b4b50,0x56555a,0x44434a,0x4e4c52]
  function pt(t,z,lip){
    return [cx+side*half*t,h*(1-t)+.145+lip,z]
  }
  for(let i=0;i<rows;i++){
    const u=i/rows,v=(i+1)/rows,offset=i%2*.5
    for(let j=0;j<count+offset;j++){
      const a=end+Math.max(0,(j-offset)/count)*(5.26-end)+.008
      const b=end+Math.min(1,(j+1-offset)/count)*(5.26-end)-.008
      const l=side===1?a:b,r=side===1?b:a
      const n=(i*17+j*13+i*j*3)%31
      const lip=.035+.00036*n
      g.quad('wall',slate[n%slate.length],pt(u,r,.009),pt(v,r,lip),pt(v,l,lip),pt(u,l,.009),[.58,1.09,1,.61])
    }
  }
}

function gable(g,cx,half,h){
  const {box,quad,turned,trim,accent,index}=g
  const end=index===5?-5.03:-1.27
  const pitch=h/half
  if(index!==3)slates(g,cx,half,h,end)
  for(const side of sides){
    const l=cx+Math.min(0,side*half),r=cx+Math.max(0,side*half)
    const pt=(x,[y,z])=>[x,h-Math.abs(x-cx)*pitch+y-.001,z]
    // Fold the bargeboard from the shade below the shingles up over
    // their leading edge. A narrow bead divides two shades of paint.
    const profile=[[-.217,5.128],[-.154,5.246],[-.109,5.246],[-.069,5.197],
      [-.026,5.285],[.038,5.303],[.069,5.366],[.143,5.366],[.185,5.292],[.16,5.078]]
    for(let i=1;i<profile.length;i++){
      const a=profile[i-1],b=profile[i]
      quad(i>7?'metal':'wood',i>7?lead:i===1||i===3?accent:trim,pt(l,a),pt(r,a),pt(r,b),pt(l,b),[.68,.68,1,1])
    }
    // Cut-out drops on the underside of the rake, following its slope.
    const count=Math.floor(half/.266)
    for(let i=1;i<count;i++){
      const x=l+(r-l)*i/count
      const p=(d,y)=>pt(x+d,[y,5.208])
      quad('wood',trim,p(-.103,-.128),p(0,-.298),p(.103,-.128),p(0,-.122),[.49,.86,.49,1])
    }
    const x=cx+side*(half-.146)
    box('wood',trim,x,.13,5.261,.427,.191,.269)
    box('wood',accent,x,.251,5.26,.468,.063,.293)
    box('wood',trim,x,.299,5.263,.502,.054,.314)
  }
  // Overlapping ridges of folded, oxidised metal.
  const pieces=Math.ceil((5.32-end)/.57)
  for(let i=0;i<pieces;i++){
    const a=end+i*(5.32-end)/pieces,b=end+(i+1)*(5.32-end)/pieces
    const ring=[[-.247,h+.182-.247*pitch],[-.072,h+.216],[.072,h+.216],[.247,h+.182-.247*pitch]]
    for(let j=1;j<ring.length;j++){
      const p=ring[j-1],q=ring[j]
      const at=([dx,y],z,lift)=>[cx+dx,y+lift,z]
      quad('metal',i%4===2?zinc:0x6b7576,at(p,b,.037),at(q,b,.037),at(q,a,0),at(p,a,0),[1,1,.51,.51])
    }
  }
  if(index===5){
    oculus(g,cx,h*.384-.001)
  }else{
    const cy=h*.384-.001
    box('wood',trim,cx,cy-.398,5.222,.93,.092,.224)
    box('wood',trim,cx,cy+.406,5.218,.95,.091,.215)
    box('wood',accent,cx,cy+.48,5.226,1.03,.058,.226)
    for(const s of sides)box('wood',trim,cx+s*.354,cy,5.221,.084,.738,.09)
    turned('wood',trim,cx,h+.414,5.188,.119,.079,.171)
    turned('brass',bronze,cx,h+.54,5.188,.043,.116,.104)
  }
}

// Raised joints turn the corner at alternating half-bricks. One face
// per stretcher lets the pale mortar bed show through the gaps.
function courses(g,x,z,b,t,w,d){
  const palette=[0x914834,0xaa6045,0xa5553e,0x844737,0xb66a50,0x9b523c,0x984633]
  const rows=Math.round((t-b)/.097)
  for(const side of sides)for(const front of [true,false]){
    const span=front?w:d
    const p=(u,y)=>front?[x+side*u,y,z+side*(d/2+.009)]:[x+side*(w/2+.009),y,z-side*u]
    const step=span/Math.round(span/.26)
    for(let j=0;j<rows;j++){
      const y=b+j*(t-b)/rows,h=(t-b)/rows-.012
      const offset=(j+Number(front))%2*.5
      for(let k=0;k<Math.round(span/step)+offset;k++){
        const a=Math.max(-span/2,(k-offset)*step-span/2)+.005
        const c=Math.min(span/2,(k+1-offset)*step-span/2)-.005
        const tint=palette[(j*j+7+j*3+k*5+j*k+side)%palette.length]
        g.quad('wall',tint,p(a,y),p(c,y),p(c,y+h),p(a,y+h),[.79,.72,.89,1])
      }
    }
  }
}

function chimney(g){
  const {box,turned,index}=g
  // The existing stack has two iron throats over a brick crown.
  const x=index%2?-3.52:3.53,z=-1.735,t=2.049+index%3*.357
  box('metal',lead,x,.103,z,1.02,.22,1.165)
  box('metal',zinc,x,.235,z,.816,.067,.966)
  if(index===0||index===1){
    box('wall',0x936f5a,x,(t-.046)/2,z,.742,t-.51,.884)
    courses(g,x,z,.26,t-.288,.742,.884)
  }
  box('wall',0xb08b70,x,t-.149,z,.852,.069,1.013)
  box('wall',0x664133,x,t-.035,z,.829,.073,.97)
  box('wall',0xa6947e,x,t+.184,z,.963,.072,1.108)
  for(const s of sides){
    const u=x+s*.19
    const clay=index===1||index===2?0xad684d:0x846352
    turned('wall',clay,u,t+.451,z+.105,.132,.193,.5)
    turned('wall',clay,u,t+.695,z+.105,.172,.171,.094)
    turned('matte',iron,u,t+.744,z+.105,.121,.121,.011)
  }
}

function slopeStack(g){
  // A second stack through the near pitch of 850. The lower folds
  // of the lead apron sit flat on the slates, including the high side.
  const [cx,half,h]=g.gables[0]
  const x=.701,z=3.13,t=3.73,pitch=h/half
  const foot=u=>.145+(u-cx+half)*pitch
  const {quad,box,turned}=g
  box('wall',0xa58272,x,(t+.367)/2,z,.796,t-.367,.916)
  courses(g,x,z,foot(x-.397),t-.331,.796,.916)
  for(const s of sides){
    const p=(u,v,w)=>[x+s*u,foot(x+s*u)+v,z+s*w]
    quad('metal',lead,p(-.531,.052,.633),p(.531,.052,.633),p(.415,.277,.475),p(-.415,.277,.475),[.82,1,.62,.39])
    quad('metal',zinc,p(.531,.052,.633),p(.531,.052,-.633),p(.415,.277,-.475),p(.415,.277,.475),[.77,.97,.57,.43])
  }
  box('wall',0x804733,x,t-.276,z,.872,.128,.992)
  box('wall',0xa9573c,x,t-.202,z,.941,.083,1.061)
  box('wall',0x794335,x,t-.107,z,.911,.122,1.042)
  box('wall',0xb39279,x,t-.016,z,1.06,.116,1.18)
  for(const s of sides){
    const u=x+s*.192
    turned('wall',0x985338,u,t+.117,z,.165,.185,.15)
    turned('matte',iron,u,t+.249,z,.126,.127,.119)
    turned('metal',lead,u,t+.331,z,.109,.199,.081)
  }
}

function clerestory(g){
  // 850's roof lantern is already in roofline(). Fit a weathered
  // copper frame and ribs to its tapered hip, leaving the panes inset.
  const x=-2.58,z=1,w=2.73,d=2.42+158/255
  const {box,quad,rod}=g
  const copper=0x51746a
  box('wood',0x6d6359,x,.388,z,w,.116,d)
  box('wood',0xe0cbaa,x,.464,z,w+.069,.073,d+.069)
  box('wood',0xb9ac93,x,1.594,z,w+.042,.143,d+.042)
  box('metal',copper,x,1.657,z,w+.218,.079,d+.218)
  for(const s of sides){
    for(const front of [true,false]){
      const span=(front?w:d)-.18,run=(front?d:w)-.18
      const pt=(u,y,v)=>front?[x+s*u,y,z+s*v]:[x+s*v,y,z-s*u]
      function mullion(u,y,l,a,b){
        box('wood',0xc7b99c,...pt(u,y,run/2+.05),front?a:b,l,front?b:a)
      }
      for(let i=0;i<=4;i++){
        const a=span*(i/4-.5),b=a+span/4
        mullion(a,1.002,1.089,i===0||i===4?.112:.054,.078)
        if(i===4)break
        const pane=(u,y)=>pt(u,y,run/2+.013)
        quad('ceramic',[0x57747a,0x7c9196,0x687e85,0x5b6d72][i],
          pane(a,.489),pane(b,.489),pane(b,1.554),pane(a,1.554),[.24,.35,1.16,.81])
        const rib=u=>pt(a*(span+.31)/span*u,1.665+(1-u)*.87/.52,(run+.31)*u/2)
        rod(zinc,.024,rib(1),rib(.48))
      }
      mullion(0,1.193,.047,span,.069)
    }
  }
  box('metal',zinc,x,2.546,z,(w+.13)*.48+.064,.087,(d+.13)*.48+.064)
}

function parapet(g){
  const {box,trim,accent,turned}=g
  box('wood',trim,0,.591,4.6,9.129,.126,.618)
  box('wood',accent,0,.429,4.848,8.944,.044,.028)
  for(const s of sides){
    const x=4.264*s
    box('wood',trim,x,.47,4.627,.518,.94,.622)
    box('wood',accent,x,.91,4.627,.621,.139,.706)
    turned('wall',trim,x,1.12,4.627,.052,.207,.291)
    box('wood',trim,.56+s*1.358,.997,4.833,.154,.749,.132)
  }
  box('wood',trim,.56,1.542,4.6,3.311,.064,.623)
  for(let i=-3;i<=3;i++)box('wood',trim,.56+i*.317,.985,4.852,.204,.204,.094,Math.PI/4)
}

// On 821 the stair headhouse has a maintenance ladder on the Hyde
// return. Hook both rails over the roof, clear of the projecting cap.
function headhouse(g){
  const {box,rod}=g
  const x=1.47+4.28/2,h=1.89+.74*192/255+.22
  for(const z of [1.39,1.91]){
    rod(lead,.033,[x+.29,.04,z],[x+.29,h+.45,z],[x+.17,h+.59,z],
      [x-.067,h+.59,z],[x-.18,h+.45,z],[x-.18,h,z])
    for(const y of [.39,h-.6])box('metal',iron,x+.136,y,z,.286,.059,.075)
  }
  for(let i=0;i<9;i++)rod(zinc,.025,[x+.29,.245+i*.3,1.39],[x+.29,.245+i*.3,1.91])
  // A single old TV aerial on the far end of the same roof.
  box('metal',lead,.23,h+.048,.34,.383,.129,.344)
  rod(lead,.035,[.23,h,.34],[.23,h+1.95,.34])
  rod(zinc,.021,[-.51,h+1.808,.34],[1.16,h+1.808,.34])
  for(let i=0;i<5;i++){
    const u=-.439+i*.367,r=.77-.11*i
    rod(zinc,.016,[u,h+1.835,.34-r],[u,h+1.835,.34+r])
  }
}

// On 850 the west-facing windows look down the full grade. A shallow
// iron balcony spans the two parlour lights. Keep it above the lower
// window heads and inside the projection of the existing entrance steps.
function hydeBalcony({box,quad,rod,turned,rise}){
  const deck=.1
  const base=-.351-2*rise+deck
  const rail=0x213c3e, rim=0x53716b
  const left=-1.22,right=2.54,mid=(left+right)/2
  const point=(z,h,d=.54)=>[-4.99-d,base+h,z]
  // Painted iron has a broad highlight. Thin bare metal here glints
  // along the whole handrail as the observer walks past.
  const bar=(z,h,d,w,t,depth,tint=rail)=>box('matte',tint,...point(z,h,d),depth,t,w)

  // Fit a glazed leaf to the uphill opening of this particular lot. The
  // upper panes belong to the house, so they retain the room lighting and
  // reflection. A built-up fielded panel caps the old projecting sill.
  const opening=1.677, cream=0xffe6be, enamel=0x26575b
  bar(opening,.353,.121,1.36,.571,.252,enamel)
  bar(opening,.369,.254,1.022,.323,.022,cream)
  bar(opening,.369,.267,.959,.258,.025,0x41716a)
  bar(opening,.657,.179,1.372,.072,.161,enamel)
  bar(opening,.084,.171,1.374,.062,.219,cream)
  for(const side of sides){
    bar(opening+side*.562,1.562,.164,.115,1.876,.074,enamel)
    bar(opening+side*.643,1.293,.157,.052,2.39,.106,cream)
  }
  bar(opening,1.573,.101,.048,1.763,.041,enamel)
  bar(opening-.551,1.047,.212,.073,.225,.031,bronze)
  bar(opening-.507,1.048,.253,.161,.038,.074,0xd7a759)

  bar(mid,0,.275,3.86,.111,.59)
  bar(mid,.042,.56,3.9,.043,.052,rim)
  bar(mid,.18,.54,3.8,.049,.04)
  bar(mid,.96,.54,3.82,.058,.074,rim)
  bar(mid,.834,.54,3.8,.032,.034)
  for(const z of [left,right]){
    for(const y of [.18,.96])bar(z,y,.265,.043,.052,.546)
    for(const d of [.13,.34])bar(z,.5,d,.031,.97,.029)
  }
  for(let i=0;i<=20;i++){
    const z=left+(right-left)*i/20
    if(i%5===0){
      bar(z,.524,.54,.059,1.011,.059)
      bar(z,1.026,.54,.088,.065,.088,bronze)
      bar(z,-.356,.058,.091,.666,.113)
      rod(rail,.033,point(z,-.628,.074),point(z,-.34,.207),point(z,-.064,.504))
    }else{
      bar(z,.5,.54,.039,.956,.042)
      if(i%5===1 || i%5===4)continue
      const tip=point(z,.708),foot=point(z,.324)
      for(const s of sides){
        const a=point(z+s*.083,.516)
        const b=point(z+s*.036,.516)
        const motif=[foot,a,tip,b]
        if(s<0)motif.reverse()
        quad('matte',rim,...motif)
        quad('matte',rail,...motif.reverse())
      }
    }
  }
  // A dwarf citrus in the sheltered downhill corner, clear of the door.
  // The crown grows above the rail. Broad leaves read from the street.
  const stem=(h,d=.31,z=-.922)=>point(z,h,d)
  turned('matte',0x934928,...stem(.232),.174,.123,.354,8)
  turned('matte',0xbf7045,...stem(.395),.188,.188,.074,8)
  turned('matte',0x483527,...stem(.434),.164,.164,.011,8)
  turned('wood',0x574032,...stem(.97),.018,.028,1.071,6)
  for(let i=0;i<47;i++){
    const a=i*2.4,k=i/46,span=.112+.169*Math.sin(k*Math.PI)
    const y=.823+k*.672,h=.198*Math.sin(i*4.1)+k*.136
    const leaf=(t,w,dy)=>stem(y+dy,.31+span*t*Math.cos(a)-w*Math.sin(a),
      -.922+span*t*Math.sin(a)+w*Math.cos(a))
    const blade=[leaf(0,0,0),leaf(.56,.066,h*.64+.036),leaf(1,0,h),leaf(.59,-.065,h*.64)]
    const dye=[0x718137,0x46652f,0x2e5c31,0x698947][i%4]
    quad('matte',dye,...blade,[.26,.81,1,.62])
    quad('matte',dye,blade[0],blade[3],blade[2],blade[1],[.24,.59,1,.75])
    if(i%11===4)turned('matte',0xe3ae3d,...leaf(.88,0,h*.9-.026),.039,.028,.076,5)
  }
  // Uneven drops and scalloped hems on the canvas roller shades. The
  // three rails line up with the windows on the top storey.
  for(const [z,drop] of [[-3.247,.58],[-.36,.76],[1.677,.45]]){
    const head=rise+2.69-deck
    bar(z,head,.142,1.52,.122,.304)
    bar(z,head-drop,.511,1.484,.036,.047,bronze)
    for(const s of sides){
      const end=z+s*.704
      rod(rail,.018,point(end,head-drop-.31,.065),point(end,head-drop,.509))
    }
    for(let j=0;j<9;j++){
      const a=z-.729+j*.162,b=a+.162
      const dye=j%2 ? 0xffe5b1 : 0x265753
      const l=point(a,head-drop,.535),r=point(b,head-drop,.535)
      const p=point(a,head,.137),q=point(b,head,.137)
      quad('wood',dye,l,r,q,p,[1,1,.58,.58])
      quad('wood',dye,r,l,p,q,.47)
      quad('wood',dye,point(a,head-drop-.108,.535),point(b,head-drop-.108,.535),r,l)
      quad('wood',dye,point(a+.045,head-drop-.157,.535),point(b-.045,head-drop-.157,.535),
        point(b,head-drop-.108,.535),point(a,head-drop-.108,.535),.84)
    }
  }
}

export function hillRoofs(kit,openBay=false){
  for(const g of [
    lot(kit,0,-19.6,40.4),lot(kit,1,19.6,40.4),
    lot(kit,2,-30,40.4),lot(kit,5,30,40.4),
    lot(kit,3,-19.6,30,1),lot(kit,4,19.6,30,-1)
  ]){
    if(openBay&&g.index===2)continue
    cornice(g)
    bayTrim(g)
    chimney(g)
    for(const dims of g.gables)gable(g,...dims)
    if(!g.gables.length)parapet(g)
    if(g.index===2)headhouse(g)
    if(g.index===1){
      hydeBalcony(g)
      slopeStack(g)
      clerestory(g)
    }
    g.submit()
  }
}
