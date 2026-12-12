import {BufferGeometry,Float32BufferAttribute,Color} from 'three'

const iron=0x282728,gold=0xe9b75e,brass=0xb88743,cream=0xf9e2b9,shadow=0x1f191b
const sides=[-1,1],half=Math.PI/2
// Canvas, contrast stripe, hem, projection, number of drops. The restaurants
// have shallower sheet metal marquees with an illuminated soffit.
const shops=[
  [0x20564d,0x295e52,0xe8b765,1.64,15],
  [0xa22329,0xf8dfb4,0xe5a659,1.88,19],
  [0x256c62,0x80ad8d,0xe9c481,1.43,0],
  [0xcd4436,0xf5c462,0xffe6b0,1.49,15],
  [0x127966,0xeddec0,0xcfa14f,1.77,17],
  [0x252f47,0x9baaaa,0xf7d696,1.76,0],
  [0x235373,0x9bb9c2,0xf6e5c1,1.23,0],
  [0x6d2544,0x792e4c,0xe9b77b,1.44,13],
  [0x367f88,0xfaf1d9,0xebb35a,1.93,19],
  [0xa03023,0xaa3324,0xffd36c,1.84,17],
  [0xda6136,0xfde5b9,0xfff0c8,1.63,15],
  [0x862a2b,0xb88743,0xecbe73,1.94,0]
]

// Small, flat inlays, seams and the two faces of the canvas. Vertex tints
// darken the root of the fabric, inner reveals and tops of the tile fields.
function sheets(kit){
  const batches=new Map(),tint=new Color()
  function quad(finish,color,a,b,c,d,low=1,high=1){
    if(!batches.has(finish))batches.set(finish,{p:[],rgb:[],index:[]})
    const {p,rgb,index}=batches.get(finish),n=p.length/3
    p.push(...a,...b,...c,...d)
    tint.setHex(color)
    for(const k of [low,low,high,high])rgb.push(tint.r*k,tint.g*k,tint.b*k)
    index.push(n,n+1,n+2,n,n+2,n+3)
  }
  function face(finish,color,x,y,z,w,h,low,high){
    const a=x-w/2,b=x+w/2,t=y+h/2,u=y-h/2
    quad(finish,color,[a,u,z],[b,u,z],[b,t,z],[a,t,z],low,high)
  }
  function flush(){
    for(const [finish,{p,rgb,index}] of batches){
      const g=new BufferGeometry()
      g.setAttribute('position',new Float32BufferAttribute(p,3))
      g.setAttribute('color',new Float32BufferAttribute(rgb,3))
      g.setIndex(index)
      kit.add(finish,0xffffff,g)
    }
  }
  return {quad,face,flush}
}

function canopy({box},lot,{quad,face},detail){
  const [cloth,contrast,hem,z,count]=shops[lot.id]
  // Keep the first two canopies clear of the gate's outer columns.
  const besideGate=lot.id===0||lot.id===3
  const w=besideGate?4.06:4.84,lamp=besideGate?2.28:2.83
  if(!count){
    if(!detail){
      box('metal',cloth,0,3.54,z/2,2*w,.32,z)
      box('brass',hem,0,3.409,z/2,2*w+.045,.047,z+.064)
      box('ceramic',contrast,0,3.681,z/2,2*w+.08,.064,z+.08)
      box('glow',cream,0,3.366,z-.14,9.32,.03,.053)
    }else{
      for(const y of [3.484,3.582,3.614])face('brass',hem,0,y,z+.006,9.65,.012)
      for(let i=-19;i<=19;i++)box('glow',0xffc67d,i*.24,3.531,z,.055,.055,.045,0,0,Math.PI/4)
      for(let i=-4;i<=4;i++)box('ceramic',contrast,i*1.07,3.37,z/2,.029,.033,z-.35)
    }
  }else{
    // Stripes continue over the front rail. The outer canvas and lining
    // share an edge at the roll, while the lower edge bows in the breeze.
    const pitch=2*w/count
    function fabric(color,a,b,c,d){
      quad('leather',color,a,b,c,d,1,.77)
      quad('leather',color,b,a,d,c,.69,.46)
    }
    for(let i=0;i<count;i++){
      const l=i*pitch-w,r=l+pitch,tone=i%2?contrast:cloth
      if(!detail)fabric(tone,[l,3.52,z],[r,3.52,z],[r,3.76,.16],[l,3.76,.16])
      else{
        const x=l+.018
        quad('leather',hem,[x,3.526,z],[x+.012,3.526,z],[x+.012,3.766,.16],[x,3.766,.16])
      }
      const fold=(u,offset)=>{
        const curve=Math.sin(Math.PI*u)
        return [l+pitch*u,3.395-.109*curve+offset,z+.029*curve]
      }
      for(let j=0;j<4;j++){
        const a=j/4,b=a+.25
        if(!detail)fabric(tone,fold(a,0),fold(b,0),[l+pitch*b,3.52,z],[l+pitch*a,3.52,z])
        else{
          const edge=(u,h)=>{const p=fold(u,h);p[2]+=.005;return p}
          quad('leather',hem,edge(a,.007),edge(b,.007),edge(b,.031),edge(a,.031))
        }
      }
    }
    if(!detail){
      box('metal',iron,0,3.474,z-.049,2*w+.03,.046,.057)
      for(const s of sides)box('glow',cream,s*2.85,3.445,.465,lamp,.048,.068)
    }
  }
  if(detail){
    // Diagonal steel outriggers with short lugs bolted to the transom.
    for(const x of [.15-w,-1.13,1.13,w-.15]){
      const end=count?3.475:3.35,length=z-.18,rise=end-3.27
      box('metal',iron,x,3.389,.19,.104,.331,.091)
      box('metal',brass,x,3.27+rise/2,.14+length/2,.042,.047,Math.hypot(length,rise),-Math.atan2(rise,length))
      if(count)box('metal',iron,x,3.565,.16+length/2,.037,.054,Math.hypot(length,.24),Math.atan2(.24,length))
    }
    if(count)for(const s of sides){
      box('metal',iron,s*2.85,3.501,.465,lamp+.062,.07,.117)
      for(const a of sides)box('metal',iron,s*2.85+a*lamp*.41,3.578,.327,.044,.142,.321)
    }
  }
}

