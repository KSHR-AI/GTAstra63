import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three'

const tau=2*Math.PI
const {cos,sin}=Math
const stone=0xc5bcaa

// Ring sections share vertices across their seam. The last figure in a
// section is the brightness, used to darken the undercuts of the carving.
function carving(kit,x0,y0,z0){
  const positions=[],tones=[],indices=[]
  function point(x,y,z,t){
    const v=t*(.99+.025*sin(37*x+19*y-27*z))
    tones.push(v,v,v)
    positions.push(x+x0,y+y0,z+z0)
    return tones.length/3-1
  }
  function join(a,b,n,closed=true){
    for(let i=0;i<(closed?n:n-1);i++){
      const j=(i+1)%n
      indices.push(a+i,a+j,b+i,b+i,a+j,b+j)
    }
  }
  function cap(ring,center,n,top){
    for(let i=0;i<n;i++){
      const a=ring+i,b=ring+(i+1)%n
      if(top)indices.push(center,a,b)
      else indices.push(center,b,a)
    }
  }
  function loft(rows,n=12){
    let last
    rows.forEach(([x,y,z,rx,rz,t=1],k)=>{
      const start=positions.length/3
      for(let i=0;i<n;i++){
        const a=tau*i/n
        point(x+rx*sin(a),y,z+rz*cos(a),t)
      }
      if(k)join(last,start,n)
      else cap(start,point(x,y,z,t),n,false)
      if(k===rows.length-1)cap(start,point(x,y,z,t),n,true)
      last=start
    })
  }
  function oval(x,y,z,rx,ry,rz,t=1,n=8,m=5,tilt=0){
    const ca=cos(tilt),sa=sin(tilt)
    function vertex(u,v,w){
      return point(x+rx*u*ca-ry*v*sa,y+ry*v*ca+rx*u*sa,z+rz*w,t*(.91+.23*v))
    }
    let last
    for(let k=1;k<m;k++){
      const a=(k/m-.5)*Math.PI,start=positions.length/3
      for(let i=0;i<n;i++)vertex(cos(a)*sin(tau*i/n),sin(a),cos(a)*cos(tau*i/n))
      if(k===1)cap(start,vertex(0,-1,0),n,false)
      else join(last,start,n)
      if(k===m-1)cap(start,vertex(0,1,0),n,true)
      last=start
    }
  }
  // Carry the section frame along a tapered stroke, from the root to
  // the end of a lock, whisker, or raised band.
  function sweep(path,t=1,n=6){
    const line=path.map(p=>new Vector3().fromArray(p))
    const axis=new Vector3(),u=new Vector3(),v=new Vector3()
    let last
    path.forEach(([x,y,z,r,shade=1],k)=>{
      const end=k===path.length-1
      axis.subVectors(line[end?k:k+1],line[k?k-1:0]).normalize()
      if(!k){
        if(Math.abs(axis.x)<.1)u.set(1,0,0)
        else if(Math.abs(axis.z)<.9)u.set(0,0,1)
        else u.set(0,1,0)
      }
      v.crossVectors(axis,u).normalize()
      u.crossVectors(v,axis)
      const start=positions.length/3
      for(let i=0;i<n;i++){
        const a=tau*i/n,p=cos(a)*r,q=sin(a)*r
        point(x+p*u.x+q*v.x,y+p*u.y+q*v.y,z+p*u.z+q*v.z,t*shade)
      }
      if(k)join(last,start,n)
      else cap(start,point(x,y,z,t*shade),n,false)
      if(end)cap(start,point(x,y,z,t*shade),n,true)
      last=start
    })
  }
  function finish(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(positions,3))
    g.setAttribute('color',new Float32BufferAttribute(tones,3))
    g.setIndex(indices)
    kit.add('wall',stone,g)
  }
  return {point,join,cap,loft,oval,sweep,finish}
}

