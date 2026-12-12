// The Cabrillo's integral head restraints continue the slope of the shell.
// Each station lists height, inset half-width, overall half-width, depth
// at the centre of the pad and the forward reach of the bolsters.
const back=[
  [.336,.144,.24,.297,.071], [.454,.154,.255,.292,.103],
  [.555,.152,.26,.293,.117], [.696,.145,.253,.323,.108],
  [.806,.151,.263,.351,.095], [.869,.148,.253,.368,.072],
  [.923,.125,.206,.381,.037], [.958,.112,.169,.386,.019],
  [1.011,.109,.158,.391,.014], [1.088,.106,.152,.405,.011],
  [1.123,.089,.13,.422,.006], [1.135,.072,.099,.455,0]
]

function bucket(body,{seat,black,trim,mix,ivory,sand,welt,thread},side,detail,horizon){
  const {x}=seat(side)
  const rows=detail?back:(horizon?[0,5,10]:[0,2,3,5,7,9,10]).map(i=>back[i])
  // The flared outer roll falls away into a graphite back, leaving a
  // narrow reveal along the edges even above the shoulders.
  const edge=(s,[y,w,r,z,b],u,v)=>[x+s*mix(w,r,u),y,z-v*b]
  if(!detail){
    body.patch(ivory,rows.map(([y,w,r,z,b])=>{
      if(horizon)return [[x-r,y,z-b],[x+r,y,z-b]]
      return [[x-r,y,z-b],[x-w,y,z],[x+w,y,z],[x+r,y,z-b]]
    }),true)
    for(const s of [-1,1]){
      body.patch(sand,rows.map(([y,w,r,z,b])=>[
        [x+s*r,y,z-b],[x+s*r*.88,y,z+.118]
      ]),s>0)
    }
    body.patch(trim,rows.map(([y,w,r,z])=>[[x-r*.88,y,z+.118],[x+r*.88,y,z+.118]]))
    const [y,w,r,z,b]=rows.at(-1)
    body.quad(ivory,[x-r,y,z-b],[x-r*.88,y,z+.118],[x+r*.88,y,z+.118],[x+r,y,z-b])
    body.quad(ivory,[x-.242,.393,-.21],[x-.242,.362,.33],[x+.242,.362,.33],[x+.242,.393,-.21])
    return
  }
  body.box(black,x,.273,.079,.442,.102,.528)
  // Side seams follow the compound curvature of the bolster, including
  // the tighter turn where the shoulders narrow into the head restraint.
  const roll=(s,[y,w,r,z,b])=>[
    [x+s*w,y,z+.004],[x+s*mix(w,r,.12),y,z-b*.52],
    [x+s*mix(w,r,.39),y,z-b*.96],[x+s*mix(w,r,.61),y,z-b],
    [x+s*mix(w,r,.86),y,z-b*.82],[x+s*r,y,z-b*.24],
    [x+s*r*.98,y,z+.044]
  ]
  for(const s of [-1,1]){
    body.patch(ivory,rows.map(row=>roll(s,row)),s>0)
    body.patch(welt,rows.map(([y,w,r,z])=>[
      [x+s*r*.98,y,z+.044],[x+s*r*.973,y,z+.053]
    ]),s>0)
    const piped=(row,u)=>edge(s,row,u,1.011-(u-.61)*.72)
    body.patch(sand,rows.slice(0,-1).map(row=>[piped(row,.628),piped(row,.699)]),s>0)
    for(let i=1;i<rows.length-1;i++){
      const n=Math.ceil((rows[i][0]-rows[i-1][0])/.017)
      for(let k=0;k<n;k++){
        body.patch(thread,[.12,.8].map(t=>{
          const row=rows[i].map((v,j)=>mix(rows[i-1][j],v,(k+t)/n))
          return [edge(s,row,.41,1.008),edge(s,row,.447,1.015)]
        }),s>0)
      }
    }
  }
  const rear=([y,w,r,z])=>[-1,1].flatMap(s=>{
    const points=[[x+s*r*.973,y,z+.053],[x+s*r*.883,y,z+.106],[x+s*r*.59,y,z+.13]]
    return s<0?points:points.reverse()
  })
  body.patch(trim,rows.map(rear))
  const pad=([y,w,r,z],inset=0)=>[-1,-.84,0,.84,1].map(u=>
    [x+w*u,y,z+(Math.abs(u)===1?.004:inset-.014*(1-u*u))])
  // Individually padded transverse flutes with inset grooves. The
  // upper part is a plain, unbroken head cushion.
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    const at=t=>b.map((v,j)=>mix(a[j],v,t))
    if(i<8){
      body.patch(sand,[pad(a),pad(at(.046)),pad(at(.17),-.009),pad(at(.74),-.011),pad(b)],true)
      body.patch(welt,[pad(a,-.001),pad(at(.034),-.001)],true)
    }else body.patch(ivory,[pad(a),pad(b)],true)
  }
  const top=rows.at(-1)
  const crown=[...pad(top),...roll(1,top).slice(1),...rear(top).reverse(),...roll(-1,top).reverse()]
  body.patch(ivory,[crown,crown.map(()=>[x,top[0]+.009,top[3]+.048])],true)
  // The cushion supports the thighs at the front, then sinks into
  // the hip point between the raised sides.
  const base=[[-.21,.322,.209,0],[-.199,.37,.24,.012],[-.146,.391,.255,.037],
    [-.04,.388,.26,.066],[.13,.367,.258,.086],[.318,.366,.24,.077]]
  for(const s of [-1,1]){
    body.patch(ivory,base.map(([z,h,r,a])=>[
      [x+s*.15,h-.012,z],[x+s*.185,h+a*.79,z],[x+s*.211,h+a,z],
      [x+s*r,h+a*.62,z],[x+s*r,.309,z],[x+s*r*.88,.289,z]
    ]),s>0)
  }
  body.patch(sand,base.map(([z,h])=>[-1,-.83,.83,1].map(t=>[x+.15*t,h-(Math.abs(t)===1?.012:0),z])),true)
  body.box(trim,x,.302,.04,.425,.044,.496,.018)
  body.box(trim,x-side*.268,.383,.236,.035,.109,.058,.009)
  body.box(thread,x-side*.268,.439,.227,.027,.009,.033)
}

