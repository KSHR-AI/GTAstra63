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
  const positions=[],colors=[],uv=[],glass=[],indices=[],tint=new T.Color()
  function face(a,b,c,d,paint,tile=tiles.plain,light=1,pane=0,lamp){
    const n=positions.length/3
    tint.set(paint).multiplyScalar(light)
    const [x,y,w,h]=tile,l=x/1024,r=(x+w)/1024,t=1-y/2048,f=1-(y+h)/2048
    positions.push(...a,...b,...c)
    // A triangular sector of a round seal or pastry carries its three
    // texture coordinates directly in atlas pixels.
    if(tile.length===6){
      for(let i=0;i<6;i+=2)uv.push(tile[i]/1024,1-tile[i+1]/2048)
    }else uv.push(l,f,r,f,r,t)
    indices.push(n,n+1,n+2)
    if(d){
      positions.push(...d)
      uv.push(l,t)
      indices.push(n,n+2,n+3)
    }
    // Signed bytes in 1/32 m units cover each recess (under 3 m
    // from a pendant on either axis). W carries the street normal
    // (+Z or +X) and an extra bit for the luminous diffuser.
    for(let i=0;i<(d?4:3);i++){
      colors.push(tint.r,tint.g,tint.b)
      if(lamp){
        const vertex=i===0?a:i===1?b:i===2?c:d
        for(let j=0;j<3;j++)glass.push(Math.round((lamp[j]-vertex[j])*32))
      }else glass.push(0,0,0)
      glass.push(pane)
    }
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('shopGlass',new T.Int8BufferAttribute(glass,4))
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
    panel(g,-1,0,.125,2.45,-.37,white,tiles.leaf)
    panel(g,0,1,.125,2.45,-.37,white,tiles.leaf)
    // Seal the left leaf. Hang the enamel plate from the right leaf's
    // own rail, high enough to clear its pull and short of the centre stile.
    const [cx,cy]=tiles.seal(index)
    const edge=i=>{
      const a=i*Math.PI/8,x=Math.cos(a),y=Math.sin(a)
      return {p:face.point(-.51+x*.312,1.754+y*.312,-.363),uv:[cx+x*33,cy-y*33]}
    }
    for(let i=0;i<16;i++){
      const a=edge(i),b=edge(i+1)
      g.face(a.p,b.p,face.point(-.51,1.754,-.363),null,white,[...a.uv,...b.uv,cx,cy])
    }
    box(g,.495,1.55,.84,.363,.035,-.332,bronze)
    panel(g,.086,.904,1.56,1.903,-.328,white,tiles.closed(index),index===1?1.72:1.03)
    for(const u of [.198,.792]){
      box(g,u,2.335,.044,.044,.034,-.337,brass)
      panel(g,u-.008,u+.008,1.911,2.343,-.351,brass)
    }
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
  if(index===0)panel(g,-1.06,1.06,2.57,2.955,-.12,white,tiles.subtitle(index))
  else{
    panel(g,-.536,.536,2.512,3,-.12,white,tiles.plate(index))
    for(const s of [-1,1])for(const y of [2.706,2.782])
      panel(fine,s*.819-.201,s*.819+.201,y,y+.023,-.117,brass)
  }
  box(g,0,3.04,width,.31,.68,.22,paint)
  box(fine,0,2.42,2.25,.075,.18,-.065,brass)
  box(fine,0,3.03,width,.05,.35,.25,trim)
}