function doorLights({face,quad},id,x){
  const [cloth,,hem,,drops]=shops[id]
  if(!drops){
    // Pleated cafe curtains behind a pair of gilded roundels.
    for(let i=-5;i<=5;i++){
      const u=x+i*.062
      face('leather',i%2?0x762322:0xad4032,u,1.322,-.546,.062,.847,.37,1)
    }
    face('brass',brass,x,1.742,-.539,.694,.028)
    const p=(r,i)=>[x+r*Math.cos(i*Math.PI/12),2.113+r*Math.sin(i*Math.PI/12),-.513]
    for(const r of [.203,.25])for(let i=0;i<24;i++){
      quad('brass',gold,p(r,i),p(r,i+1),p(r-.015,i+1),p(r-.015,i))
    }
    for(const a of sides){
      face('brass',gold,x+.146*a,2.113,-.512,.014,.262)
      face('brass',gold,x,2.113+.146*a,-.512,.262,.014)
    }
  }else if([1,3,8,10].includes(id)){
    // Frosted bands on the bakery doors, with a sheaf of wheat.
    face('ceramic',0xa6b5a8,x,1.341,-.549,.697,.902,.54,1)
    for(const a of sides)face('ceramic',cream,x,1.88+a*.044,-.547,.697,.029)
    face('matte',cloth,x,1.439,-.544,.017,.444)
    for(let i=0;i<4;i++){
      const y=1.312+i*.084
      quad('matte',cloth,[x,y,-.54],[x+.064,y+.012,-.54],[x+.107,y+.109,-.54],[x+.041,y+.091,-.54])
      quad('matte',cloth,[x,y,-.54],[x-.041,y+.091,-.54],[x-.107,y+.109,-.54],[x-.064,y+.012,-.54])
    }
  }else{
    // Inlaid fretwork framing the tea merchants' etched lights.
    for(const s of sides){
      face('brass',hem,x+s*.273,1.83,-.514,.014,1.768)
      face('brass',hem,x,1.83+s*.878,-.514,.56,.014)
      for(const a of sides){
        face('brass',hem,x+a*.21,1.83+s*.763,-.51,.013,.345)
        face('brass',hem,x+a*.208,1.83+s*.794,-.51,.26,.015)
        face('ceramic',cloth,x+a*.131,1.83+s*.707,-.512,.119,.115)
      }
    }
  }
}

