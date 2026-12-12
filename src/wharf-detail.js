// Insets around the glazing, menu boards and badges keep mipmap bleed off
// the painted letters. All of these fit in the bottom 512px of the shed map.
export const glass=i=>[5+i*341,1542,331,322]
export const cloth=[6,1879,146,162]
export const menu=fish=>[fish?164:346,1877,174,166]
const badge=fish=>[fish?528:682,1877,146,166]
const price=(fish,i)=>[836+i*64,fish?1876:1964,56,80]
const light=[7,996,21,15]

const ivory='#fff3d4',brass='#dba65b',blue='#173e49',green='#394c2e',wood='#b48253'
const dark='#283032',rust='#874632',slate='#1d3031',white='#ffffff'

// The shopfront, open serving hatches and returns all look into the same
// three bays. The catch, the greengrocer and the back room have different
// displays. Merchandise on the outside of the glass lives in the trim mesh.
export function paintMarket({c,rand,fill,line,ellipse,wash}){
  function label(text,x,y,w,font,col=ivory){
    c.font=font
    c.fillStyle=col
    c.textAlign='center'
    c.fillText(text,x,y,w)
  }
  const oranges=['#a53318','#eba632','#cc4326','#c97616','#95ac4b']
  for(let i=0;i<3;i++){
    c.save()
    c.translate(i*341,1536)
    c.beginPath()
    c.rect(0,0,341,336)
    c.clip()
    wash(0,0,341,336,'#13222a','#69462f')
    for(let x=0;x<341;x+=19){
      fill(x,0,17,336,'#fbe0b80e')
      fill(x+1,0,1,336,'#fef4cd22')
    }
    if(i===0){
      // Chalkboard, tin splashback and the high shelf of enamel crocks.
      fill(17,86,115,124,wood)
      fill(21,90,107,116,slate)
      label('THE CATCH',75,116,95,'bold 19px Georgia, serif')
      fill(33,123,86,2,brass)
      for(const [j,item] of ['ROCKFISH','HALIBUT','CRAB'].entries()){
        label(item,75,149+j*20,84,'italic 16px serif','#e8cf97')
      }
      for(let j=0;j<2;j++){
        const y=148+j*64
        for(let k=0;k<5;k++){
          const x=146+36*k
          wash(x,y-34,29,29,'#909391','#3d494b')
          fill(x-1,y-9,31,3,brass)
          fill(x-1,y-34,31,3,ivory)
          fill(x+3,y-29,3,15,'#ffebc6b0')
          fill(x+9,y-24,13,9,j?blue:rust)
        }
        fill(141,y-4,193,7,wood)
      }
      wash(0,221,341,115,'#a19682','#394348')
      for(let k=0;k<12;k++){
        const x=28+56*(k%6),y=253+45*Math.floor(k/6)
        ellipse(x,y,17,41,'#263c47',.68)
        ellipse(x+3,y-3,14,40,'#698b8e',.68)
        ellipse(x+6,y-2,9,34,'#b8cbc9',.68)
        ellipse(x+18,y-24,4,4,'#fff5dc')
        ellipse(x+19,y-24,2,2,slate)
      }
    }else{
      for(let y=152;y<336;y+=72){
        fill(0,y-4,341,6,'#30241d')
        wash(0,y,341,10,'#d89e58','#5b3724')
        for(let x=0;x<341;x+=22){
          if(i===1 && y>152){
            const ink=oranges[(Math.floor(x/90)+(y===224?0:1))%5]
            for(let j=0;j<3;j++){
              const u=x+rand()*7,v=y-14-j*13
              ellipse(u,v,12,11,ink)
              ellipse(u-3,v-3,6,4,'#fff2b542')
              ellipse(u+5,v-9,6,2,'#637942',-.43)
            }
          }else{
            const h=24+rand()*26,ink=['#673c2c','#805434','#4b674d','#aa5c2e'][Math.floor(rand()*4)]
            fill(x,y-h,16,h-4,ink)
            fill(x+4,y-h-7,8,8,ink)
            fill(x+4,y-h-9,8,3,brass)
            fill(x,y-h*.7,16,13,rand()<.4?'#ffce87':'#e7dcac')
            fill(x+2,y-h*.7+6,12,2,rust)
            fill(x+2,y-h,2,h-6,'#fff4b150')
          }
        }
        for(let x=0;x<341;x+=88){
          fill(x,y-14,2,24,'#544027')
          fill(x+22,y-7,32,13,'#f2dea7')
          fill(x+30,y-3,17,2,'#735131')
        }
      }
      for(const x of [13,171,318])fill(x,68,6,268,'#3b3024')
    }
    for(const x of i===1?[66,269]:[178]){
      const glow=c.createRadialGradient(x,79,7,x,79,125)
      glow.addColorStop(0,'#ffcf80cf')
      glow.addColorStop(1,'#ffa94800')
      fill(x-125,0,250,205,glow)
      fill(x-2,0,4,72,dark)
      ellipse(x,68,38,13,'#99552b')
      ellipse(x,74,38,8,'#ffbb63')
      ellipse(x,76,29,6,'#fffbcf')
    }
    // Condensation behind the putty, strongest around the base of a pane.
    for(let j=0;j<125;j++){
      const x=rand()*341,y=rand()*270
      wash(x,y,rand()*2,rand()*83,'#bfebf147','#c0eeeb00')
    }
    wash(0,0,341,50,'#151224d2','#21191c00')
    wash(0,277,341,59,'#7e8da100','#8e9e9c96')
    c.restore()
  }

  fill(0,1872,160,176,'#eee9db')
  for(let x=0;x<160;x+=4)fill(x,1872,1,176,'#fffcee79')
  for(let j=0;j<220;j++)fill(rand()*158,1872+rand()*174,rand()*3,rand()*19,'#63402721')
  wash(0,1872,160,41,'#44302791','#43251d00')
  wash(0,2001,160,47,'#4b311c00','#422d2655')
  for(const fish of [true,false]){
    const x=fish?160:342
    fill(x,1872,182,176,wood)
    fill(x+8,1881,166,157,slate)
    label(fish?'DAILY CATCH':'FARM FRESH',x+91,1911,150,'bold 23px serif')
    line(x+22,1919,x+160,1919,brass,2)
    const items=fish?['Local crab','Bay shrimp','Rockfish','Chowder']:['Navel oranges','Fresh greens','Pippin apples','Local honey']
    items.forEach((item,j)=>label(item,x+91,1944+25*j,139,'italic 22px serif','#f6e6bd'))
    const mid=fish?601:755,paint=fish?blue:green
    fill(mid-77,1872,154,176,paint)
    c.strokeStyle=brass
    c.lineWidth=3
    c.strokeRect(mid-67,1883,134,154)
    if(fish){
      ellipse(mid+12,1936,44,21,ivory)
      for(const s of [-1,1])line(mid-24,1936,mid-52,1936+s*18,ivory,12)
      ellipse(mid+41,1932,4,4,dark)
      for(let k=0;k<3;k++)line(mid-6+10*k,1926,mid-10+10*k,1945,blue,3)
    }else{
      ellipse(mid,1940,28,27,'#e8922c')
      ellipse(mid-9,1931,11,10,'#f7b439')
      ellipse(mid+11,1908,19,8,'#e6d988',-.39)
    }
    label(fish?'FISH':'FRUIT',mid,2004,113,'bold 40px Georgia, serif')
    label(fish?'ON ICE':'LOCAL',mid,2026,95,'bold 19px sans-serif',brass)
    const goods=fish?['COD','HAKE','SOLE']:['APPLE','CITRUS','PEAR']
    for(let j=0;j<3;j++){
      const left=832+j*64,top=fish?1872:1960
      fill(left,top,64,88,ivory)
      label(goods[j],left+32,top+25,51,'bold 19px serif',paint)
      label('$'+(fish?[9,12,15]:[4,3,5])[j],left+32,top+57,52,'bold 33px serif',rust)
      label('PER LB',left+32,top+75,47,'bold 12px sans-serif',paint)
    }
  }
}