// A walk past the display should reveal the returns of the cabinet, then
// the back wall. Project the street reflection across everything inside
// the recess with one pane normal, independent of the merchandise normals.
function showcase(g,fine,face,index,right,k,l,r,sill){
  const {point,panel,box}=face,shop=shops[index],bakery=index===1
  const x=(l+r)/2,width=r-l,d=-1.16,top=3.24,slot=(right?2:0)+k
  const lamp=x+[-.76,1.04,.74,-1.09][slot],y=[2.14,2.32,2.19,2.38][slot],z=-.52-.13*k
  const source=point(lamp,y-.072,z)
  const opal=0xffebb1
  const inside=(batch,bulb=false)=>({
    face:(a,b,c,e,paint,tile,light)=>batch.face(a,b,c,e,paint,tile,light,(right?2:1)+(bulb?2:0),source)
  })
  const room=inside(g),stock=inside(fine),bulb=inside(fine,true)
  const swatch=(u,v,w,h)=>[u+(bakery?512:0),v+(bakery?1024:1536),w,h]
  const oak=0x995631,walnut=0x553126
  const side=bakery?0x673e2d:0x374542
  // Room backs, jambs, ceiling and a thick timber sill. Stop short of
  // the static wall used by street occlusion and keep the corner sealed.
  panel(room,l,r,sill,top,d,white,swatch(4+252*((k+Number(right))%2),4,248,288))
  const lining=bakery?tiles.brick:swatch(33+252*k,4,116,288)
  room.face(point(l,sill,0),point(l,sill,d),point(l,top,d),point(l,top,0),white,lining,.62)
  room.face(point(r,sill,d),point(r,sill,0),point(r,top,0),point(r,top,d),white,lining,.62)
  room.face(point(l,top,d),point(r,top,d),point(r,top,0),point(l,top,0),side)
  room.face(point(l,sill,0),point(r,sill,0),point(r,sill,d),point(l,sill,d),oak)
  const mid=x+(k===0?-.18:.18)
  for(const u of [l,r,mid])box(fine,u,sill,.039,top-sill,.09,.118,brass)
  panel(g,mid-.037,mid+.037,sill,top,.084,shop.paint)
  for(const s of [-1,1]){
    const u=mid+s*.037,a=s===1?.084:-.05,b=s===1?-.05:.084
    g.face(point(u,sill,a),point(u,sill,b),point(u,top,b),point(u,top,a),bronze)
  }
  box(g,x,2.61,width+.07,.07,.12,.122,shop.paint)
  box(fine,x,sill+.036,width,.039,.14,.148,brass)
  // Copper pendants at alternating depths, with a turned rim and
  // opal diffuser. The packed offsets also light the back wall.
  box(stock,lamp,y+.16,.024,top-y-.16,.026,z,iron)
  const ring=(j,h,r)=>point(lamp+r*Math.cos(j*Math.PI/4),y+h,z+r*Math.sin(j*Math.PI/4))
  for(let j=0;j<8;j++){
    stock.face(ring(j+1,0,.241),ring(j,0,.241),ring(j,.18,.046),ring(j+1,.18,.046),bakery?0xcd7032:0x377f6c)
    bulb.face(ring(j,0,.241),ring(j+1,0,.241),ring(j+1,-.061,.129),ring(j,-.061,.129),opal)
    bulb.face(ring(j,-.061,.129),ring(j+1,-.061,.129),point(lamp,y-.075,z),null,opal)
  }
  const deck=sill+.13
  box(room,x,sill,width-.08,.13,.55,-.076,walnut)
  panel(stock,l+.04,r-.04,sill+.104,deck,-.069,brass)
  if(bakery){
    // The rear shelves hold cooling bread. A chalk board and low
    // counter stand in front, leaving a clear view into the bakehouse.
    const sign=x+[-.82,.96,-.92,1.04][slot]
    box(stock,sign,deck+.34,.94,.79,.072,-.36,oak)
    panel(stock,sign-.437,sign+.437,deck+.377,deck+1.10,-.348,white,swatch(4+126*slot,302,119,102))
    for(const s of [-1,1]){
      const u=sign+s*.34
      panel(stock,u-.026,u+.026,deck,deck+.34,-.38,brass)
    }
    const tray=x+(slot%2?-.86:.83)
    // A low polygonal crust sits on the tray. A fan of triangles follows
    // the rise of the top with a single continuous painted glaze.
    const roll=[[-.65,0],[.61,0],[.96,.21],[1,.55],[.70,.86],[.11,1],[-.56,.92],[-1,.56],[-.96,.2]]
    const heart=[[-.12,0],[.1,0],[.87,.48],[1,.79],[.69,1],[.27,.96],[0,.73],[-.28,.97],[-.7,.99],[-1,.76],[-.79,.47]]
    const crescent=[[-1,.12],[-.73,0],[.04,.18],[.76,0],[1,.16],[.87,.55],[.39,.94],[-.13,1],[-.72,.74]]
    const pastry={
      palmier:[5,412,57,54,heart],brioche:[66,412,57,54],
      almond:[131,412,119,54,crescent],rye:[257,412,119,54],
      olive:[344,473,74,34],seed:[430,473,74,34],
      walnut:[108,473,67,34],fougasse:[181,473,67,34]
    }
    function crust(batch,kind,edge,hub){
      const [l,t,width,height,shape=roll]=pastry[kind]
      const uv=([a,b])=>[512+l+width*(a+1)*.5,1024+t+height*(1-b)]
      const crest=[.045,.45]
      for(const [i,a] of shape.entries()){
        const b=shape[(i+1)%shape.length]
        const left=edge(a),right=edge(b)
        batch.face(left,right,hub,null,white,[...uv(a),...uv(b),...uv(crest)])
        batch.face(left,edge(a,true),edge(b,true),right,kind==='rye'?0x98401e:0xcc742a,undefined,i%2?.79:.98)
      }
    }
    function bake(batch,kind,u,y,z,w,h,depth,lean=0){
      const edge=([a,b],rear)=>point(u+a*w*.5+lean*b,y+h*b*(rear?.81:1),z-depth*(rear?1:.13+.51*b))
      crust(batch,kind,edge,point(u+lean*.45+w*.022,y+h*.45,z))
    }
    // A shallow fluted shell, lemon filling, piped meringue and fruit.
    function tart(u,y,z,w,side){
      const p=(i,scale,lift=0)=>point(u+scale*w*Math.cos(i*Math.PI/4),y+lift,z-scale*w*.68*Math.sin(i*Math.PI/4))
      const uv=i=>[807+37*Math.cos(i*Math.PI/4),1514-16*Math.sin(i*Math.PI/4)]
      for(let i=0;i<8;i++){
        const rim=j=>p(j,1,.105+.034*Math.sin(j*Math.PI/4))
        stock.face(p(i,.81),p(i+1,.81),rim(i+1),rim(i),i%2?0xac5317:0xe59b43)
        stock.face(rim(i),rim(i+1),point(u,y+.14,z),null,white,[...uv(i),...uv(i+1),807,1514])
        stock.face(p(i,.78,.092),p(i+1,.78,.092),point(u-side*.023,y+.185,z),null,0xf7bd32)
        const cream=j=>p(j,j%2?.32:.43,.186)
        stock.face(p(i,.54,.112),p(i+1,.54,.112),cream(i+1),cream(i),0xedd7ad)
        stock.face(cream(i),cream(i+1),point(u+side*.024,y+.248,z),null,0xf9e4c4)
      }
      const berry=j=>point(u+side*.066+.047*Math.cos(j*2*Math.PI/5),y+.21,z+.044+.043*Math.sin(j*2*Math.PI/5))
      for(let j=0;j<5;j++){
        stock.face(berry(j),berry(j+1),point(u+side*.046,y+.136,z+.024),null,0x761325)
        stock.face(berry(j+1),berry(j),point(u+side*.067,y+.252,z+.045),null,0xbb1721)
      }
    }
    // The china sits just ahead of the board feet. Keep the low pastries
    // beneath the last menu line even when viewed from the uphill end.
    const tasting=[['brioche','rye'],['seed','rye','seed'],['olive','walnut'],['almond','almond']][slot]
    box(room,sign,deck,.998,.042,.271,-.086,0xfff0d6)
    for(const [j,kind] of tasting.entries()){
      const n=tasting.length,u=sign+(j-(n-1)*.5)*.924/n
      bake(room,kind,u,deck+.042,-.103-.022*j,.854/n,.161+.023*((slot+j)%3),.189,.018-j*.024)
    }
    // The loaves lean away from each other. Shorter baskets
    // leave room for a whole loaf on a cutting board.
    if(slot===1 || slot===2){
      const dir=slot===1?-1:1,basket=tray+dir*.218
      const loaf=(u,w,h,lean,seed)=>{
        const slice=seed===2?swatch(430,473,74,34):swatch(382,412,121,54)
        const p=(i,v,r)=>{
          const a=i*Math.PI/4
          return point(u+lean*v-w*r*Math.cos(a),deck+h*v,-.326+w*.88*r*Math.sin(a))
        }
        for(let j=0;j<8;j++){
          const strip=(v,h)=>[slice[0]+j%4*slice[2]/4,slice[1]+v*slice[3]/54,slice[2]/4,h*slice[3]/54]
          stock.face(p(j,0,.73),p(j+1,0,.73),p(j+1,.45,1),p(j,.45,1),white,strip(30,24))
          stock.face(p(j,.45,1),p(j+1,.45,1),p(j+1,.92,.79),p(j,.92,.79),white,strip(6,24))
          stock.face(p(j,.92,.79),p(j+1,.92,.79),p(j,1,0),null,0xe9ac59)
        }
      }
      loaf(basket-dir*.139,.104,slot===1?.99:.736,-dir*.058,slot===1?3:2)
      loaf(basket+dir*.137,slot===1?.095:.131,slot===1?.848:.869,dir*.06,3)
      const l=basket-.384,r=basket+.384
      panel(room,l,r,deck,deck+.343,-.092,oak)
      panel(room,l,r,deck,deck+.343,-.531,walnut)
      room.face(point(l,deck,-.531),point(l,deck,-.092),point(l,deck+.343,-.092),point(l,deck+.343,-.531),oak)
      room.face(point(r,deck,-.092),point(r,deck,-.531),point(r,deck+.343,-.531),point(r,deck+.343,-.092),oak)
      room.face(point(l,deck+.245,-.092),point(r,deck+.245,-.092),
        point(r,deck+.245,-.531),point(l,deck+.245,-.531),0x402113)
      panel(stock,l+.008,r-.008,deck+.01,deck+.329,-.088,white,swatch(4,474,95,32))
      box(stock,basket,deck+.326,.783,.032,.072,-.082,walnut)
      const board=tray-dir*.462
      box(room,board,deck,.539,.079,.47,-.098,oak)
      bake(stock,slot===2?'seed':'rye',board,deck+.079,-.13,.502,.307,.385)
    }else{
      // Turned-up back tier on brass risers. The short front row leaves
      // clear sight of the laminated hearts and the twisted Sunday rolls.
      const sweets=slot===3
      box(room,tray,deck,1.395,.099,.536,-.078,walnut)
      box(stock,tray,deck+.099,1.401,.031,.535,-.08,0xb47e4b)
      const shelf=deck+(sweets?.428:.371)
      const pitch=sweets?.762:0
      for(const s of [-1,1])box(room,tray+s*.467,deck+.13,.04,shelf-deck-.13+pitch*.29,.04,-.452,brass)
      if(sweets){
        // Lay each palmier on the same inclined plane as its support.
        // Rotate the smaller one sideways and catch both with a rolled lip.
        const plate=(u,v,h=0)=>point(tray+u,shelf+pitch*v+h,-.182-v)
        const l=-.588,r=.588,d=.428,t=.044
        room.face(plate(l,0,t),plate(r,0,t),plate(r,d,t),plate(l,d,t),0xffe4b7)
        room.face(plate(l,d),plate(r,d),plate(r,0),plate(l,0),walnut)
        room.face(plate(l,0),plate(r,0),plate(r,0,t),plate(l,0,t),0xd9a46b)
        room.face(plate(l,d),plate(l,0),plate(l,0,t),plate(l,d,t),oak)
        room.face(plate(r,0),plate(r,d),plate(r,d,t),plate(r,0,t),oak)
        box(room,tray,shelf+.032,1.19,.046,.024,-.166,brass)
        function palmier(u,w,angle){
          const c=Math.cos(angle),s=Math.sin(angle)
          const edge=([a,b],bottom)=>{
            const x=a*w*.5,v=(b-.5)*w*.745
            return plate(u+x*c-v*s,.214+x*s+v*c,t+(bottom?0:.052))
          }
          crust(stock,'palmier',edge,plate(u,.214,t+.094))
        }
        palmier(-.274,.357,-1.148)
        palmier(.203,.463,.13)
        for(const s of [-1,1])tart(tray+s*.338,deck+.13,-.285,.247+.029*s,-s)
      }else{
        box(room,tray,shelf,1.176,.044,.256,-.34,0xf3d199)
        for(const s of [-1,1])
          bake(stock,'brioche',tray+s*.242,shelf+.044,-.369,.416,.26+.022*s,.202,.012*s)
        bake(stock,'rye',tray-.319,deck+.13,-.125,.595,.209,.292)
        bake(stock,'fougasse',tray+.347,deck+.13,-.14,.512,.176,.278,.04)
      }
    }
  }else{
    // Face-out prints in slotted stands. The other ledge holds a few
    // uneven piles, with pages and coloured boards visible end-on.
    const sign=x+(k?1:-1)*.96
    const h=Math.min(1.19,2.51-deck)
    box(room,sign,deck,.79,h,.06,-.41,walnut)
    panel(stock,sign-.367,sign+.367,deck+.026,deck+h-.026,-.4,white,swatch(4+127*slot,302,120,201))
    for(let j=0;j<3;j++){
      const q=x+(k?-1:1)*(.37+j*.461),a=deck+.38+(j+slot)%3*.072
      box(stock,q,deck,.323,a-deck,.059,-.145,oak)
      panel(stock,q-.162,q+.162,deck,a,-.139,white,swatch(4+127*((j+slot+1)%4),302,120,201))
    }
    for(let j=0;j<4;j++){
      const u=sign+.07*Math.sin(j*11),y=deck+.065*j
      box(stock,u,y,.47,.065,.246,-.092,[0xa94329,0x395467,0xd09043,0x2c544a][j])
      panel(stock,u-.216,u+.222,y+.012,y+.052,-.087,0xf9dea3)
    }
  }
}