function entrance({box,cyl},{base,sign,accent,id},art,detail){
  const {face}=art
  const landing=Math.max(...sides.flatMap(s=>[-.57,.47].map(z=>base(.985*s,z))))+.03
  const fall=landing-Math.min(...sides.map(s=>base(s*.985,.49)))
  const steps=Math.ceil(fall/.18),rise=fall/steps
  if(!detail){
    // The stair descends into the paving on its uphill side. Each block
    // continues down below the lowest corner of the sidewalk it meets.
    for(let i=0;i<steps;i++){
      const y=landing-i*rise,d=1.035/steps,z=.505-(steps-i-.5)*d
      box('marble',i===0?0xe4d4b7:0xb6a695,0,y-.48,z,2,.96,d)
    }
    box('wood',sign,0,landing-.23,-.99,2.01,.46,.98)
    box('wood',sign,0,1.73,-.646,2,3.56,.155)
    box('wood',shadow,0,2.989,-.2,1.99,.109,.77)
    for(const s of sides){
      const x=s*.49
      face('ceramic',0x33403e,x,1.83,-.558,.728,1.922,1,.32)
      face('glass',0xb8d2cc,x,1.83,-.521,.728,1.922)
      box('wood',accent,s*.078,(2.95+landing)/2,-.55,.143,2.95-landing,.09)
      box('brass',gold,s*.085,landing+1.12,-.423,.037,.49,.041)
      box('glow',0xffcd83,s*1.13,2.34,.298,.143,.356,.134)
    }
    face('glow',0xe0b17d,0,3.243,-.55,1.91,.408,1,.45)
    return
  }
  for(let i=0;i<steps;i++){
    const y=landing-i*rise,z=.505-(steps-i-1)*1.035/steps
    box('brass',brass,0,y-.012,z-.016,1.96,.031,.043)
    box('ceramic',sign,0,y-.017,z-.061,1.965,.042,.016)
  }
  for(const s of sides){
    const x=s*.49
    doorLights(art,id,x)
    for(const a of sides){
      box('brass',brass,x+a*.357,1.83,-.521,.022,1.922,.028)
      box('wood',accent,x,1.83+a*.96,-.534,.768,.042,.072)
      box('brass',gold,s*.085,landing+1.12+a*.192,-.46,.033,.04,.089)
    }
    box('brass',brass,x,landing+.101,-.547,.921,.183,.025)
    face('wood',shadow,x,.695,-.561,.699,.213)
    face('wood',accent,x,.695,-.553,.649,.175,.52,1)
    box('brass',brass,s*.087,landing+.716,-.491,.068,.077,.027,0,0,Math.PI/4)
    face('metal',iron,s*.087,landing+.716,-.474,.009,.029)
    // Stepped cast-bronze opal sconces on the door jambs.
    const u=s*1.13
    box('metal',iron,u,2.34,.19,.235,.589,.088)
    for(const a of sides){
      box('brass',gold,u,2.34+a*.191,.291,.191,.041,.196)
      box('brass',brass,u,2.34+a*.228,.275,.131,.055,.169)
      box('metal',iron,u+a*.067,2.34,.365,.014,.349,.019)
    }
    box('brass',gold,u,2.34,.366,.016,.351,.022)
  }
  // A low sunrise of radially cut lights above the double doors.
  for(let i=-4;i<=4;i++){
    const angle=i*.281,x=.92*Math.sin(angle),y=.42*Math.cos(angle)
    box('brass',brass,x/2,3.04+y/2,-.519,.023,Math.hypot(x,y),.033,0,0,-Math.atan2(x,y))
  }
  cyl('brass',gold,0,3.061,-.483,.109,.109,.047,14,half)
}

function mullion(id){
  return [.95,.74,-.892,.614][id%4]
}

function facade({box},lot,{face}){
  const {sign,trim}=lot
  box('wood',0x4e2f27,0,1.48,-1.54,10.32,6.96,.08)
  box('wood',sign,0,4.225,-.657,10.32,1.47,1.69)
  box('marble',trim,0,4.902,.111,10.32,.116,.462)
  box('wood',sign,0,3.66,.102,10.32,.27,.325)
  for(const s of sides){
    const x=2.885*s
    // The returns enclose real, metre-deep display cases. Tops of the
    // marble shelves are the shared datum for all the window dressing.
    box('wall',lot.wall,s*4.83,.745,-.69,.66,5.49,1.62)
    box('wood',sign,s*1.13,.745,-.673,.28,5.49,1.654)
    box('wall',0x6d6057,x,-.475,-.71,3.23,3.05,1.58)
    box('marble',trim,x,1.095,-.661,3.23,.09,1.678)
    face('glass',0xb7d5ce,x,2.315,-.033,3.23,2.35)
    box('wood',sign,x,2.985,.004,3.23,.09,.204)
    box('wood',sign,x+s*mullion(lot.id),2.04,.002,.054,1.8,.132)
    box('brass',brass,s*4.608,4.308,.215,.048,1.043,.085)
  }
}