// A turned sheet-metal profile. Each entry specifies the outside paint
// and the end radius, so the lip folds back under a lamp or a vent cap.
function turned(g,x,y,z,r,profile,n=8){
  const at=(i,h,radius)=>[x+radius*Math.cos(i*2*Math.PI/n),h,z+radius*Math.sin(i*2*Math.PI/n)]
  for(const [t,R,col,tile] of profile){
    for(let i=0;i<n;i++){
      const a=at(i+1,y,r),b=at(i,y,r),c=at(i,t,R)
      g.face(a,b,c,R?at(i+1,t,R):null,col,tile,[.87,.82,1,1])
    }
    r=R
    y=t
  }
}

function pendant(g,x,y,z,paint){
  g.box(x,y+.116,z,.04,.361,.04,dark)
  turned(g,x,y,z,.129,[
    [y+.028,.224,ivory,light],[y+.066,.224,paint],
    [y+.168,.053,paint],[y+.185,0,dark]
  ])
  turned(g,x,y-.071,z,.036,[[y+.036,.084,'#ffc87d',light]],6)
}

// The seaward stores hang their two-sided blades perpendicular to the quay.
// A pair of stirrups links the enamel panel to the ends of the iron bracket.
function blade(bulk,fine,s,fish){
  const x=s*4.595,z=4.328
  bulk.box(x,3.653,z,.176,1.155,1.242,brass)
  bulk.box(x,4.97,4.108,.133,.108,1.955,dark)
  bulk.box(x,3.437,3.267,.299,1.682,.25,dark)
  for(const dir of [-1,1]){
    bulk.side(x+dir*.097,z+dir*.587,z-dir*.587,3.69,4.771,white,badge(fish))
    const u=z+dir*.467
    fine.box(x,4.786,u,.092,.29,.078,rust)
    fine.box(x,4.945,u,.169,.144,.128,brass)
    fine.box(x,3.598,z+dir*.612,.209,1.248,.055,dark)
    for(const y of [3.747,4.714]){
      fine.box(x,y,z+dir*.566,.231,.046,.046,brass)
    }
  }
  for(const y of [3.607,4.797])fine.box(x,y,z,.236,.055,1.268,dark)
  fine.box(x,4.975,5.091,.165,.112,.132,brass)
}