function lining(door,{steps,mix,doorFront,doorRear,trim,alloy,black,chrome,graphite,ivory,sand,thread,reflector},s,shape,detail,horizon){
  const from=doorFront+.004,to=doorRear-.004
  const stations=steps(detail?8:horizon?1:3,t=>mix(from,to,t))
  const top=z=>shape.shoulder(z)+.075
  door.patch(trim,stations.map(z=>[
    [s*.804,top(z),z],[s*.778,top(z)-.015,z],[s*.778,.277,z]
  ]),s<0)
  if(horizon)return
  if(detail)for(const z of [from,to]){
    door.quad(trim,[s*.804,top(z),z],[s*.778,top(z),z],
      [s*.778,top(z)-.015,z],[s*.804,top(z),z])
  }
  // The pale insert sweeps up behind the shoulder, below a metal blade.
  const cuts=steps(detail?9:3,t=>[mix(from+.07,to-.052,t),.769+.061*t**3-.023*Math.sin(Math.PI*t)])
  const lip=([z,h])=>[s*.761,h,z]
  door.patch(ivory,cuts.map(([z,h])=>[
    lip([z,h]),[s*.751,.628,z],[s*.76,.511,z],[s*.78,.479,z]
  ]),s<0)
  if(!detail)return
  door.patch(alloy,cuts.map(([z,h])=>[[s*.778,h+.025,z],[s*.759,h+.009,z],lip([z,h])]),s<0)
  door.patch(thread,cuts.map(([z,h])=>[[s*.758,h+.005,z],[s*.759,h,z]]),s<0)
  for(const [z,h] of [cuts[0],cuts.at(-1)])door.patch(sand,[
    [[s*.78,h+.022,z],[s*.78,.628,z],[s*.78,.479,z]],
    [lip([z,h]),[s*.751,.628,z],[s*.76,.511,z]]
  ],z>0?s<0:s>0)
  const rail=[[-.449,.594,.756],[-.379,.581,.686],[-.255,.576,.669],
    [.183,.599,.679],[.333,.626,.699],[.443,.684,.762]]
  door.patch(trim,rail.map(([z,h,u])=>[[s*.767,h,z],[s*u,h,z],[s*u,h-.063,z],[s*.777,h-.09,z]]),s<0)
  door.patch(sand,rail.map(([z,h,u])=>[[s*.765,h+.003,z],[s*(u+.014),h+.018,z],
    [s*(u-.002),h+.007,z],[s*(u-.003),h-.029,z]]),s<0)
  door.box(graphite,s*.719,.597,-.249,.068,.012,.153)
  for(const z of [-.284,-.233])door.box(alloy,s*.716,.606,z,.045,.009,.039)
  // Contact point shared with the closing hand in driver-pose.js.
  door.box(black,s*.756,.74,-.29,.026,.071,.204,.011)
  door.box(chrome,s*.734,.746,-.29,.02,.022,.148,.007)
  door.box(graphite,s*.746,.744,-.36,.033,.029,.022)
  door.box(reflector,s*.805,.418,to+.005,.041,.058,.012)
}

