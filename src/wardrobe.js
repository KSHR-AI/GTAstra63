import * as T from 'three'
import {bareHand} from './character-detail.js'

const pi=Math.PI,tau=2*pi
const ink=0x24242a,ivory=0xe3d6bd,brass=0xc79756,nickel=0xaeb3b0
const tobacco=0x6e4430,oxblood=0x512c25
const {clamp,smoothstep}=T.MathUtils

function geometry(points,indices,light){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('intensity',new T.Float32BufferAttribute(light,1))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// A fitted panel has a common angular coordinate: front centre is zero,
// the wearer's right is +pi/2. Keep a sampler of the actual triangles for
// the seams, pocket facings and fasteners, including the compressed folds.
function pattern(node,color,rows,n,shape,add){
  const points=[],indices=[],light=[]
  for(const [row,section] of rows.entries()){
    for(let j=0;j<n;j++){
      const [x,y,z,intensity]=shape(section,j*tau/n)
      points.push(x,y,z)
      light.push(intensity)
      if(row){
        const a=(row-1)*n+j,b=(row-1)*n+(j+1)%n
        indices.push(a,a+n,b+n,a,b+n,b)
      }
    }
  }
  const top=n*(rows.length-1)
  for(let j=1;j<n-1;j++)indices.push(0,j,j+1,top,top+j+1,top+j)
  add(node,color,geometry(points,indices,light))
  function at(angle,y,lift=0){
    const f=n*(angle/tau-Math.floor(angle/tau)),j=Math.min(n-1,Math.floor(f)),u=f-j
    let row=0
    while(row<rows.length-2 && rows[row+1][0]<y)row++
    const v=clamp((y-rows[row][0])/(rows[row+1][0]-rows[row][0]),0,1)
    const a=3*(row*n+j),b=3*(row*n+(j+1)%n)
    // Barycentric position in one of the two triangles of this quad.
    const i=v>u?a+3*n:b
    const p=k=>points[a+k]*(1-Math.max(u,v))+points[i+k]*Math.abs(v-u)+points[b+3*n+k]*Math.min(u,v)
    return [p(0)+Math.sin(angle)*lift,p(1),p(2)-Math.cos(angle)*lift]
  }
  // Rows are [height, start angle, end angle, offset, light, slope,
  // crown]. Tuck edges just inside the base cloth and roll the middle out.
  function panel(tint,sections,steps=3){
    const xyz=[],tri=[],intensity=[]
    for(const [k,[y,a,b,d=.002,tone=1,slope=0,crown=0]] of sections.entries()){
      for(let j=0;j<=steps;j++){
        const u=j/steps,rise=4*u*(1-u)
        xyz.push(...at(a+(b-a)*u,y+slope*(u-.5),d+crown*rise))
        intensity.push(tone*(1+.12*rise))
        if(j && k){
          const l=(k-1)*(steps+1)+j-1,r=l+1,t=l+steps+1
          if(a<b)tri.push(l,t,t+1,l,t+1,r)
          else tri.push(l,t+1,t,l,r,t+1)
        }
      }
    }
    // Close the perimeter of raised panels against the cloth. Use separate
    // edge normals for a crisp fold and a darker strip beneath the facing.
    const raised=steps>=3 && sections.some(([,l,r,d,,,crown])=>
      Math.abs(l-r)<tau-.01 && (d>.004 || crown>0))
    if(raised){
      const rim=[],last=sections.length-1
      for(let k=0;k<last;k++)rim.push([k,0])
      for(let j=0;j<steps;j++)rim.push([last,j])
      for(let k=last;k>0;k--)rim.push([k,steps])
      for(let j=steps;j>0;j--)rim.push([0,j])
      if(sections[0][1]>sections[0][2])rim.reverse()
      function edge(k,j){
        const [y,a,b,,,slope=0]=sections[k],u=j/steps
        const from=3*(k*(steps+1)+j)
        xyz.push(xyz[from],xyz[from+1],xyz[from+2],...at(a+u*(b-a),y+slope*(u-.5),-.001))
        intensity.push(.8,.34)
      }
      for(let i=0;i<rim.length;i++){
        const start=xyz.length/3
        edge(...rim[i])
        edge(...rim[(i+1)%rim.length])
        tri.push(start,start+1,start+2,start+2,start+1,start+3)
      }
    }
    add(node,tint,geometry(xyz,tri,intensity))
  }
  function seam(tint,width,track,lift=.002){
    panel(tint,track.map(([a,y])=>[y,a-width,a+width,lift]),1)
  }
  function band(tint,y,h,offset=.003){
    panel(tint,[[y,0,tau,.001,.55],[y+h*.21,0,tau,offset,1.19],
      [y+h*.82,0,tau,offset],[y+h,0,tau,.001,.68]],n)
  }
  function button(tint,a,y,r=.01,d=.004){
    const stud=new T.CylinderGeometry(.88*r,r,.006,8)
    stud.rotateX(-pi/2).rotateY(-a).translate(...at(a,y,d))
    add(node,tint,stud)
  }
  return {at,panel,seam,band,button}
}

export function wardrobe(id,tailor,{coat,pants,skin,width,depth}){
  const {add,loft,finish,shade,box}=tailor
  const canvas=id===1,trench=id===2,flight=id===3,runner=id===4,polo=id===5,knit=id===6
  const jacket=canvas || flight
  const trim=shade(coat,.48),edge=shade(coat,1.36),thread=shade(coat,.58)
  const lightThread=shade(coat,1.56)
  const hem=trench?-.042:runner?.075:polo?.014:-.022
  const legWidth=runner?.86:trench?.92:1

  // The front remains taut across the closure. The back bunches at the
  // shoulder blades, while sleeves and trouser legs fold across a joint.
  // Unlike the player's hoodie, these patterns carry no satchel shadow.
  function cloth(node,color,rows,n,s=1){
    const part=node.name.replace(/-?1$/,'')
    const torso=part==='chest',joint=part==='thigh'||part==='arm'?rows[0][0]:rows.at(-1)[0]
    function shape([y,w,d,z=0,x=0,slack=0,tone=1],a){
      const u=Math.sin(a),v=-Math.cos(a)
      const crease=Math.sin(3*a+13*y+s)+.48*Math.cos(5*a-19*y)
      const curl=Math.sin(71*y+2.27*Math.cos(2*a+3*y)+s*.5)
      const compression=torso?1:1-smoothstep(Math.abs(y-joint),.04,.225)
      const ripple=.48*crease+(.38+.46*compression)*curl
      let drape=slack*ripple
      if(torso){
        const side=Math.abs(u)
        const tension=side**2*smoothstep(y,.16,.42)
        const pull=Math.cos(64*y+6*u+2*Math.sin(a*3))
        const fold=Math.pow(Math.max(0,v),2)*Math.sin(a*13+4*y)
        drape+=slack*(.85*tension*pull+.47*fold)
        drape*=.49+.51*smoothstep(1+v,.01,.5)
        tone*=(1-.48*tension)*(1+.095*fold)
      }else{
        const outer=u*s
        const pinch=Math.cos(7*a+12*y+s)
        drape+=slack*pinch*.28
        tone*=1-.41*Math.max(0,-outer)**2
      }
      // The cut rises in front, leaving the back and sides of the coat
      // longer. All attached panels sample this same contour.
      const vent=torso && !runner && !polo
        ? (trench?.033:.021)*Math.max(0,-v)*(1-smoothstep(y,hem,.114)):0
      return [x+(.5*w+drape)*u,y+slack*.49*crease+vent,z+(.5*d+drape)*v,tone*(1+16*drape)]
    }
    return pattern(node,color,rows,n,shape,add)
  }

  function body(hips,chest,head){
    chest.scale.set(.94*width,1,.95*depth)
    head.scale.set(.82/width,.825,.87/depth)
    finish('twill')
    // The pelvis has no parent scale. Taper it inside the scaled shell
    // without moving either leg joint or narrowing the visible crotch.
    const fit=.92*width,hip=runner?.334:polo?.35:.38*fit
    loft(hips,shade(pants,runner || polo?.94:.74),[[-.081,.21,.19],[-.04,hip*.96,.24*depth,.008],
      [.003,hip,.268*depth,.005],[.035,.39*fit,.26*depth],[.11,.339*fit,.23*depth]],16)
    const waist=jacket?.43:trench?.357:runner?.345:.388
    const base=trench?.514:runner?.4:knit?.458:.431
    const flare=trench?.073:knit?.038:runner?0:.016
    finish(trench || canvas ? 'twill':'cotton')
    const shell=cloth(chest,coat,[
      [hem,base,.308+flare,-flare*.34,0,.001,.57],
      [hem+.009,base+.006,.315+flare,-flare*.34,0,.001,1.16],
      [hem+.022,base+.006,.318+flare,-flare*.34,0,.002,.89],
      ...(trench?[[.008,.481,.361,-.017,0,.005],[.062,.454,.329,-.008,0,.007]]:[]),
      [.114,.416,.314,0,0,.006,.89],[.126,.409,.303,0,0,.01,.74],
      [.146,.422,.316,0,0,.009,1.13],[.17,(waist+.418)/2,.303,0,0,.007],
      [.191,waist,.286,0,0,.003,.82],[.211,waist+.005,.291,0,0,.004],
      [.235,waist+.009,.298,0,0,.007],[.257,waist+.016,.3,0,0,.009,.83],
      [.281,.425,.305,0,0,.008,1.05],[.303,.443,.312,-.003,0,.006],
      [.328,.459,.335,-.007,0,.006],[.36,.474,.342,-.011,0,.005],
      [.384,.485,.35,-.013,0,.004],[.412,.494,.338,-.011,0,.006,.88],
      [.435,.506,.333,-.007,0,.004],[.48,.516,.312,0,0,.002],
      [.511,.469,.275],[.531,.427,.257,0,0,.002,.89],
      [.542,.387,.242,0,0,.002,.81],[.564,.226,.194,0,0,0,.61]
    ],32)
    finish('skin')
    loft(chest,skin,[[.525,.168,.16],[.562,.149,.147,-.006],[.592,.145,.15,-.013,0,0,.73],
      [.638,.153,.16,-.02,0,0,.69],[.673,.154,.16,-.024,0,0,.47]],14)
    finish('cotton')
    if(!runner && !knit){
      loft(chest,jacket?trim:coat,[[.515,.265,.251,-.004],[.54,.246,.234,-.007],
        [.566,.228,.218,-.009,0,.002,.72],[.581,.244,.222,-.011],[.586,.24,.22,-.011,0,0,.82]],22)
    }
    // Shoulder yoke, side seams, reinforced shoulder caps.
    for(const s of [-1,1]){
      const track=[[pi,.39],[pi+.23*s,.397],[pi+.51*s,.402],
        [pi+.76*s,.419],[pi+1*s,.434],[pi+1.26*s,.461],[pi+1.46*s,.494]]
      shell.seam(thread,.013,track)
      shell.seam(edge,.008,track.map(([a,y])=>[a,y+.006]))
      shell.seam(thread,.012,[[s*1.62,hem+.008],[s*1.57,.124],[s*1.55,.152],
        [s*1.549,.194],[s*1.529,.248],[s*1.551,.302],[s*1.547,.36],[s*1.527,.419]])
    }
    if(trench)belted(shell,chest)
    if(jacket)workJacket(shell,chest)
    if(knit)wool(shell,chest)
    if(polo || runner)summer(shell,chest)
  }

  function pocket(g,s,y,top){
    finish('twill')
    g.panel(shade(coat,.84),[
      [y,s*.27,s*.86,.001,.42,.008],[y+.009,s*.228,s*.88,.002,.82,.004,.005],
      [y+.026,s*.22,s*.916,.003,1,.002,.008],[(top+y)/2,s*.205,s*.923,.003,1,.003,.01],
      [top-.032,s*.203,s*.918,.003,.72,.006,.008],[top,s*.206,s*.912,.001,.53,.005]
    ],6)
    g.panel(edge,[
      [top-.039,s*.194,s*.946,.003,.48,.006,.013],[top-.032,s*.187,s*.943,.006,1.08,.006,.016],
      [top,s*.191,s*.944,.003,1,.006,.012],[top+.012,s*.201,s*.926,.001,.82,.006,.005]
    ],6)
    finish('hardware')
    g.button(canvas?brass:nickel,s*.552,top-.013,.009,.02)
  }

  function belted(g,chest){
    finish('twill')
    // Double breasted coat with a crossing storm flap and notched lapels.
    const edgeLine=[[.237,hem+.009],[.256,.008],[.26,.06],[.29,.125],[.294,.155],
      [.297,.196],[.295,.238],[.279,.281],[.24,.306],[.131,.328],[.035,.36]]
    g.seam(trim,.012,edgeLine)
    g.seam(edge,.01,edgeLine.map(([a,y])=>[a+.026,y]))
    g.panel(ink,[[.316,-.014,.014,.004],[.391,-.18,.18,.005],
      [.48,-.324,.324,.005],[.529,-.45,.45,.008],[.562,-.619,.619,.007]],7)
    for(const s of [-1,1]){
      const lapel=[[.303,s*.009,s*.042,.003,.7],[.36,s*.047,s*.246,.008,.95,-.011,.009],
        [.414,s*.131,s*.389,.006,1.07,-.008,.019],[.47,s*.24,s*.57,.01,1.21,-.011,.02],
        [.48,s*.266,s*.426,.007,.67,.004,.012],[.498,s*.281,s*.694,.005,1.06,-.005,.017],
        [.533,s*.401,s*.922,.006,1.03,.009,.016],[.558,s*.578,s*1.076,.007,.73,0,.009]]
      g.panel(shade(coat,1.26),lapel,6)
      g.seam(lightThread,.012,lapel.map(([y,a])=>[a,y]),.008)
      // Slit pockets run along the bias toward the belt.
      const lip=[[s*.596,-.006],[s*.737,.037],[s*.848,.079],[s*.973,.133]]
      g.seam(trim,.061,lip,.005)
      g.seam(edge,.031,lip.map(([a,y])=>[a-s*.06,y]),.006)
      finish('hardware')
      for(const y of [.016,.108,.279,.358]){
        g.button(oxblood,s*.358,y,.014,.003)
        g.button(brass,s*.358,y,.006,.006)
      }
      finish('twill')
    }
    // Leather belt with a wraparound underside and recessed buckle tongue.
    finish('hide')
    g.panel(tobacco,[[.175,0,tau,.002,.42],[.182,0,tau,.009,1.14],
      [.202,0,tau,.01],[.221,0,tau,.009],[.227,0,tau,.003,.5]],32)
    for(const s of [-1,1])for(const u of [.729,1.65,2.73]){
      g.panel(coat,[[.162,u*s-.067,u*s+.067,.002,.77],[.182,u*s-.067,u*s+.067,.014],
        [.219,u*s-.067,u*s+.067,.014],[.238,u*s-.067,u*s+.067,.001,.81]],2)
    }
    finish('hardware')
    const z=g.at(0,.202,.012)[2]
    for(const s of [-1,1]){
      box(chest,brass,0,.202+s*.024,z,.079,.008,.011)
      box(chest,brass,s*.035,.202,z,.009,.051,.011)
    }
    box(chest,brass,-.012,.202,z-.002,.053,.005,.009)
    // Rain shield on the back of the coat.
    finish('twill')
    g.panel(shade(coat,1.11),[[.353,pi-.901,pi+.901,.001,.38],
      [.362,pi-.929,pi+.929,.007,.85,0,.006],[.406,pi-1.031,pi+1.031,.004,1,0,.008],
      [.458,pi-1.124,pi+1.124,.003,1,.002,.007],[.481,pi-1.211,pi+1.211,.001,.79]],13)
  }

  function workJacket(g,chest){
    finish('cotton')
    const closure=[-.025,.027,.098,.126,.146,.169,.194,.232,.256,.278,
      .303,.329,.36,.382,.414,.435,.48,.511,.54,.56]
    g.band(trim,hem+.003,.052,.006)
    if(canvas){
      // Waxed work jacket. A rolled placket conceals the buttonholes.
      g.panel(shade(coat,.91),closure.map(y=>[y,-.119,.119,.002,1,0,.004]),3)
      for(const s of [-1,1]){
        pocket(g,s,.294,.412)
        g.seam(thread,.014,closure.map(y=>[s*.103,y]),.005)
        const slash=[[s*.496,.064],[s*.672,.107],[s*.845,.165],[s*.962,.206]]
        g.seam(trim,.036,slash)
        g.seam(edge,.022,slash.map(([a,y])=>[a+s*.033,y-.005]),.004)
      }
      finish('hardware')
      for(const y of [.071,.155,.235,.318,.403,.485])g.button(brass,0,y,.011,.007)
    }else{
      // Polished zipper teeth between two layers of tape, and a hinged
      // pull that sits against the sternum instead of hanging in space.
      g.panel(trim,closure.map(y=>[y,-.067,.067,.003]),2)
      finish('hardware')
      g.seam(nickel,.019,closure.map(y=>[0,y]),.005)
      const [x,y,z]=g.at(0,.477,.006)
      box(chest,nickel,x,y,z,.015,.023,.011)
      box(chest,brass,x+.001,y-.01,z-.006,.01,.017,.007)
      finish('hide')
      g.panel(tobacco,[[.42,-.035,.043,.012],[.426,-.049,.054,.015],
        [.46,-.043,.041,.015],[.467,-.025,.025,.013]],2)
      for(const s of [-1,1]){
        const lip=[[s*.394,.057],[s*.547,.12],[s*.604,.144],[s*.726,.181],[s*.876,.232]]
        g.seam(trim,.051,lip,.004)
        g.seam(edge,.028,lip.map(([a,y])=>[a+s*.054,y]),.007)
        finish('hardware')
        g.button(nickel,s*.8,.208,.009,.006)
        finish('cotton')
      }
      // A two-colour, stitched swallow motif on a suede chest patch.
      finish('hide')
      g.panel(oxblood,[[.332,.275,.669,.002,.66],[.344,.233,.743,.004],
        [.388,.24,.734,.005],[.398,.267,.677,.002,.92]],6)
      finish('twill')
      for(const side of [-1,1]){
        const a=.473
        g.panel(0xe4bd73,[[.347,a,a+side*.034,.01,.77],[.359,a,a+side*.143,.01],
          [.38,a+side*.102,a+side*.21,.009],[.386,a+side*.174,a+side*.203,.009]],3)
      }
      g.band(edge,-.018,.008,.008)
    }
  }

  function wool(g,chest){
    // Shaped ribbed hems and shallow braided columns on the outside of
    // the cardigan. Rib direction reverses along the edge of the opening.
    finish('cotton')
    g.band(trim,hem+.001,.057,.005)
    const profile=[.012,.063,.11,.128,.145,.169,.191,.216,.236,.257,.283,.304,.328,.36,.383,.411,.439,.481]
    for(const s of [-1,1]){
      const seam=profile.map(y=>[s*(.658+.045*Math.sin(y*95)),y])
      g.seam(trim,.027,seam)
      g.seam(edge,.017,seam.map(([a,y])=>[a+s*.048,y]),.003)
      const broad=profile.map(y=>[s*(2.33+.071*Math.cos(y*76)),y])
      g.seam(shade(coat,1.48),.025,broad,.0018)
    }
    g.panel(trim,profile.map(y=>[y,-.091,.091,.002,1,0,.004]),3)
    finish('hardware')
    for(const y of [.068,.141,.215,.288])g.button(0xad8151,0,y,.011,.007)
    finish('cotton')
    // Two unequal scarf ends curve around the chest. Each has a shadowed
    // underfold, a contrast border and a row of individual knots.
    for(const s of [-1,1]){
      const a=s<0?.064:.17
      const rows=[a,a+.013,.203,.233,.257,.29,.31,.333,.362,.384,.416,.438,.472,.51]
      const opening=y=>s*(.119+.071*Math.cos(9*y+s))
      const outside=y=>s*(.609+.082*Math.sin(11*y))
      const tail=rows.map(y=>[y,opening(y),outside(y),.009,.95+.1*Math.sin(y*83),.012,.014])
      g.panel(ivory,tail,5)
      for(const b of [.02,.036]){
        g.panel(s<0?0xa67457:0x957456,[a+b,a+b+.007].map(y=>[y,
          opening(y)-s*.005,outside(y)+s*.005,.011,1,.012,.014]),5)
      }
      for(let i=0;i<7;i++){
        const u=(i+.5)/7
        const angle=opening(a)*(1-u)+outside(a)*u,y=a+.012*(u-.5)
        const lift=.008+.015*4*u*(1-u)
        g.panel(ivory,[[y-.013-(i%3)*.006,angle-.021,angle+.018,lift,.66],
          [y+.007,angle-.021,angle+.018,lift+.001,1.1]],1)
      }
    }
    cloth(chest,ivory,[[.447,.146,.098,-.134,0,.002,.58],
      [.473,.236,.177,-.088,.019,.005,.96],[.492,.294,.222,-.077,.009,.007,1.11],
      [.504,.309,.234,-.072,.012,.003,.67],[.522,.333,.286,-.059,0,.006],
      [.538,.342,.32,-.035,-.008,.005,.74],[.549,.358,.331,-.027,-.008,.005,1.14],
      [.565,.365,.32,-.015,0,.004],[.581,.322,.296,-.01,.008,.004,.77],
      [.592,.308,.307,-.015,.008,.002,1.13],[.614,.308,.291,0,0,.003,.78]],24)
  }

  function summer(g,chest){
    finish('skin')
    loft(chest,skin,[[runner?.449:.48,.038,.031,runner?-.169:-.15],
      [.511,.163,.076,-.116],[.543,.183,.107,-.089],[.572,.139,.115,-.049]],14)
    finish('cotton')
    g.band(trim,hem+.004,.021)
    if(polo){
      g.panel(trim,[[.36,-.084,.084,.002],[.421,-.104,.104,.003],
        [.473,-.109,.109,.005],[.498,-.109,.109,.005]],3)
      for(const s of [-1,1]){
        loft(chest,trim,[[.464,.011,.016,-.154,s*.099],[.519,.105,.038,-.128,s*.079],
          [.575,.059,.065,-.074,s*.107]],9)
        g.seam(edge,.016,[[s*.351,.469],[s*.392,.495],[s*.58,.523],[s*.704,.554]],.011)
      }
      g.panel(shade(coat,.93),[[.281,.412,.542,.002],[.297,.258,.717,.003],
        [.39,.235,.695,.004],[.407,.23,.694,.003]],5)
      g.panel(edge,[[.386,.239,.699,.005],[.397,.238,.699,.005]],5)
      finish('hardware')
      for(const y of [.39,.432,.469])g.button(ivory,0,y,.007,.006)
    }else{
      // Reflective tape follows the contour of the runner's armholes.
      for(const s of [-1,1]){
        const stripe=[[s*1.161,.092],[s*1.124,.127],[s*1.113,.147],[s*1.114,.173],
          [s*1.056,.194],[s*.971,.235],[s*.949,.28],[s*.971,.303],[s*.955,.354],
          [s*.935,.395],[s*.902,.434],[s*.87,.482],[s*.753,.531],[s*.669,.553]]
        g.seam(trim,.062,stripe,.002)
        finish('hardware')
        g.seam(0xb9dacc,.018,stripe,.0035)
        finish('cotton')
        g.seam(edge,.07,stripe.map(([a,y])=>[s*pi-a,y]),.003)
        g.seam(ink,.022,[[s*.03,.453],[s*.127,.477],[s*.313,.512],[s*.525,.537],[s*.624,.551]],.005)
      }
    }
  }

  function legs(thigh,shin,foot,s){
    finish('twill')
    const w=legWidth
    const thighRows=[
      [-.483,.113*w,.117],[-.448,.143*w,.149],[-.417,.149*w,.158,-.003,0,.004],
      [-.395,.148*w,.164,-.005,0,.006,.84],[-.376,.141*w,.156,-.004,0,.004,.68],
      [-.36,.15*w,.164,0,0,.006,1.11],[-.337,.155*w,.17,0,0,.005],
      [-.309,.154*w,.184,0,0,.006,.85],[-.288,.162*w,.194,0,0,.005],
      [-.219,.171*w,.211,0,0,.003],[-.152,.177*w,.218,0,0,.005],
      [-.088,.184*w,.224,0,0,.005,.82],[-.059,.197*w,.232,.006,0,.006],
      [-.024,.191*w,.241,.007,0,.004,.79],[0,.195,.243,.008,0,.003,.64]
    ]
    const shinRows=[
      [-.397,.104*w,.109],[-.369,.131*w,.134,0,0,.004,.87],
      [-.355,.132*w,.14,0,0,.005,1.11],[-.336,.119*w,.127,0,0,.006,.64],
      [-.32,.128*w,.132,0,0,.006],[-.281,.121*w,.138,.005,0,.005,.9],
      [-.219,.132*w,.154,.017,0,.004],[-.16,.144*w,.17,.021,0,.004],
      [-.12,.146*w,.162,.019,0,.005],[-.094,.142*w,.161,.013,0,.005,.78],
      [-.075,.138*w,.15,.006,0,.005,1.13],[-.049,.129*w,.151,0,0,.004],
      [-.017,.14*w,.146,0,0,.002],[.034,.139*w,.151]
    ]
    // Narrow the hidden parts where the trousers tuck into knee boots,
    // and bring the upper thighs in beneath the longer coat.
    if(runner || polo || knit){
      thighRows.splice(-2,2,[-.024,.169*w,.212,.007,-.008*s,.003,.79],
        [0,.138*w,.166,.008,-.018*s,.002,.64])
    }
    if(trench){
      for(const row of shinRows)if(row[0]<-.14){
        row[1]*=.82
        row[2]*=.82
      }
    }
    // Leave room for the upper thigh to pitch forward relative to the coat.
    if(!runner)for(const row of thighRows){
      const tuck=smoothstep(row[0],trench?-.236:-.213,trench?-.142:-.107)
      if(!tuck)continue
      row[1]*=1-.13*tuck
      row[2]*=1-(trench?.36:.27)*tuck
      row[3]=(row[3]??0)+.006*tuck
      row[4]-=.01*s*tuck
      row[5]*=1-.52*tuck
    }
    const upper=cloth(thigh,pants,thighRows,16,s)
    const lower=cloth(shin,pants,shinRows,14,s)
    const topLine=[-.427,-.39,-.361,-.344,-.307,-.279,-.212,-.144,-.093,-.059,-.021,-.01]
    const lowLine=[-.38,-.356,-.331,-.307,-.277,-.211,-.159,-.109,-.081,-.047,-.025]
    for(const [g,line] of [[upper,topLine],[lower,lowLine]]){
      const stripe=line.map(y=>[s*(1.579+.069*Math.sin(11*y)),y])
      g.seam(shade(pants,.48),.037,stripe,.002)
      g.seam(runner?0x70a79a:shade(pants,1.39),runner?.071:.014,
        stripe.map(([a,y])=>[a+s*(runner?.097:.059),y]),.002)
    }
    if(trench){
      finish('hide')
      const boot=cloth(shin,tobacco,[
        [-.409,.116,.128],[-.373,.137,.144,0,0,.002,.87],[-.348,.129,.142,0,0,.002,.75],
        [-.327,.138,.144,0,0,.003,1.07],[-.291,.135,.146,.005],
        [-.238,.145,.168,.012],[-.176,.157,.192,.015],[-.14,.161,.192,.016,0,.001,.68]
      ],16,s)
      boot.band(oxblood,-.178,.035,.006)
      boot.seam(oxblood,.054,[[1.6*s,-.383],[1.58*s,-.324],[1.58*s,-.29],
        [1.59*s,-.243],[1.61*s,-.171]],.003)
      finish('hardware')
      boot.button(brass,1.56*s,-.156,.011,.007)
    }else{
      lower.band(shade(pants,.74),-.388,.022,.004)
    }
    shoe(foot,s)
  }

  function shoe(foot,s){
    const derby=trench || canvas,sole=jacket || trench ? 0x241f1e : 0xd4c9b4
    const leather=derby?tobacco:runner?ivory:ink
    const contrast=flight?0x88999b:runner?coat:polo?0x9e7757:knit?0x847385:oxblood
    function last([y,w,toe,heel,l=1],a){
      const u=Math.sin(a),v=-Math.cos(a)
      const z=.5*(heel+toe)+.5*(heel-toe)*Math.sign(v)*Math.abs(v)**.73
      const indent=Math.max(0,1-((z+.055)/.067)**2)
      const width=w*(s*u<0?1-.15*indent:1)
      return [width*Math.sign(u)*Math.abs(u)**.72,y+.009*Math.max(0,(-z-.158)/.053)**2,
        z,l*(1-.21*indent)]
    }
    finish('rubber')
    pattern(foot,sole,[[-.086,.061,-.194,.086,.61],[-.079,.067,-.202,.095,.93],
      [-.071,.068,-.204,.096],[-.058,.069,-.205,.096,.85],[-.052,.068,-.201,.091]],18,last,add)
    finish(derby || flight ? 'hide':'cotton')
    const upper=pattern(foot,leather,[[-.055,.068,-.202,.094,.72],[-.035,.068,-.205,.094],
      [-.02,.067,-.189,.093,1.13],[-.009,.064,-.155,.09],[.011,.064,-.116,.09],
      [.034,.06,-.089,.084],[.056,.062,-.073,.078,.86],[.076,.057,-.064,.072,.67]],18,last,add)
    finish('hide')
    upper.band(derby?0x916446:contrast,-.054,.009,.003)
    upper.panel(contrast,[[.009,pi-.48,pi+.48,.002],[.034,pi-.57,pi+.57,.003],
      [.06,pi-.412,pi+.412,.003],[.072,pi-.32,pi+.32,.001]],6)
    if(trench){
      upper.band(oxblood,.047,.021)
      upper.panel(oxblood,[[-.032,-.83,.83,.002],[-.023,-.734,.734,.002],
        [-.018,-.62,.62,.001]],6)
    }else{
      finish('cotton')
      for(let j=0;j<5;j++){
        const y=-.004+j*.01
        const tilt=(j%2?1:-1)*.008
        upper.panel(derby?oxblood:ivory,[[y,-.61,.61,.003,.88,tilt],
          [y+.004,-.61,.61,.004,1.09,tilt]],4)
      }
      upper.panel(contrast,[[-.037,s*.714,s*.983,.001],[-.016,s*.88,s*1.657,.003],
        [.003,s*1.312,s*2.195,.004],[.022,s*1.86,s*2.251,.002]],5)
    }
  }

  function arms(arm,fore,s){
    if(runner || polo){
      finish('skin')
      loft(arm,skin,[[-.341,.071,.089],[-.297,.091,.095],[-.251,.094,.109,-.005],
        [-.205,.102,.117,-.008],[-.15,.113,.122,-.007],[-.102,.113,.124],
        [-.038,.129,.14,0,-.009*s],[0,.142,.153,0,-.02*s],[.04,.095,.114,0,-.036*s]],14)
      loft(fore,skin,[[-.272,.061,.072],[-.214,.064,.075],[-.146,.078,.093,-.003],
        [-.092,.089,.101,-.004],[-.055,.096,.104],[.009,.088,.093]],14)
      if(polo){
        finish('cotton')
        const sleeve=cloth(arm,coat,[[-.178,.139,.149],[-.163,.144,.151],
          [-.153,.151,.161,0,0,.004,.76],[-.124,.149,.166,0,0,.005],
          [-.083,.165,.176,0,-.001*s,.004],[-.044,.162,.176],[.014,.147,.165,0,-.013*s],
          [.039,.124,.14,0,-.026*s],[.055,.09,.104,0,-.043*s]],14,s)
        sleeve.band(trim,-.178,.026)
        sleeve.band(ivory,-.165,.006,.005)
      }
      if(s===-1){
        finish(runner?'rubber':'hide')
        loft(fore,runner?ink:tobacco,[[-.268,.081,.093],[-.262,.085,.095],
          [-.238,.085,.095],[-.232,.081,.091]],14)
        finish('hardware')
        box(fore,nickel,-.043,-.25,0,.013,.038,.044)
        box(fore,0x192931,-.051,-.25,0,.005,.033,.037)
        box(fore,runner?0x8ed7cd:ivory,-.054,-.249,0,.002,.004,.024)
      }
    }else{
      finish(canvas || trench?'twill':'cotton')
      const upper=cloth(arm,coat,[
        [-.356,.102,.117],[-.326,.127,.14],[-.307,.138,.151,0,0,.003],
        [-.286,.142,.152,0,0,.005],[-.269,.133,.143,0,0,.006,.77],
        [-.251,.146,.156,0,0,.006,1.07],[-.229,.149,.165,0,0,.006],
        [-.204,.147,.164,0,0,.005,.87],[-.173,.154,.172,0,0,.005],
        [-.103,.158,.184,0,0,.004],[-.053,.166,.181,0,-.005*s,.004],
        [-.011,.16,.175,0,-.013*s],[.032,.132,.143,0,-.031*s],[.055,.074,.081,0,-.055*s]
      ],14,s)
      const sleeve=cloth(fore,coat,[
        [-.249,.103,.111],[-.224,.128,.13,0,0,.003],[-.211,.135,.131,0,0,.005],
        [-.189,.121,.124,0,0,.005,.67],[-.172,.135,.137,0,0,.005,1.11],
        [-.149,.132,.134,0,0,.005],[-.121,.13,.141,0,0,.005,.88],[-.094,.142,.151,0,0,.005],
        [-.074,.147,.155,0,0,.005],[-.054,.139,.149,0,0,.004,.74],[-.025,.147,.157],
        [.019,.138,.142]
      ],14,s)
      const shoulder=[-.306,-.281,-.266,-.249,-.228,-.17,-.104,-.056,-.015,.025]
      const elbow=[-.222,-.211,-.185,-.172,-.137,-.1,-.081,-.056,-.023,.014]
      upper.seam(thread,.028,shoulder.map(y=>[s*(2.407+.23*y),y]))
      sleeve.seam(thread,.026,elbow.map(y=>[s*(2.394+.4*y),y]))
      if(flight && s<0){
        // Zip pocket on the outer face of the flight jacket's left sleeve.
        finish('twill')
        upper.panel(trim,[[-.189,-2.024,-1.017,.003,.67],[-.177,-2.251,-.94,.004,1,0,.009],
          [-.11,-2.236,-.924,.004,1,0,.009],[-.071,-2.196,-.966,.004,1,0,.006],
          [-.062,-2.039,-1.012,.002,.68]],6)
        finish('hardware')
        upper.seam(nickel,.036,[[-1.783,-.171],[-1.779,-.112],[-1.775,-.074]],.013)
        upper.button(brass,-1.779,-.081,.007,.011)
        finish('hide')
        upper.panel(tobacco,[[-.115,-1.752,-1.674,.018],[-.084,-1.783,-1.689,.017],
          [-.079,-1.82,-1.694,.012]],2)
      }
      finish('cotton')
      loft(fore,trim,[[-.272,.094,.098],[-.264,.103,.105,0,0,.001,.83],
        [-.241,.11,.114],[-.236,.115,.119,0,0,.001,1.13],[-.225,.113,.116,0,0,0,.67]],14)
      if(trench || canvas){
        finish(trench?'hide':'twill')
        sleeve.band(trench?tobacco:trim,-.219,.035,.006)
        finish('hardware')
        sleeve.button(brass,1.519*s,-.203,.01,.009)
      }
      if(knit || flight){
        finish('cotton')
        sleeve.band(knit?edge:trim,-.227,.017,.004)
      }
    }
    finish('skin')
    bareHand(fore,s,skin,tailor)
  }

  return {body,legs,arms}
}