// Framed fascia and overlapping steel cap. The other stores are shaded
// by fabric, leaving the straps and the leading rail visible from below.
function canopy(index,bulk,fine,{metal,roof,paint}){
  if(metal){
    bulk.box(0,2.58,4.887,9.301,.53,.202,paint)
    bulk.panel(-4.469,2.626,4.469,3.046,4.996,white,[136,index*164+101,752,40])
    bulk.face([-4.671,3.108,4.995],[4.671,3.108,4.995],[4.671,3.509,3.234],[-4.671,3.509,3.234],roof,cloth)
    bulk.face([-4.66,3.435,3.234],[4.66,3.435,3.234],[4.66,3.034,4.995],[-4.66,3.034,4.995],ivory,cloth,.53)
    for(const y of [2.556,3.052]){
      bulk.box(0,y,4.948,9.395,.081,.202,roof)
      fine.box(0,y+.019,5.056,9.387,.027,.034,brass)
    }
    for(const s of [-1,1]){
      const a=[s*4.666,2.581,4.991],b=[s*4.666,2.581,3.23]
      const c=[s*4.666,3.506,3.23],d=[s*4.666,3.108,4.991]
      bulk.face(...(s>0?[a,b,c,d]:[b,a,d,c]),paint,cloth)
      bulk.face(...(s>0?[b,a,d,c]:[a,b,c,d]),dark)
      fine.box(s*4.662,2.577,4.093,.082,.061,1.814,brass)
    }
    for(let x=-4.49;x<=4.5;x+=.449){
      fine.face([x-.022,3.128,4.983],[x+.022,3.128,4.983],
        [x+.022,3.529,3.234],[x-.022,3.529,3.234],roof)
    }
    for(let k=0;k<35;k++){
      const x=(k-17)*.264
      fine.panel(x-.033,2.659,x+.033,2.718,5.003,ivory,light)
    }
  }
  for(const x of [-4.511,-1.177,1.177,4.511]){
    // The knee brace transfers the weight of the canopy into the column.
    for(const s of [-1,1]){
      const u=x+s*.03
      const a=[u,2.582,4.237],b=[u,2.128,3.402],c=[u,2.219,3.402],d=[u,2.69,4.237]
      fine.face(...(s>0?[a,b,c,d]:[b,a,d,c]),dark)
    }
    fine.box(x,2.106,3.431,.117,.197,.127,rust)
  }
  for(const x of [-2.643,0,2.643]){
    pendant(fine,x,2.714,4.094,paint)
    fine.box(x,3.112,4.08,.066,.152,.061,dark)
  }
}