function pedestal({point,join,cap,sweep,oval},floor){
  // Eight-sided courses with a recessed waist and projecting drip edges.
  // Duplicate each arris so the masonry stays crisp under grazing light.
  const courses=[
    [null,.63,.70,.39],[-.78,.63,.70,.84],[-.73,.58,.65,1],
    [-.70,.58,.65,.63],[-.69,.60,.67,.96],[-.64,.60,.67,.97],
    [-.60,.53,.60,.73],[-.31,.53,.60,.53],[-.28,.60,.67,.94],
    [-.24,.60,.67,.89],[-.23,.55,.62,.49],[-.19,.55,.62,.57],
    [-.13,.63,.70,.86],[-.1,.646,.72,.98],[-.02,.646,.72,.94],
    [0,.626,.70,1.03]
  ]
  function outline([h,w,d,t]){
    return [[-w+.08,d],[w-.08,d],[w,d-.08],[w,-d+.08],[w-.08,-d],
      [-w+.08,-d],[-w,-d+.08],[-w,d-.08]].map(([x,z])=>[x,h??floor(x,z),z,t])
  }
  let lower=outline(courses[0])
  for(const course of courses.slice(1)){
    const upper=outline(course)
    lower.forEach((p,i)=>{
      const j=(i+1)%8,a=point(...p)
      point(...lower[j])
      point(...upper[i])
      point(...upper[j])
      // Join the two edges using the same winding as the round sections.
      join(a,a+2,2,false)
    })
    lower=upper
  }
  const start=point(...lower[0])
  lower.slice(1).forEach(p=>point(...p))
  cap(start,point(0,0,0,.34),8,true)
  for(const s of [-1,1]){
    // Linked lozenges and raised bosses wrap around the four faces.
    for(const front of [true,false]){
      const v=(u,y,r)=>front?[u,y,s*.604,r]:[s*.534,y,u,r]
      const span=front ? .144 : .168
      for(const k of [-1,0,1]){
        const x=k*span*2
        sweep([v(x-span,-.456,.021),v(x,-.345,.021),v(x+span,-.456,.021),
          v(x,-.564,.021),v(x-span,-.456,.021)],.94,5)
        oval(...v(x,-.455,.055),.055,.055,1,6,4)
      }
    }
  }
}

function body({oval,loft,sweep},side){
  loft([[0,-.006,-.28,.28,.28,.41],[0,.21,-.265,.35,.346,.7],
    [0,.47,-.20,.302,.347,.69],[0,.68,-.119,.342,.39,.86],
    [0,.84,-.05,.4,.41,.78],[0,1.01,-.02,.38,.38,.42],
    [0,1.25,.014,.32,.31,.52]],16)
  for(const s of [-1,1]){
    const raised=s===-side
    const h=raised?(side>0 ? .35 : .25):0
    // Folded hind legs, broad elbows and the bend of the wrist.
    oval(.294*s,.338,-.27,.207,.329,.334,.91,12,8,-.21*s)
    oval(.35*s,.098,-.1,.155,.106,.286,.76)
    sweep([[.446*s,.518,-.387,.012,.62],[.478*s,.409,-.445,.024],
      [.462*s,.279,-.393,.034],[.472*s,.244,-.264,.035],[.476*s,.292,-.148,.03],
      [.485*s,.391,-.139,.029],[.498*s,.461,-.245,.028],
      [.514*s,.405,-.313,.025],[.504*s,.354,-.254,.009]],.99)
    for(let i=0;i<3;i++)oval((.441-.079*i)*s,.073,.075+.03*i,.062,.067,.093,.86,7,4)
    loft([[.27*s,h+.083,.366,.121,.144,.69],[.274*s,h+.2,.33,.131,.144,.91],
      [.267*s,.551+h*.33,.229,.124,.128,.85],[.287*s,.71,.147,.158,.199,1],
      [.253*s,.893,.1,.201,.209,.87],[.245*s,1.06,.035,.139,.172,.59]])
    oval(.272*s,h+.111,.419,.184,.116,.192,.95,10,6)
    for(let i=-1;i<=1;i++){
      const x=.272*s+i*.102,z=.562-.032*Math.abs(i)
      oval(x,h+.079,z,.072,.084,.107,.97)
      oval(x,h+.056,z+.073,.037,.045,.049,1.08,6,4)
    }
    sweep([[.406*s,.707,.17,.035,.57],[.43*s,.613,.111,.071],
      [.414*s,.523,.053,.052],[.393*s,.5,-.041,.012]],.88)
    // Cord collar dips towards a bell at the breast.
    sweep([[0,.787,.362,.037],[.196*s,.824,.319,.04],[.32*s,.87,.294,.044],
      [.435*s,.902,.224,.043],[.46*s,.938,.091,.041],[.415*s,.964,-.040,.041],
      [.332*s,.972,-.245,.04],[.189*s,.978,-.367,.04],[0,.983,-.416,.04]],.96)
  }
  oval(0,.712,.392,.089,.088,.076,.96,10,6)
  // A cleft in the bell and a loop anchoring its bail to the cord.
  sweep([[-.048,.772,.392,.018],[-.04,.821,.388,.019],[0,.839,.389,.018],
    [.04,.821,.388,.019],[.048,.772,.392,.018]],1.1)
  oval(0,.687,.457,.016,.032,.009,.23,6,4)
  for(const s of [-1,1]){
    // Rope tassels at each shoulder.
    oval(.348*s,.875,.294,.068,.069,.049,1)
    for(const [x,y,z] of [[.12,.812,.356],[.235,.842,.322],[.46,.929,.115],[.392,.963,-.146],
      [.276,.969,-.311],[.098,.983,-.4]])oval(x*s,y,z,.055,.055,.055,1.05,7,4)
    for(let i=-1;i<=1;i++){
      const x=.346*s+i*.034
      sweep([[x,.836,.297,.013,.5],[x,.775,.325,.018],
        [x-.01*s,.7,.318,.022],[x-.029*s,.627+i*.018,.287,.01,.77]],.9)
    }
  }
  oval(0,.64,.392,.105,.03,.092,1.09)
  oval(0,.612,.402,.049,.04,.045,.52)
  sweep([[0,.21,-.519,.076,.57],[.2*side,.123,-.55,.076],
    [.334*side,.154,-.538,.079],[.39*side,.303,-.536,.072],
    [.332*side,.483,-.518,.068],[.18*side,.568,-.536,.074],
    [0,.616,-.53,.102],[-.157*side,.55,-.548,.123],
    [-.141*side,.378,-.588,.091],[-.032*side,.352,-.62,.061],
    [.014*side,.455,-.607,.015]],.95,9)
}