function consoleTrim(body,{trim,graphite,ivory,alloy,chrome,black,thread,steps},detail){
  const bridge=[[-.63,.708,.159],[-.468,.591,.148],[-.335,.453,.121],[-.242,.408,.107],
    [.084,.408,.101],[.167,.433,.107],[.459,.439,.11],[.706,.604,.132]]
  for(const s of [-1,1]){
    body.patch(trim,bridge.map(([z,h,r])=>[[s*r,.215,z],[s*r,h-.039,z],[s*(r-.019),h,z]]),s<0)
    if(detail)body.patch(alloy,bridge.map(([z,h,r])=>[[s*(r-.012),h-.009,z],[s*(r-.017),h+.002,z],
      [s*(r-.025),h+.003,z]]),s<0)
  }
  body.patch(graphite,bridge.map(([z,h,r])=>[[-r+.019,h,z],[r-.019,h,z]]),true)
  if(!detail)return
  body.box(trim,0,.435,.29,.192,.053,.347,.024)
  body.box(ivory,0,.461,.289,.175,.029,.324,.013)
  body.box(black,0,.41,-.114,.143,.009,.227,.004)
  for(const s of [-1,1])for(let j=0;j<4;j++){
    const z=-.199+j*.051
    body.box(graphite,s*.054,.416,z,.027,.008,.04)
    body.box(j===0?thread:chrome,s*.054,.421,z,.014,.002,.004)
  }
  // Short satin selector and knurled drive mode dial.
  body.box(alloy,0,.442,-.132,.037,.061,.094,.014)
  body.box(trim,0,.477,-.124,.051,.047,.115,.018)
  body.box(ivory,0,.501,-.117,.036,.01,.077,.004)
  const ring=(r,y)=>steps(18,t=>[r*Math.cos(t*2*Math.PI),y,.044+r*Math.sin(t*2*Math.PI)])
  body.patch(chrome,[ring(.04,.408),ring(.04,.417),ring(.035,.42)])
  body.patch(trim,[ring(.035,.42),ring(.035,.436),ring(.032,.439),ring(0,.439)])
  body.box(thread,0,.44,.021,.003,.002,.012)
}

