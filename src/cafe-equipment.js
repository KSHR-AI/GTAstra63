import * as T from 'three'

// Appliance coordinates are in metres from the boiler centreline on the
// worktop. +Z points towards the street. Everything goes into the café's
// shared material batches, including the lettering and instrument faces.
const origin=[-2.442,1.05,-5.651]
const pi=Math.PI,both=[-1,1]
const chrome=0xd5d7d4,silver=0x979c9c,gunmetal=0x454849,ink=0x171b1b
const gold=0xd9a956,bronze=0x8c6033,ivory=0xffefce,china=0xfff6df
const red=0xc82216,oxblood=0x841b15,walnut=0x57271a,coffee=0x4c2512

// Sweep rounded rectangular sections through a rolled edge. The face and
// back share the last tangent rings so broad reflections turn at the rim.
function pressing(w,h,d,r,bevel,steps){
  const positions=[],indices=[],uv=[]
  const count=(steps+1)*4
  function loop(z,inset){
    const start=positions.length/3
    for(let k=0;k<4;k++)for(let i=0;i<=steps;i++){
      const a=(k+i/steps)*pi/2
      const x=(k===0||k===3?1:-1)*(w/2-r)+(r-inset)*Math.cos(a)
      const y=(k<2?1:-1)*(h/2-r)+(r-inset)*Math.sin(a)
      const p=positions.length/3,q=start+(p-start+1)%count
      positions.push(x,y,z)
      uv.push(x/w+.5,y/h+.5)
      if(start)indices.push(p-count,q-count,p,p,q-count,q)
    }
  }
  const flat=d/2-bevel
  for(const s of both)for(let j=0;j<=3;j++){
    const a=(s<0?3-j:j)*pi/6
    loop(s*(flat+bevel*Math.sin(a)),bevel*(1-Math.cos(a)))
  }
  const top=positions.length/3-count
  for(let j=1;j<count-1;j++)indices.push(0,j+1,j,top,top+j,top+j+1)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function workshop(kit){
  function add(kind,color,g,x,y,z){
    g.translate(origin[0]+x,origin[1]+y,origin[2]+z)
    kit.add(kind,color,g)
  }
  function box(kind,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    kit.box(kind,color,x+origin[0],y+origin[1],z+origin[2],w,h,d,rx,ry,rz)
  }
  function shell(kind,color,x,y,z,w,h,d,r,bevel,steps=3,flat=false){
    const g=pressing(w,flat?d:h,flat?h:d,r,bevel,steps)
    if(flat)g.rotateX(-pi/2)
    add(kind,color,g,x,y,z)
  }
  // Cross sections are [height,radius] from bottom to top around +Y.
  // A forward-facing dial uses the same section rotated onto +Z.
  function turn(kind,color,x,y,z,profile,n=16,rx=0){
    const points=profile.map(([height,r])=>new T.Vector2(r,height))
    add(kind,color,new T.LatheGeometry(points,n).rotateX(rx),x,y,z)
  }
  function disc(kind,color,x,y,z,r,d,n=16,rx=0){
    add(kind,color,new T.CylinderGeometry(r,r,d,n).rotateX(rx),x,y,z)
  }
  function pipe(kind,color,r,points,segments,sides=5){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    add(kind,color,new T.TubeGeometry(curve,segments,r,sides),0,0,0)
  }
  return {add,box,shell,turn,disc,pipe}
}

function casing({shell,box,disc,turn}){
  for(const s of both)for(const z of [-.16,.522]){
    disc('matte',ink,s*.534,.018,z,.043,.036,10)
    disc('metal',silver,s*.534,.031,z,.044,.017,10)
  }
  // A low enamel plinth with separate brightwork and a recessed drip tray.
  shell('metal',silver,0,.053,.181,1.264,.04,.855,.106,.012,3,true)
  shell('ceramic',oxblood,0,.079,.18,1.259,.045,.843,.104,.011,3,true)
  shell('metal',chrome,0,.103,.187,1.269,.028,.858,.099,.009,3,true)
  shell('matte',ink,0,.116,.416,1.103,.012,.342,.051,.004,2,true)
  for(let i=-24;i<=24;i++){
    const x=i*.0222
    box('metal',silver,x,.124,.416,.012,.008,.331-.044*(i/24)**12)
  }
  // The main shell projects beyond the inset backplate. A separate crown
  // and drip lip shadow the polished brewing bay.
  shell('ceramic',red,0,.383,-.019,1.232,.582,.503,.091,.062,5)
  shell('metal',chrome,0,.322,.231,1.108,.402,.042,.063,.014)
  shell('metal',0x777e7c,0,.317,.248,1.024,.383,.024,.049,.01)
  shell('metal',gunmetal,0,.525,.015,1.254,.036,.547,.069,.012,3,true)
  shell('metal',chrome,0,.549,.018,1.276,.035,.557,.078,.013,4,true)
  shell('ceramic',red,0,.623,.018,1.268,.138,.549,.064,.04,5)
  shell('metal',chrome,0,.693,.016,1.244,.027,.538,.07,.009,4,true)
  shell('metal',gunmetal,0,.706,.016,1.111,.013,.449,.047,.005,2,true)
  for(let i=-12;i<=12;i++)box('metal',silver,i*.042,.712,.016,.006,.007,.423)
  // Vented shoulders and two bright spears on each end of the crown.
  for(const s of both){
    for(let i=0;i<8;i++){
      const z=-.163+i*.043
      box('matte',oxblood,.617*s,.307,z,.007,.235,.016)
      box('metal',chrome,.622*s,.31,z+.004,.008,.228,.007)
    }
    for(const y of [.602,.631]){
      box('metal',chrome,.636*s,y,.017,.011,.009,.452)
    }
    for(const z of [-.17,.2]){
      turn('brass',gold,s*.539,.7,z,[[0,.018],[.018,.017],[.024,.011],[.08,.011],[.086,.005]],10)
    }
    disc('metal',chrome,s*.539,.768,.015,.007,.371,8,pi/2)
  }
  box('metal',chrome,0,.766,-.17,1.078,.014,.012)
}

// Original single-line signwriting. The S tail returns under the lowercase
// lettering in one long stroke. Both ends tuck back into the enamel.
function signature({pipe,box}){
  const paths=[
    [[25,25],[30,31],[27,36],[17,36],[8,31],[7,26],[13,22],[22,19],[24,14],[18,8],[7,6],[2,10],[4,15],[10,17]],
    [[32,22],[27,11],[29,7],[34,9],[42,22],[37,9],[39,7],[45,11]],
    [[45,11],[50,22],[46,7],[53,18],[59,22],[60,19],[56,10],[58,7],[64,11]],
    [[64,11],[72,23],[73,15],[72,9],[67,7],[64,9],[68,11],[76,10],[81,14]],
    [[81,14],[89,17],[90,21],[86,22],[80,17],[79,11],[82,7],[89,8],[96,14]],
    [[96,14],[104,32],[94,11],[96,7],[102,9],[109,17]],
    [[92,23],[102,24],[112,25]],
    [[12,1],[42,2],[79,2],[113,4]]
  ]
  for(const path of paths){
    const points=path.map(([u,v])=>[(u-57)*.00344,.562+v*.00336,.294])
    pipe('brass',0xffdc85,.00415,points,Math.ceil(path.length*1.55),5)
  }
  for(const s of both)for(let i=-1;i<=1;i++){
    const w=.142-.039*Math.abs(i)
    box('metal',chrome,s*(.467+w/2),.618+.016*i,.294,w,.006,.009)
  }
}

function dial({turn,disc,box}){
  const y=.407
  turn('metal',chrome,0,y,.259,[
    [0,.093],[.024,.093],[.032,.088],[.033,.081],[.025,.074]
  ],28,pi/2)
  disc('ceramic',ivory,0,y,.282,.076,.004,28,pi/2)
  for(let j=0;j<=32;j++){
    const a=(j/32-.5)*pi*1.52,major=j%4===0
    const r=major ? .058 : .062
    box('matte',j>=27?red:ink,r*Math.sin(a),y+r*Math.cos(a),.285,major ? .004 : .002,major ? .016 : .009,.001,0,0,-a)
  }
  const a=.637
  box('matte',ink,-.013*Math.sin(a),y+.013*Math.cos(a),.287,.004,.078,.002,0,0,a)
  disc('brass',bronze,0,y,.288,.009,.006,10,pi/2)
  box('matte',bronze,0,y-.028,.285,.038,.003,.001)
  for(const s of both){
    disc('metal',silver,s*.044,.269,.27,.019,.023,12,pi/2)
    turn('glow',s<0?0xff8630:0x8fc780,s*.044,.269,.282,[[0,.014],[.005,.013],[.009,.009],[.011,.001]],10,pi/2)
  }
}

function groups({turn,disc,box,shell,pipe},s){
  const x=s*.242,z=.385
  // A two-piece cast flange carries each lever, piston and group head.
  shell('metal',silver,x,.433,.318,.152,.177,.141,.04,.019)
  turn('metal',chrome,x,0,z,[
    [.286,.062],[.292,.078],[.319,.078],[.324,.069],[.342,.067],
    [.351,.076],[.455,.076],[.468,.067],[.485,.064],[.494,.054]
  ],18)
  disc('brass',gold,x,.34,z,.075,.013)
  disc('matte',ink,x,.287,z,.077,.011)
  disc('metal',chrome,x,.511,z,.023,.076,12)
  for(const side of both)box('metal',chrome,x+.033*side,.532,z,.013,.114,.054)
  turn('metal',chrome,x,.581,z,[[0,.027],[.032,.027],[.061,.013],[.28,.012],[.289,.019]],12,.259)
  disc('brass',gold,x,.576,z+.035,.018,.009,10,pi/2)
  turn('wood',walnut,x,.581,z,[[.268,.018],[.286,.026],[.376,.03],[.397,.025],[.403,.01],[.403,.001]],12,.259)
  turn('brass',gold,x,.581,z,[[.267,.019],[.275,.026],[.287,.026]],10,.259)
  disc('metal',silver,x,.276,z,.071,.014)
  turn('metal',chrome,x,0,z,[[.252,.016],[.26,.038],[.272,.051],[.288,.059]],12)
  // Two spouts bent apart, with a dark rolled handle and brass ferrule.
  for(const k of both){
    pipe('metal',chrome,.008,[[x,.258,z],[x,.237,z],[x+.017*k,.229,z],[x+.019*k,.218,z]],5,6)
  }
  disc('metal',chrome,x,.292,.472,.014,.121,10,pi/2)
  disc('brass',bronze,x,.292,.528,.024,.029,12,pi/2)
  turn('leather',0x241a16,x,.292,.531,[[0,.018],[.018,.023],[.126,.027],[.148,.031],[.16,.026],[.161,.001]],12,pi/2)
  disc('brass',gold,x,.292,.692,.011,.004,10,pi/2)
}

function steam({pipe,turn,disc,box},s){
  const x=s*.484
  // Bakelite handwheel, brass stopcock and a bent, insulated wand.
  disc('metal',gunmetal,x,.617,.296,.046,.021,14,pi/2)
  turn('brass',gold,x,.617,.296,[[.009,.039],[.019,.039],[.023,.02],[.07,.02]],14,pi/2)
  turn('leather',ink,x,.617,.296,[[.039,.02],[.044,.058],[.058,.062],[.091,.057],[.098,.044],[.099,.013]],16,pi/2)
  disc('brass',gold,x,.617,.396,.023,.008,12,pi/2)
  box('matte',ink,x,.617,.401,.031,.004,.002)
  for(let j=0;j<8;j++){
    const a=j*pi/4
    disc('leather',ink,x+.059*Math.cos(a),.617+.059*Math.sin(a),.365,.011,.034,6,pi/2)
  }
  disc('metal',chrome,x,.473,.284,.04,.079,14,pi/2)
  disc('brass',bronze,x,.468,.332,.028,.035,8,pi/2)
  pipe('metal',chrome,.011,[[x,.471,.347],[x,.422,.381],[s*.537,.369,.43],
    [s*.567,.327,.451],[s*.552,.205,.469]],10,7)
  pipe('leather',ink,.018,[[s*.497,.402,.403],[s*.539,.365,.433],[s*.558,.348,.446]],5,8)
  disc('metal',silver,s*.552,.201,.47,.015,.037,8)
}

function grinder({shell,turn,disc,box,add},x,pale){
  const z=-.035,tint=pale?0xddd5b7:oxblood
  shell('matte',ink,x,.018,.024,.306,.036,.435,.056,.01,2,true)
  shell('ceramic',tint,x,.048,.022,.3,.064,.427,.054,.017,3,true)
  turn('ceramic',tint,x,0,z,[
    [.071,.125],[.099,.124],[.139,.105],[.245,.104],[.278,.121],
    [.316,.132],[.392,.131],[.413,.123],[.424,.093]
  ],14)
  disc('metal',chrome,x,.294,z,.13,.013,14)
  disc('matte',ink,x,.428,z,.108,.026,14)
  disc('brass',gold,x,.443,z,.115,.019,14)
  // Stepped grind collar, graduated on its exposed front half.
  for(let i=-7;i<=7;i++){
    const a=i*.19
    box('matte',ink,x+.115*Math.sin(a),.443,z+.115*Math.cos(a),.003,i%4 ? .008 : .015,.002,0,a)
  }
  // Cast dosing chamber, fork for the filter and on/off rocker.
  box('metal',silver,x,.321,.087,.136,.116,.139)
  turn('metal',chrome,x,0,.15,[
    [.181,.021],[.21,.027],[.232,.064],[.246,.068],[.341,.068],[.356,.063],[.356,.001]
  ],14)
  disc('matte',ink,x,.349,.15,.07,.019,12)
  disc('brass',bronze,x,.251,.15,.069,.016,12)
  disc('ceramic',tint,x,.301,.218,.031,.008,12,pi/2)
  for(const k of pale?both:[0])box('brass',gold,x+.005*k,.301,.224,.005,.032,.004)
  for(const s of both){
    box('metal',chrome,x+s*.044,.138,.161,.012,.018,.142)
  }
  box('metal',silver,x,.14,.085,.101,.042,.033)
  box('matte',ink,x,.052,.239,.061,.042,.015)
  box('glow',pale?0xff9c38:0x96c394,x,.052,.249,.036,.021,.008)

  // Glass hopper with a sloped bed of coffee and individually turned beans
  // at the exposed edge. The two reservoirs have different fill heights.
  const fill=pale ? .596 : .687
  turn('glass',0xddede6,x,0,z,[
    [.449,.051],[.47,.057],[.543,.139],[.566,.147],[.731,.144]
  ],18)
  const bed=new T.LatheGeometry([
    [.044,.444],[.05,.473],[.124,.546],[.129,.566],
    [.13,fill-.017],[.126,fill],[.001,fill+.013]
  ].map(p=>new T.Vector2(...p)),24)
  // Irregular upper edge with a stippled mass of medium and dark roast
  // below. Leave a few millimetres between the beans and the glass wall.
  const positions=bed.attributes.position,tone=[]
  for(let i=0;i<positions.count;i++){
    const a=Math.atan2(positions.getX(i),positions.getZ(i))
    const edge=Math.max(0,positions.getY(i)-fill+.018)
    positions.setY(i,positions.getY(i)+edge*.35*Math.sin(4*a))
    const c=.92+.37*Math.sin(a*7.03+positions.getY(i)*92)
    tone.push(c,c,c)
  }
  bed.setAttribute('color',new T.Float32BufferAttribute(tone,3))
  bed.computeVertexNormals()
  add('matte',pale?0x6d3f26:0x3b2017,bed,x,0,z)
  const bean=new T.SphereGeometry(1,5,3).scale(.014,.008,.009)
  for(let i=0;i<30;i++){
    const a=i*2.39996
    const r=i<16 ? .117 : .126
    const y=i<16 ? fill+.003+.008*Math.sin(4*a) : fill-(fill-.561)*((i*7)%19)/19
    const g=bean.clone().rotateZ(.57*Math.sin(a)).rotateY(i*1.463)
    add('leather',[0x754429,0x4b2c20,0x905739,0x391b0e][i%4],g,x+r*Math.cos(a),y,z+r*Math.sin(a))
  }
  turn('matte',ink,x,0,z,[[.727,.149],[.742,.15],[.754,.139],[.761,.033],[.77,.022],[.78,.022],[.783,.001]],14)
  disc('metal',chrome,x,.734,z,.151,.009,14)
}

function cup({turn,pipe,disc},x,y,z,side,inverted=false,scale=1){
  const R=scale
  const height=.076
  const profile=[[0,.026],[.007,.029],[.014,.036],[.029,.042],[.065,.047],[height,.049],[height,.044],[.06,.042],[.014,.025],[.014,.001]]
  const rim=inverted?y:y+R*height
  const base=inverted?y+R*height:y
  turn('ceramic',china,x,base,z,profile.map(([h,r])=>[h*R,r*R]),13,inverted?pi:0)
  if(inverted)disc('ceramic',ivory,x,base-.003,z,.026*R,.006,10)
  else disc('matte',coffee,x,rim-.007*R,z,.043*R,.003,14)
  turn('brass',gold,x,rim+(inverted?1:-1)*.007*R,z,[[-.0011,.049*R],[.0011,.049*R]],13)
  pipe('ceramic',china,.0065*R,[[.045,.06],[.066,.063],[.071,.043],[.055,.023],[.036,.021]]
    .map(([u,v])=>[x+side*u*R,base+(inverted?-1:1)*v*R,z]),8,5)
}

function served(w,x,z,side){
  w.turn('ceramic',ivory,x,0,z,[
    [0,.048],[.005,.06],[.022,.112],[.026,.11],[.02,.096],[.011,.063],[.008,.001]
  ],18)
  cup(w,x,.008,z,side,false,1.31)
  w.disc('matte',0xba773b,x,.1006,z,.054,.001,18)
  // Feathered milk lines and drag through the centre of the crema.
  for(let i=0;i<4;i++){
    const depth=z-.026+i*.013,r=.03-.002*i
    w.pipe('ceramic',china,.0025,[[x-r,.102,depth],[x-r*.69,.102,depth+.012],
      [x,.102,depth+.019],[x+r*.69,.102,depth+.012],[x+r,.102,depth]],7,4)
  }
  w.pipe('ceramic',china,.00175,[[x,.103,z-.044],[x,.103,z+.04]],1,4)
}

function pitcher({add,pipe}){
  // Pull the mouth of the jug out into a pouring spout and turn the inside
  // wall back down to the base, visible through the opening.
  const profile=[[.075,0],[.083,.009],[.085,.068],[.071,.163],[.072,.179],[.068,.178],[.066,.165],[.08,.014],[.001,.01]]
  const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),20)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const tip=Math.max(0,-p.getZ(i)/.071)**15*T.MathUtils.smoothstep(p.getY(i),.105,.18)
    p.setZ(i,p.getZ(i)-.028*tip)
    p.setY(i,p.getY(i)+.017*tip)
  }
  g.computeVertexNormals()
  add('metal',chrome,g,-.74,0,.447)
  pipe('metal',silver,.011,[[-.74,.15,.509],[-.74,.148,.562],[-.74,.113,.581],
    [-.74,.058,.565],[-.74,.051,.523]],8,6)
}

export function cafeEquipment(kit){
  const w=workshop(kit)
  casing(w)
  signature(w)
  dial(w)
  for(const s of both){
    groups(w,s)
    steam(w,s)
    cup(w,s*.242,.128,.385,s)
    for(const x of [.164,.364])cup(w,s*x,.716,.039,s,true)
  }
  pitcher(w)
  grinder(w,.892,false)
  grinder(w,1.269,true)
  served(w,.895,.467,-1)
  served(w,1.261,.531,1)
}