function display(g,fine,face,index,right){
  const {width,panel,box,point}=face
  const {paint,trim}=shops[index]
  const end=width/2,divisions=index===0?3:2,pitch=(width-.34)/divisions
  panel(g,-end,end,index===0?-3:3.24,3.35,0,paint)
  if(index!==0){
    panel(g,-end,-end+.07,-3,3.24,0,paint)
    panel(g,end-.07,end,-3,3.24,0,paint)
  }
  for(let k=0;k<divisions;k++){
    const x=(k-(divisions-1)/2)*pitch,l=x-pitch*.5+.125,r=x+pitch*.5-.125
    // Bay Street rises 1.1m along the Hyde return. Step the tile wall
    // below each successive display, keeping a continuous transom.
    const sill=index===2 && right ? .99+.54*k : .62
    const poster=index===0 && k!==1
    panel(g,l,r,-3,sill,.026,trim,tiles.mosaic)
    if(index!==0){
      const front=sill-.52
      panel(g,l,r,front,sill-.06,.044,paint)
      panel(fine,l+.093,r-.093,front+.048,sill-.113,.049,brass)
      panel(fine,l+.114,r-.114,front+.073,sill-.136,.054,paint)
    }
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
    }else if(index===0){
      panel(g,l,r,sill,3.24,.034,white,tiles.pane(0),.65)
      const mullion=x+(k===0?-.18:.18)
      box(g,mullion,sill,.054,3.28-sill,.081,.102,bronze)
      box(g,x,2.61,pitch,.07,.12,.122,paint)
      for(const pos of [(l+mullion)/2,(mullion+r)/2]){
        box(fine,pos,2.68,.031,.57,.07,.09,brass)
      }
      for(const pos of [l,r])box(fine,pos,sill,.036,3.24-sill,.091,.12,brass)
      box(fine,x,sill+.036,pitch-.25,.039,.123,.148,brass)
    }else showcase(g,fine,face,index,right,k,l,r,sill)
  }
  for(let k=0;k<=divisions;k++){
    const x=(k-divisions*.5)*pitch
    box(g,x,-3,.29,6.36,.195,.187,paint)
    if(index===0)box(g,x,2.96,.37,.27,.236,.22,paint)
    else box(fine,x,2.96,.37,.27,.236,.22,paint)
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
      box(fine,x,2.628,r-l,.03,.044,.714,trim)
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