function dash(body,steering,{trim,alloy,chrome,graphite,black,ivory,thread,steps},shape,detail,horizon){
  const across=steps(detail?14:horizon?2:5,t=>2*t-1)
  body.patch(trim,across.map(u=>{
    const x=.784*u
    // Tuck the shell under the first-person demister trough, including
    // the raised corners where the fenders meet the windscreen.
    const edge=[x,shape.deck(-.8,u)-.027,-.805]
    const lip=[x,.834,-.486-.04*u**4]
    const lower=[x,.598,-.511]
    if(!detail)return [edge,lip,lower]
    return [edge,[x,.821,-.647],[x,.832,-.534],lip,[x,.806,-.476],[x,.703,-.474],lower,[x,.558,-.739]]
  }))
  if(horizon)return
  body.patch(ivory,across.map(u=>{
    const x=.767*u
    return [[x,.762,-.47],[x,.701,-.456],[x,.617,-.489],[x,.586,-.548]]
  }))
  body.box(black,-.4,.774,-.543,.443,.199,.231,detail?.045:0)
  if(!detail){
    // A dark ring retains the exposed wheel silhouette at street distance.
    body.patch(trim,steps(12,t=>{
      const a=2*Math.PI*t
      return [.144,.187].map(r=>[-.4+r*Math.cos(a),.765+r*.95*Math.sin(a),-.305-r*.315*Math.sin(a)])
    }))
    return
  }
  body.box(trim,0,.496,-.746,1.56,.557,.113)
  body.box(alloy,0,.774,-.463,1.519,.012,.011)
  body.box(thread,0,.763,-.463,1.517,.004,.011)
  body.box(graphite,0,.718,-.46,.3,.181,.044,.018)
  body.box(black,0,.727,-.433,.239,.125,.012)
  for(const x of [-.691,.679,-.095,.095]){
    const outer=Math.abs(x)>.2
    body.lathe(x,outer?.739:.669,outer?-.475:-.433,
      [[0,.055],[.027,.053,chrome],[.03,.046,alloy],[.022,.042,trim],[.022,0,black]],16,true)
    for(let i=-1;i<=1;i++)body.box(graphite,x,(outer?.739:.669)+.018*i,outer?-.448:-.406,.073,.006,.006)
  }
  for(const x of [-.494,-.306]){
    body.lathe(x,.776,-.43,[[0,.062],[.013,.06,alloy],[.013,0,black]],20,true)
    body.box(thread,x,.793,-.414,.004,.044,.005)
  }
  body.box(trim,-.4,.732,-.386,.087,.091,.169,.017)
  steering.lathe(0,0,0,[[-.014,.153],[-.02,.169,trim],[-.011,.185,trim],
    [.012,.185,trim],[.02,.167,trim],[.012,.15,trim],[-.014,.153,trim]],32,true)
  steering.box(alloy,0,0,0,.317,.027,.011)
  steering.box(graphite,0,-.076,0,.031,.157,.013)
  steering.lathe(0,0,0,[[.004,.056],[.022,.049,alloy],[.023,0,trim]],20,true)
}

export function roadsterCabin(kit,{body,steering,doors,shape,detail,horizon}){
  const {finish,trim,black}=kit
  const materials={...kit,ivory:finish(0xffefd4,.59),sand:finish(0xd7bd98,.66),
    welt:finish(0x8f6843,.54),thread:finish(0xeb9638,.46,.1,.08)}
  if(detail)body.box(black,0,.187,-.04,1.586,.079,1.67)
  else body.quad(black,[-.803,.236,-.805],[-.803,.236,.71],[.803,.236,.71],[.803,.236,-.805])
  if(horizon)body.quad(trim,[-.796,.236,.7],[-.796,.88,.7],[.796,.88,.7],[.796,.236,.7])
  else body.box(trim,0,.547,.669,1.576,.662,.098,detail?.03:0)
  for(const side of [-1,1]){
    bucket(body,materials,side,detail,horizon)
    lining(detail?doors.get(side):body,materials,side,shape,detail,horizon)
  }
  if(!horizon)consoleTrim(body,materials,detail)
  dash(body,steering,materials,shape,detail,horizon)
}