// A copper salmon weather vane on Tidefin's ridge. Flat fins surround a
// folded convex body, so it reads from the water as well as the cross street.
function salmon(bulk,fine,ridge){
  const y=ridge+.907,z=2.55
  bulk.box(0,ridge-.05,z,.079,1.075,.079,dark)
  bulk.box(0,y-.457,z,2.931,.059,.058,brass)
  const ribs=[[-.963,-.012,.081,.044],[-.482,.048,.279,.124],[.375,.102,.353,.166],
    [1.007,.104,.229,.137],[1.339,.089,.031,.043]]
  function rim([u,h,r,t],side){
    return [[u,y+h-r,z],[u,y+h,z+side*t],[u,y+h+r,z]]
  }
  for(const s of [-1,1]){
    const face=(a,b,c,d,ink)=>bulk.face(...(s>0?[a,b,c,d]:[c,b,a,d]),ink)
    for(let k=0;k<ribs.length-1;k++){
      const a=rim(ribs[k],s),b=rim(ribs[k+1],s)
      face(a[0],b[0],b[1],a[1],k===3?brass:'#e0c394')
      face(a[1],b[1],b[2],a[2],k===3?'#987033':'#44807a')
    }
    const p=(u,h)=>[u,y+h,z+s*.012]
    face(p(-1.51,-.377),p(-.81,-.04),p(-1.151,.026),null,brass)
    face(p(-1.51,.373),p(-1.197,-.077),p(-.812,.041),null,brass)
    face(p(-.54,.201),p(.348,.417),p(-.386,.613),null,'#426b68')
    face(p(-.27,-.433),p(.325,-.164),p(-.059,-.134),null,'#426b68')
    bulk.panel(1.144-s*.051,y+.106,1.144+s*.051,y+.201,z+s*.124,dark)
    for(let k=0;k<5;k++){
      const u=-.35+k*.201
      fine.panel(u-s*.032,y+.05,u+s*.032,y+.106,z+s*(.141+k*.008),ivory)
    }
  }
}

// Fanlight on the orchard stall, inset behind a timber arch. Use the same
// lit swatch as the lamp glass for the small amber panes above the door.
function fanlight(bulk,fine,eave){
  const y=eave+.27
  const p=(k,r,z)=>[r*Math.cos(k*Math.PI/12),y+r*Math.sin(k*Math.PI/12),z]
  for(let k=0;k<12;k++){
    bulk.face([0,y,3.214],p(k,1.326,3.214),p(k+1,1.326,3.214),null,k%2?'#e4a262':'#ba6529',light)
    bulk.face(p(k,1.321,3.279),p(k,1.436,3.279),p(k+1,1.436,3.279),p(k+1,1.321,3.279),ivory)
    fine.face(p(k,1.436,3.279),p(k,1.436,3.153),p(k+1,1.436,3.153),p(k+1,1.436,3.279),wood)
    fine.face(p(k,.329,3.247),p(k,1.321,3.247),p(k+.174,1.321,3.247),p(k+.174,.329,3.247),green)
    fine.face([0,y,3.245],p(k,.336,3.245),p(k+1,.336,3.245),null,green)
  }
  bulk.box(0,y-.108,3.242,3.046,.155,.196,green)
  fine.box(0,y+.046,3.246,3.146,.057,.243,ivory)
}

export function wharfDetails(index,bulk,fine,style){
  const {eave,ridge,fish}=style
  canopy(index,bulk,fine,style)
  blade(bulk,fine,[1,-1,-1,1,-1,1][index],fish)
  if(index===0)salmon(bulk,fine,ridge)
  if(index===1)fanlight(bulk,fine,eave)
  roofFittings(index,bulk,fine,style)
  for(const s of [-1,1]){
    tags(fine,s,fish)
    hatch(bulk,fine,s,fish,style.paint)
    services(bulk,fine,s,style)
  }
}

// Price tags clip to the lip of the crate, printed on both stands, with
// the goods on the right matching the order of the three piles on the left.
function tags(fine,s,fish){
  for(let i=0;i<3;i++){
    const x=s*2.766+(i-1)*.798
    fine.panel(x-.123,.884,x+.123,1.105,4.96,white,price(fish,i))
    fine.box(x,1.086,4.94,.056,.043,.061,dark)
  }
}