function mane({oval,sweep}){
  // Orient a spiral relief in the local tangent plane of each curled lock.
  for(const [height,count,skip,r] of [[1.26,14,3,.111],[1.452,14,3,.108],
    [1.625,11,0,.116],[1.753,6,0,.109],[1.785,1,0,.096]]){
    const a=(height-1.388)/.397,d=Math.sqrt(Math.max(0,1-a*a))
    for(let i=skip;i<count-skip;i++){
      const angle=tau*(i+(count%2===0 ? .5 : 0))/count
      const x=.44*d*sin(angle),z=.074+.397*d*cos(angle)
      oval(x,height,z,r,r,r,.62,7,4)
      const lock=[]
      for(let j=0;j<=14;j++){
        const k=j/14,h=1.55+k*tau*1.27
        const u=cos(h)*(1-.925*k),v=sin(h)*(1-.925*k)
        const w=.42+.66*Math.sin(k*1.7)
        const along=d*w-a*v
        lock.push([x+r*(u*cos(angle)+along*sin(angle)),height+r*(d*v+a*w),
          z+r*(along*cos(angle)-u*sin(angle)),r*(.318-.139*k),.78+.23*k])
      }
      sweep(lock,1,5)
    }
  }
}

function head({oval,loft,sweep},side){
  const gap=side>0?0:.061
  oval(0,1.36,.078,.478,.435,.429,.68,18,11)
  oval(0,1.083+gap,.44,.245,.096,.177,.88,14,6)
  oval(0,1.157+gap*.5,.484,.259,.089-gap*.5,.135,.139,16,7)
  oval(0,1.121+gap,.571,.145,.036,.063,.51,10,4)
  // A ridged beard curls away from the throat.
  for(const i of [-1,0,1]){
    const x=i*.039
    sweep([[x,1.055+gap,.53,.034,.54],[x,1.003+gap,.54,.034],
      [x,.95+gap,.501,.031],[x*.7,.893+gap,.48,.024],
      [x*.46,.868+gap+.012*Math.abs(i),.512,.008]],1,7)
  }
  for(const s of [-1,1]){
    // Cupped ears, cheek ridges and inset staring eyes.
    oval(.43*s,1.541,.181,.105,.169,.099,.95,10,6,-.66*s)
    oval(.447*s,1.552,.24,.073,.128,.056,.44,8,6,-.66*s)
    oval(.272*s,1.286,.346,.146,.164,.136,.93,10,7)
    sweep([[.362*s,1.46,.304,.018,.6],[.397*s,1.396,.367,.043],
      [.398*s,1.32,.393,.054],[.349*s,1.227,.394,.06],[.349*s,1.104,.334,.039],
      [.406*s,1.075,.254,.012]],.99,7)
    sweep([[.407*s,1.474,.233,.048,.49],[.462*s,1.375,.246,.064],
      [.454*s,1.276,.275,.057],[.417*s,1.194,.246,.049],
      [.441*s,1.101,.155,.025],[.417*s,1.067,.123,.009]],.91,7)
    oval(.173*s,1.456,.438,.138,.106,.075,.34,12,7,.2*s)
    oval(.166*s,1.451,.469,.095,.086,.076,1.04,12,7)
    oval(.156*s,1.445,.531,.047,.048,.024,.245,10,6)
    oval(.148*s,1.459,.55,.014,.014,.007,1.14,6,4)
    sweep([[.048*s,1.457,.494,.026,.65],[.097*s,1.513,.51,.048],
      [.182*s,1.565,.469,.063],[.283*s,1.568,.401,.054],
      [.345*s,1.606,.328,.047],[.352*s,1.665,.256,.012]],1.04,8)
    sweep([[.062*s,1.417,.49,.019],[.176*s,1.352,.473,.025],
      [.26*s,1.385,.451,.029],[.324*s,1.47,.372,.012]],.98)
    oval(.116*s,1.251,.55,.146,.086,.113,1.06,12,6,.11*s)
    for(const [x,y,z] of [[.085,1.226,.656],[.151,1.224,.651],[.124,1.26,.662]]){
      oval(x*s,y,z,.011,.011,.005,.48,6,4)
    }
    sweep([[.154*s,1.237,.575,.055],[.237*s,1.239,.525,.05],
      [.322*s,1.295,.467,.05],[.345*s,1.346,.443,.039],
      [.301*s,1.361,.45,.017]],1.05)
    sweep([[.181*s,1.076+gap,.495,.066],[.266*s,1.129+gap,.471,.049],
      [.302*s,1.221,.446,.034],[.313*s,1.275,.415,.016]],.96)
    sweep([[.172*s,1.213,.607,.036],[.166*s,1.158+gap*.4,.616,.026],
      [.142*s,1.109+gap,.596,.007]],1.22,7)
    for(const x of [.029,.082]){
      loft([[x*s,1.144,.616,.018,.014,1.08],[x*s,1.154,.616,.025,.022,1.2],
        [x*s,1.199,.603,.026,.022,1.1]],7)
    }
    oval(.087*s,1.341,.617,.063,.052,.064,.91,9,6)
    sweep([[.033*s,1.453,.555,.009,.4],[.051*s,1.536,.468,.022],
      [.126*s,1.598,.406,.023],[.179*s,1.619,.389,.01]],1.06)
    sweep([[.09*s,1.049+gap,.538,.034,.5],[.123*s,1.019+gap,.513,.046],
      [.087*s,.952+gap,.468,.033],[.057*s,.918+gap,.457,.008]],.97)
    oval(.089*s,1.334,.673,.032,.021,.014,.19,8,4,.31*s)
  }
  loft([[0,1.284,.612,.032,.052,.58],[0,1.35,.603,.125,.095,1],
    [0,1.396,.566,.11,.096,.99],[0,1.438,.481,.073,.091,.89],
    [0,1.57,.395,.05,.073,.69]],14)
}