function dado({box},{base,sign,accent,trim,id},{face,quad},s){
  const x=2.885*s,pitch=3.23/10
  // Vary the firing by tile. Stop each course as it meets the pavement.
  for(let i=0;i<10;i++){
    const u=x+(i-4.5)*pitch
    const bottom=Math.min(base(u-pitch/2,.09),base(u+pitch/2,.09))
    for(let j=0;j<14;j++){
      const top=1.05-j*.186
      if(top<bottom-.01)break
      const shade=.77+.23*((i*17+j*31+id*37)%19)/18
      const color=j===1?sign:id%3===0?trim:accent
      face('ceramic',color,u,top-.093,.09,pitch-.008,.178,shade,j?shade*.91:.39)
      if(j===1){
        const y=top-.093
        quad('brass',gold,[u,y-.059,.097],[u+.066,y,.097],[u,y+.059,.097],[u-.066,y,.097])
      }
    }
  }
  box('wood',sign,x,1.021,.126,3.23,.065,.097)
  face('brass',gold,x,1.01,.181,3.23,.016)
  // A cast iron cellar vent in the exposed downhill end.
  const u=s*3.596
  if(base(u,.1)<-.42){
    const y=base(u,.1)+.44
    box('marble',trim,u,y,.125,1.121,.509,.109)
    face('metal',iron,u,y,.185,1.031,.426)
    for(let i=-3;i<=3;i++)box('metal',0x58635f,u,y+i*.057,.207,1.012,.022,.056,.41)
    for(const a of sides)face('metal',iron,u+a*.27,y,.243,.028,.425)
  }
}

function trimCase({box},lot,{face,quad},s){
  const {trim,sign,accent,id,base}=lot
  const x=2.885*s,post=4.831*s,foot=base(post,.12)+.36
  // Fluted plaster pilasters over polished granite boots.
  box('marble',0x554942,post,foot-.38,.152,.576,.76,.131)
  box('wood',accent,post,(foot+3.49)/2,.146,.469,3.49-foot,.109)
  box('marble',trim,post,foot,.173,.61,.103,.152)
  box('wood',sign,post,3.453,.173,.61,.109,.152)
  for(let i=-2;i<=2;i++){
    const u=post+i*.076,h=3.244-foot-Math.abs(i)*.062
    face('wood',sign,u,foot+.14+h/2,.208,.047,h,.9,.51)
    face('brass',brass,u+.016,foot+.14+h/2,.214,.009,h)
  }
  const jamb=s*1.13
  for(const a of sides){
    const low=base(jamb,.185)-.075
    face('brass',brass,jamb+a*.1,(3.48+low)/2,.162,.016,3.48-low)
    box('wood',accent,x+a*1.599,2.31,.02,.057,2.36,.124)
    face('brass',brass,x+a*1.599,2.31,.087,.014,2.36)
  }
  face('brass',gold,x+s*mullion(id),2.04,.073,.013,1.8)
  face('brass',gold,x,2.994,.113,3.23,.017)
  box('wood',accent,x,1.159,.054,3.23,.041,.182)
  // Alternate clear leaded lights and colored kites above the picture glass.
  const panes=id%2?7:5,width=3.23/panes
  for(let i=0;i<panes;i++){
    const u=x+(i-(panes-1)/2)*width
    if(i)face('wood',sign,u-width/2,3.26,.026,.034,.46)
    const y=3.26,r=width*.32
    quad('brass',gold,[u,y-.224,.041],[u+r,y,.041],[u,y+.224,.041],[u-r,y,.041])
    quad('ceramic',i%2?accent:sign,[u,y-.195,.047],[u+r-.022,y,.047],[u,y+.195,.047],[u-r+.022,y,.047],1,.52)
    quad('glow',i%2?0xd97743:0xeabe78,[u,y-.116,.054],[u+.064,y,.054],[u,y+.116,.054],[u-.064,y,.054])
  }
  // Stacked lozenges on either end of the enamel signboard.
  for(let i=-1;i<=1;i++){
    const y=4.31+i*.234,r=i?.061:.152
    quad('brass',gold,[post,y-r,.201],[post+r,y,.201],[post,y+r,.201],[post-r,y,.201])
  }
}

export function jadeStore(kit,lot,detail){
  const art=sheets(kit)
  if(!detail)facade(kit,lot,art)
  else for(const s of sides){
    dado(kit,lot,art,s)
    trimCase(kit,lot,art,s)
  }
  canopy(kit,lot,art,detail)
  entrance(kit,lot,art,detail)
  art.flush()
}