// A shelf over the stone plinth opens onto the cross street. The lower
// vents, brass rails and case catches are only submitted in the near pass.
function hatch(bulk,fine,s,fish,paint){
  const x=s*4.948,z=1.67
  bulk.box(s*4.928,.827,z,.461,.119,2.206,wood)
  bulk.box(x,.944,z,.366,.136,1.891,fish?'#7c8a85':'#906744')
  fine.box(x,1.074,z,.343,.044,1.813,fish?'#c4dbdd':green)
  for(const dir of [-1,1]){
    fine.box(x,.583,z+dir*.795,.374,.231,.106,paint)
    fine.box(s*5.091,.728,z+dir*.795,.077,.106,.161,dark)
    fine.box(x,1.078,z+dir*.926,.394,.119,.079,brass)
  }
  if(fish){
    // Pair of silver fish on crushed ice. The centreline is proud of
    // the counter to show the belly in profile from either sidewalk.
    for(const dz of [-.436,.436]){
      const p=(u,y,d)=>[x+s*d,y,z+dz-s*u]
      const a=p(-.253,1.152,.091),b=p(.354,1.147,.041)
      const c=p(.053,1.248,.097),d=p(.024,1.198,-.105),e=p(0,1.131,.118)
      fine.face(a,e,b,c,'#add8d6')
      fine.face(a,c,b,d,'#618790')
      fine.face(a,p(-.37,1.106,.087),p(-.368,1.236,.074),null,'#63828a')
      fine.face(p(.217,1.178,.079),p(.255,1.164,.079),p(.273,1.189,.079),p(.24,1.201,.079),blue)
    }
  }else{
    for(let k=0;k<9;k++){
      const u=z+(k-4)*.191,h=1.174+.021*Math.sin(k)
      const tint=['#dc7e2c','#b4341a','#a6af50'][Math.floor(k/3)]
      turned(fine,x,h-.061,u,.058,[[h+.021,.099,tint],[h+.099,0,tint]],5)
    }
  }
  fine.side(s*5.153,z+s*.159,z-s*.159,.901,1.124,white,price(fish,1))
  const rear=-3.31
  bulk.box(s*4.893,1.244,rear,.111,1.092,1.156,dark)
  bulk.side(s*4.959,rear+s*.551,rear-s*.551,1.269,2.303,white,menu(fish))
  for(const dz of [-.439,.439])fine.box(s*4.88,2.24,rear+dz,.068,.681,.048,brass)
  fine.side(s*4.781,rear+s*.729,rear-s*.729,.397,.764,dark)
  for(let k=0;k<4;k++){
    fine.box(s*4.82,.432+k*.074,rear,.125,.038,1.416,'#70837d')
  }
  for(const v of [rear,-.82,z]){
    for(const dir of [-1,1]){
      const u=v+dir*.976
      fine.box(s*4.799,.946,u,.123,2.033,.076,paint)
      fine.side(s*4.866,u+s*.015,u-s*.015,.95,2.948,brass)
    }
    // Two short diagonal cloth returns stretch the valance over the arms.
    const point=(a,d,y)=>[s*d,y,v-s*a]
    for(const dir of [-1,1]){
      const a=point(dir*1.141,5.155,3.119),b=point(dir*1.141,4.72,3.391)
      const c=point(dir*1.141,4.72,2.997)
      fine.face(a,dir>0?c:b,dir>0?b:c,null,paint)
    }
    fine.side(s*4.752,v+s*.907,v-s*.907,2.779,2.836,'#f3cc8a',light)
  }
}

function services(bulk,fine,s,{eave,paint,fish}){
  const pipe=s*4.92
  // Salt-darkened gutter, downpipe, folded collar and fixing straps.
  bulk.box(s*5.103,eave-.232,-.704,.143,.104,8.632,dark)
  turned(fine,pipe,-.18,-4.536,.071,[
    [.385,.071,'#685448'],[.436,.098,rust],[.529,.098,dark],
    [.554,.067,dark],[eave-.467,.067,'#5a6560'],[eave-.283,.182,dark]
  ],7)
  for(const y of [.647,2.858,4.636])fine.box(pipe,y,-4.536,.199,.063,.201,'#8a704d')
  if(fish){
    // Net floats hang by their eyes from the outside canopy brackets.
    const h=s>0?1.017:1.188
    const x=s*4.499
    fine.box(x,h+.524,3.988,.032,2.663-h-.524,.032,'#b19c71')
    turned(fine,x,h,3.988,.057,[
      [h+.087,.128,rust],[h+.212,.128,'#ce5537'],[h+.316,.128,ivory],
      [h+.43,.128,paint],[h+.527,.067,ivory],[h+.59,0,dark]
    ])
  }
}

function roofFittings(index,bulk,fine,{eave,ridge,paint,roof}){
  const vent=eave+(ridge-eave)*.355
  if(index!==1){
    for(const y of [vent-.381,vent+.316])fine.box(0,y,3.226,1.661,.091,.193,paint)
    for(const x of [-.771,.771])fine.box(x,vent-.378,3.226,.099,.776,.172,paint)
  }
  // Capped flue of the smokehouse and the galley. A double rim leaves
  // the dark exhaust slot visible just below the rain hood.
  if(index===0 || index===4){
    const x=index===4?2.75:-2.345
    const y=ridge+.48
    turned(bulk,x,eave+.29,-2.91,.243,[
      [y-.412,.243,'#74837e'],[y-.362,.289,dark],
      [y-.162,.281,dark],[y-.158,.428,paint],[y+.012,0,roof]
    ],9)
    for(const h of [y-.693,y-.437,y-.212])turned(fine,x,h,-2.91,.304,[[h+.049,.304,'#9e9d8b']])
  }
}