function emblem({oval,sweep},side){
  if(side>0){
    oval(-.272,.19,.459,.196,.192,.196,.85,14,10)
    for(const slope of [-1,1]){
      const band=[]
      for(let i=0;i<=24;i++){
        const a=tau*i/24
        band.push([-.272+.138*cos(a),.19+.138*slope*cos(a),.459+.195*sin(a),.016])
      }
      sweep(band,1.05,5)
    }
    oval(-.272,.19,.656,.052,.052,.025,.99)
  }else{
    // A small cub lying on its back, muzzle and paws up at the mother.
    oval(.214,.132,.444,.215,.144,.146,.82,10,6)
    oval(.36,.126,.525,.138,.13,.12,.95,10,6)
    for(const s of [-1,1]){
      oval(.36+.103*s,.213,.527,.045,.055,.046,.96)
      oval(.36+.048*s,.158,.625,.024,.024,.018,.28,7,4)
      oval(.1+.065*s,.166,.589,.044,.077,.046,1,7,5,.35*s)
    }
    oval(.36,.103,.636,.073,.047,.049,1)
    oval(.36,.129,.676,.032,.02,.017,.46)
  }
}

export function jadeLions(kit,base){
  for(const side of [-1,1]){
    const x=8.95*side,z=1.52,y=base(x,z)+1.1
    const lion=carving(kit,x,y,z)
    pedestal(lion,(dx,dz)=>base(x+dx,z+dz)-y-.016)
    body(lion,side)
    emblem(lion,side)
    mane(lion)
    head(lion,side)
    lion.finish()
  }
}
