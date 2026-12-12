import * as T from 'three'
import { jacketMaterial, portrait, satchel, roundedPanel } from './character-detail.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Each joint gets one mesh. Copies of a pedestrian share geometry and material.
const femur=.438, tibia=.426, sole=.086
const models = new Map()
const fabric = new T.MeshStandardMaterial({vertexColors:true, roughness:.84})
const wardrobe = [
  [0xb43f22, 0x283141, 0xad6648, 0x23191b],
  [0xe6ae3a, 0x33425c, 0x794435, 0x251819],
  [0x486c87, 0x262b38, 0xe3ac89, 0xad7544],
  [0x328476, 0x56453e, 0xbb8262, 0x261919],
  [0xe8dacc, 0x31344b, 0x8f5747, 0x251d22],
  [0x925a84, 0x333447, 0xe4af86, 0x392228],
  [0x35354d, 0xa39981, 0xbb7352, 0x382321]
]

function model(id) {
  const [coat, pants, skin, hair] = wardrobe[id]
  const hero = id === 0
  const material=hero?jacketMaterial():fabric
  const dark = 0x222127, leather = 0x393338, white = 0xffedce
  const shade = (c, f) => new T.Color(c).multiplyScalar(f)
  const root = new T.Group()
  const parts = new Map()
  function bone(parent, name, x=0,y=0,z=0) {
    const node = new T.Group()
    node.name = name
    node.position.set(x,y,z)
    parent.add(node)
    return node
  }
  function add(node,color,g) {
    const c = new T.Color(color)
    const colors = new Float32Array(g.attributes.position.count*3)
    const position=g.attributes.position
    const uv=hero?new Float32Array(position.count*2):null
    for(let i=0;i<position.count;i++) {
      const intensity=g.attributes.intensity?.getX(i)??1
      colors[3*i]=c.r*intensity
      colors[3*i+1]=c.g*intensity
      colors[3*i+2]=c.b*intensity
      if(hero) {
        uv[2*i]=(position.getX(i)+.72*position.getZ(i))*5
        uv[2*i+1]=(position.getY(i)-.35*position.getZ(i))*5
      }
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    g.deleteAttribute('intensity')
    if(hero) g.setAttribute('uv',new T.BufferAttribute(uv,2))
    else g.deleteAttribute('uv')
    if(!parts.has(node)) parts.set(node,[])
    parts.get(node).push(g)
  }
  // [height, width, depth, z, x, drape, light]. Offset the seam heights
  // around the limb, pinching the fabric at elbows, cuffs and waistband.
  function loft(node,color,rows,n=hero?14:8) {
    const v=[], faces=[], intensity=[]
    rows.forEach(([y,w,d,z=0,x=0,drape=0,light=1],k)=>{
      for(let j=0;j<n;j++){
        const a=(j+.5)*Math.PI*2/n
        const ripple=drape?Math.sin(a*3+4*y)+.47*Math.cos(a*5+14*y):0
        const radius=.5+ripple*drape*1.38
        v.push(x+w*radius*Math.cos(a),y+drape*ripple,z+d*radius*Math.sin(a))
        if(hero) intensity.push(light*(1+ripple*drape*5))
        if(k){
          const p=(k-1)*n+j, q=(k-1)*n+(j+1)%n
          faces.push(p,p+n,q+n,p,q+n,q)
        }
      }
    })
    const top=(rows.length-1)*n
    for(let i=1;i<n-1;i++) faces.push(0,i,i+1,top,top+i+1,top+i)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(v,3))
    if(hero) g.setAttribute('intensity',new T.Float32BufferAttribute(intensity,1))
    g.setIndex(faces)
    g.computeVertexNormals()
    add(node,color,g)
  }
  function box(node,color,x,y,z,w,h,d,rz=0,rx=0) {
    add(node,color,new T.BoxGeometry(w,h,d).rotateZ(rz).rotateX(rx).translate(x,y,z))
  }
  function piping(node,color,r,points) {
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    add(node,color,new T.TubeGeometry(path,points.length*3,r,5,false))
  }
  function oval(node,color,x,y,z,w,h,d,rz=0) {
    add(node,color,new T.SphereGeometry(.5,hero?12:8,hero?8:5).scale(w,h,d).rotateZ(rz).translate(x,y,z))
  }
  const tailor={loft,oval,piping,shade,add,box}
  const hips=bone(root,'hips',0,femur+tibia+sole)
  const chest=bone(hips,'chest')
  const head=bone(chest,'head',0,.625,-.022)
  head.scale.set(.82,.825,.87)
  chest.scale.set(.94,1,.95)
  oval(hips,pants,0,.012,.012,.36,.232,.26)
  loft(chest,coat,hero?[
    [.03,.393,.287,0,0,.003,.73],[.063,.416,.324,0,0,.012,.79],
    [.079,.437,.324,0,0,.012],[.102,.418,.316,0,0,.015,.85],
    [.14,.432,.329,0,0,.018,1.12],[.159,.419,.304,0,0,.019,.78],
    [.225,.409,.296,0,0,.014,.95],[.26,.439,.308,0,0,.017,.86],
    [.279,.436,.321,0,0,.016],[.31,.454,.312,0,0,.014,.88],
    [.389,.51,.341,0,0,.007],[.414,.514,.322,0,0,.004,.82],
    [.421,.518,.338],[.469,.54,.313],[.51,.497,.272],[.547,.354,.23],
    [.57,.217,.193]
  ]:[
    [.015,.38,.28],[.056,.422,.314],[.088,.442,.333],[.11,.436,.31],
    [.22,.413,.294],[.39,.505,.337],[.483,.515,.301],
    [.51,.475,.254],[.565,.243,.208]
  ])
  loft(chest,shade(coat,.52),[[.014,.387,.29],[.055,.429,.315]])
  loft(chest,skin,hero?[
    [.526,.161,.16],[.607,.158,.161,-.011,0,0,.79],[.68,.146,.167,-.016,0,0,.63]
  ]:[[.526,.161,.16],[.66,.155,.16,-.021]])
  if(hero) {
    portrait(head,skin,hair,tailor)
    for(const s of [-1,1]) {
      piping(chest,white,.004,[[s*.065,.506,-.146],[s*.056,.447,-.168],[s*.058,.337,-.162]])
    }
    piping(chest,dark,.007,[[0,.042,-.154],[0,.135,-.162],[0,.241,-.155],[0,.392,-.171],[0,.509,-.14]])
    box(chest,white,0,.497,-.148,.015,.031,.011)
    const thread=shade(coat,.51)
    for(const s of [-1,1]) {
      // Shoulder panel seams and hand-warmer pockets.
      piping(chest,thread,.0025,[[s*.238,.488,.043],[s*.182,.443,.113],[s*.146,.363,.14]])
      piping(chest,thread,.005,[[s*.165,.239,-.09],[s*.129,.16,-.123],[s*.099,.106,-.143]])
      oval(chest,leather,s*.065,.504,-.143,.023,.024,.013)
      box(chest,dark,s*.059,.338,-.163,.009,.026,.011)
      piping(chest,thread,.002,[[s*.223,.408,.077],[s*.151,.403,.134],[0,.399,.168]])
      piping(chest,thread,.003,[[s*.186,.52,.034],[s*.221,.47,.091],[s*.216,.369,.087],[s*.201,.318,.06]])
    }
    // Soft hood with a rolled edge and recessed lining.
    loft(chest,shade(coat,.88),[
      [.424,.117,.064,.162,0,.005,.62],[.448,.212,.11,.174,0,.008,.84],
      [.481,.319,.127,.152,0,.011],[.505,.33,.119,.141,0,.014,.62],
      [.524,.366,.168,.13,0,.012,1.05],[.541,.351,.257,.054,0,.009,.72],
      [.561,.379,.295,.044,0,.007],[.576,.334,.273,.043,0,.009,.72],
      [.589,.313,.292,.04,0,.007,1.14],[.608,.285,.251,.041,0,.006],
      [.604,.24,.216,.03,0,.003,.48]
    ],20)
    oval(chest,shade(coat,.4),0,.596,.034,.258,.038,.228)
    piping(chest,thread,.003,[[0,.435,.204],[0,.476,.214],[0,.505,.199],[0,.53,.209],[0,.569,.187]])
    satchel(chest,tailor)
  } else {
    loft(head,skin,[[.008,.105,.122,-.048],[.032,.156,.17,-.035],
      [.108,.218,.224,-.011],[.19,.216,.22],[.254,.169,.158]])
    for(const s of [-1,1]){
      oval(head,skin,s*.106,.113,0,.048,.077,.042)
      box(head,dark,s*.048,.137,-.112,.023,.012,.011)
    }
    oval(head,skin,0,.105,-.12,.04,.055,.043)
    box(head,shade(skin,.44),0,.056,-.12,.056,.006,.009)
    loft(head,hair,[[.076,.16,.09,.071],[.136,.229,.16,.047],
      [.18,.241,.267,.007],[.246,.25,.271],[.30,.19,.209,-.011],[.324,.094,.093,-.027]])
    if(id%2===0) {
      oval(head,hair,0,.067,.081,.242,.346,.163)
    } else if(id===1 || id===5) {
      oval(head,coat,0,.257,0,.287,.186,.302)
      oval(head,coat,0,.216,-.117,.255,.026,.24)
    }
  }

  for(const s of [-1,1]){
    const thigh=bone(hips,'thigh'+s,.093*s,0)
    const shin=bone(thigh,'shin'+s,0,-femur)
    const foot=bone(shin,'foot'+s,0,-tibia)
    loft(thigh,pants,hero?[
      [-.484,.114,.108],[-.461,.139,.151,0,0,.004,.79],[-.423,.15,.17,0,0,.007],
      [-.389,.154,.173,-.006,0,.01,.82],[-.377,.156,.181,-.006,0,.009],
      [-.353,.145,.169,0,0,-.007,.7],[-.325,.16,.181,0,0,-.012],
      [-.294,.16,.189,0,0,-.011,.83],[-.271,.172,.199,0,0,-.011],
      [-.171,.179,.213,0,0,.011],[-.092,.2,.236,.006,0,.014,.83],
      [-.061,.195,.239,.008,0,.015],[-.039,.19,.219,0,0,.016,.68],[.018,.186,.222]
    ]:[[-.485,.124,.121],[-.449,.14,.161],[-.413,.147,.162],[-.382,.151,.179],[-.366,.146,.168],
      [-.128,.189,.232],[.005,.185,.235]])
    loft(shin,pants,hero?[
      [-.393,.111,.118],[-.362,.132,.139,0,0,.008],
      [-.343,.114,.122,0,0,.011,.67],[-.324,.131,.138,0,0,.011],
      [-.302,.119,.123,0,0,.009,.78],[-.243,.124,.137,.011,0,-.011],
      [-.161,.142,.173,.02,0,-.009],[-.121,.149,.163,.016,0,.01,.74],
      [-.102,.153,.171,.011,0,.012],[-.079,.129,.146,0,0,.011,.68],
      [-.052,.146,.153,0,0,.01],[-.018,.139,.145],[.037,.131,.157]
    ]:[[-.397,.105,.109],[-.364,.13,.137],[-.337,.115,.118],[-.321,.126,.132],[-.302,.117,.124],
      [-.161,.143,.176,.022],[-.097,.14,.166,.012],[-.048,.133,.156],[.038,.141,.155]])
    loft(foot,hero?white:dark,[[-sole,.132,.289,-.054],[-.078,.142,.31,-.055],[-.052,.141,.312,-.055]])
    loft(foot,hero?0x9a3122:dark,hero?[
      [-.052,.142,.308,-.055],[-.029,.138,.304,-.055],[-.012,.135,.271,-.04],
      [.001,.139,.223,-.016],[.041,.132,.174,-.004],[.075,.118,.139]
    ]:[[-.052,.14,.309,-.055],[-.014,.137,.291,-.049],
      [.037,.135,.175,-.007],[.075,.123,.144]])
    if(hero) {
      loft(foot,leather,[[-sole-.001,.124,.286,-.052],[-.084,.131,.292,-.052]])
      loft(foot,dark,[[-sole,.128,.288,-.052],[-.079,.141,.304,-.054]])
      loft(foot,coat,[[.041,.131,.159,-.006],[.057,.125,.142,-.003]])
      box(foot,coat,0,-.015,.089,.085,.043,.012)
      box(foot,white,0,-.012,.096,.044,.009,.004)
      piping(foot,white,.007,[[s*.067,-.03,-.087],[s*.072,-.012,-.027],[s*.061,.011,.052]])
      piping(thigh,shade(pants,.56),.003,[[s*.09,-.062,.032],[s*.084,-.247,.014],[s*.073,-.39,.02]])
      oval(thigh,0x968370,s*.116,-.177,.029,.008,.014,.014)
      loft(shin,shade(pants,.52),[[-.399,.111,.119],[-.368,.124,.133]])
      for(let i=0;i<4;i++) box(foot,white,0,.001+i*.01,-.129+i*.012,.081,.006,.01,(i%2-.5)*.1)
      roundedPanel(thigh,shade(pants,.78),s*.085,-.215,.021,.044,.161,.157,.017,add)
      roundedPanel(thigh,shade(pants,1.18),s*.09,-.163,.021,.047,.055,.172,.013,add)
    }
    const arm=bone(chest,'arm'+s,s*.248,.481)
    const fore=bone(arm,'fore'+s,0,-.306)
    loft(arm,coat,hero?[
      [-.36,.094,.107],[-.329,.138,.149,0,0,.006,.8],
      [-.304,.147,.153,0,0,.009],[-.283,.139,.143,0,0,.01,.71],
      [-.254,.155,.165,0,0,.014],[-.231,.151,.151,0,0,.012,.81],
      [-.194,.16,.169,0,0,.008],[-.099,.166,.181,0,0,.011,.86],
      [-.05,.169,.181,0,0,.005],[0,.15,.163],[.031,.112,.124],[.049,.047,.049]
    ]:[[-.365,.109,.119],[-.309,.146,.149],[-.281,.138,.143],[-.233,.154,.159],
      [-.103,.16,.183],[-.011,.157,.173],[.039,.103,.117],[.053,.038,.05]])
    loft(fore,coat,hero?[
      [-.243,.094,.105],[-.216,.128,.135,0,0,.005,.86],
      [-.191,.136,.138,0,0,.012],[-.172,.119,.128,0,0,.012,.75],
      [-.133,.133,.141,0,0,.009],[-.11,.13,.139,0,0,-.006,.78],
      [-.087,.151,.156,0,0,-.009],[-.065,.14,.146,0,0,-.011,.68],
      [-.038,.146,.155,0,0,-.009],[.011,.144,.144]
    ]:[[-.247,.098,.109],[-.205,.129,.137],[-.173,.123,.128],
      [-.068,.143,.15],[.013,.14,.142]])
    loft(fore,shade(coat,.45),[[-.273,.095,.099],[-.23,.112,.117]])
    oval(fore,skin,0,-.313,-.008,hero?.064:.099,.147,.105)
    if(hero) {
      oval(fore,skin,-s*.036,-.301,-.043,.043,.072,.048)
      for(let i=0;i<4;i++) {
        oval(fore,skin,-s*.003,-.369,.024-i*.021,.036,.066+.007*(i%3),.024,-s*.32)
        oval(fore,skin,-s*.019,-.395,.024-i*.021,.03,.039+.006*(i%3),.022,-s*.71)
      }
      piping(arm,shade(coat,.6),.002,[[s*.062,-.026,.061],[s*.051,-.136,.069],[s*.044,-.239,.062],[s*.04,-.304,.061]])
      if(s===-1) {
        box(arm,dark,-.076,-.129,0,.018,.078,.087)
        box(arm,white,-.084,-.126,0,.008,.015,.062)
        box(arm,white,-.084,-.146,-.013,.008,.009,.036)
        loft(fore,dark,[[-.289,.107,.118],[-.259,.112,.12]])
        box(fore,dark,-.052,-.274,0,.024,.053,.05)
        box(fore,0x427e91,-.064,-.274,0,.006,.044,.044)
      }
    }
    if(s===1){
      const fx=bone(fore,'emitter',0,-.317,-.058)
      box(fx,0x232839,0,-.062,0,.074,.211,.08)
      box(fx,0x38cdc8,0,-.149,0,.076,.022,.082)
      bone(fx,'muzzle',0,-.177,0)
    }
  }
  for(const [node,geometries] of parts){
    const mesh = new T.Mesh(mergeGeometries(geometries),material)
    mesh.receiveShadow=hero
    mesh.castShadow=true
    node.add(mesh)
  }
  return root
}

export function person(variant=0) {
  const id=variant%wardrobe.length
  if(!models.has(id)) models.set(id,model(id))
  const root=models.get(id).clone()
  if(id) root.scale.setScalar(.915+id*.015)
  const nodes={}
  root.traverse(node=>{ if(node.name) nodes[node.name]=node })
  const {hips,chest,head,emitter,muzzle}=nodes
  const limbs=[-1,1].map(s=>({
    s,thigh:nodes['thigh'+s],shin:nodes['shin'+s],foot:nodes['foot'+s],
    arm:nodes['arm'+s],fore:nodes['fore'+s]
  }))
  const {lerp,clamp}=T.MathUtils
  let phase=id*.137, last, pace=0
  function animate(time,speed=0,jumping=false,aiming=false,slope=0,seated=0,doorReach=0,side=-1) {
    const dt=last===undefined?0:clamp(time-last,0,.1)
    last=time
    const sit=clamp(seated,0,1)
    const latch=clamp(doorReach,0,1)*(1-sit)
    const tuck=Math.sin(Math.PI*sit)
    pace=T.MathUtils.damp(pace,Math.abs(speed),20,dt)
    const moving=Math.min(1,pace/1.2)
    const run=clamp((pace-1.6)/3.2,0,1)
    const sprint=clamp((pace-4.8)/4.2,0,1)
    const incline=clamp(slope,-.45,.45)
    const grade=Math.atan(incline)
    const stride=jumping?0:moving*(1-sit-latch)
    const period=1.02-.44*run-.22*sprint
    phase=(phase+dt*stride/period)%1
    // Shorten the stance at speed instead of capping step length, which
    // would skid the planted shoe. A cubic swing matches velocity at both ends.
    const distance=pace*period
    const contact=Math.min(.56-.26*run-.063*sprint,(.766-.13*run)/Math.max(distance,.1))
    const reach=distance*contact*.5*(1-sit-latch)
    const cycle=phase*2*Math.PI
    const wave=Math.cos(cycle)
    const breath=Math.sin(time*2.8+id)*.011
    const bounce=Math.cos((phase-contact*.5)*4*Math.PI)
    hips.rotation.y=wave*stride*.105
    const hipTravel=.093*Math.sin(hips.rotation.y)
    const pivot=Math.sin(grade)*.76
    const clearance=sole/Math.cos(grade)
    let height=femur+tibia+sole-.003+stride*(-.058+.036*bounce+run*(-.012-.081*bounce))
    for(const leg of limbs){
      const t=(phase+(leg.s<0?.5:0))%1
      const swing=clamp((t-contact)/(1-contact),0,1)
      const arc=Math.sin(Math.PI*swing)
      const back=2*reach*(1-contact)/contact
      const step=t<contact?reach*(1-2*t/contact):
        reach*(6*swing*swing-4*swing**3-1)-back*swing*(1-swing)*(1-2*swing)
      // Resolve contact in horizontal metres, matching world movement even
      // on hills. Counter the pelvis twist and rotate the sole with the road.
      const target=step+pivot
      const lift=stride*arc*arc*(.112+run*.316+sprint*.099)*(1.19-.8*swing)
      leg.forward=target-leg.s*hipTravel
      leg.ankle=clearance+target*incline+lift
      leg.pitch=grade-arc*arc*stride*(.47+run*.85)*(1.19-swing)
      // A reaching foot follows a circular arc around the hip in flight.
      // Limit overextension at the ankle, avoiding a sudden drop of the torso.
      const extension=Math.sqrt(Math.max(0,(femur+tibia-.004)**2-leg.forward**2))
      const excess=height-extension-leg.ankle
      if(excess>-.02) leg.ankle+=stride*(excess>.02?excess:(excess+.02)**2/.08)
    }
    height-=.146*latch
    hips.position.y=lerp(height,.48,sit)-.102*tuck
    head.position.y=.625-.026*sit-.036*tuck
    chest.rotation.x=lerp(lerp(-.035-run*.14-sprint*.086-grade*stride*.43+breath,-.33,latch),.112,sit)-.53*tuck
    chest.rotation.y=aiming?.16-hips.rotation.y:-hips.rotation.y*2.32
    chest.rotation.z=-.048*stride*Math.sin(cycle)-side*.15*tuck
    head.rotation.x=-chest.rotation.x*.88-.22*latch-.14*tuck
    head.rotation.y=-chest.rotation.y-hips.rotation.y+Math.sin(time*1.36)*.085*(1-moving)-side*.23*tuck
    emitter.visible=aiming && sit===0
    for(const {s,thigh,shin,foot,arm,fore,forward,ankle,pitch} of limbs){
      // The inside heel goes over the sill first. Keep the outside shoe
      // planted a little longer, then lift it as the body turns into the cab.
      const outer=s===side
      let drop=height-ankle, step=forward, solePitch=pitch, spread=0
      if(sit){
        const fold=sit+(outer?-.105:.105)*tuck
        const clear=T.MathUtils.smoothstep(fold,.02,.38)
        const settle=T.MathUtils.smoothstep(fold,.66,1)
        const raise=lerp(ankle,.445,clear)-.067*settle
        drop=hips.position.y-raise
        step=lerp(forward,.773,fold)+.088*Math.sin(Math.PI*fold)
        solePitch=lerp(pitch,.32,settle)
        spread=.22*tuck+.107*sit
      }
      const bend=Math.acos(clamp((drop**2+step**2-femur**2-tibia**2)/(2*femur*tibia),-1,1))
      const knee=Math.atan2(tibia*Math.sin(bend),femur+tibia*Math.cos(bend))
      const angle=Math.atan2(step,drop)+knee
      thigh.rotation.set(jumping?(s>0?1.16:.06):angle,-hips.rotation.y-s*spread,0,'YXZ')
      shin.rotation.x=jumping?-.94:-bend
      foot.rotation.x=jumping?-.34:solePitch-angle+bend
      const grasp=outer?latch:0
      const swing=jumping?s*.72:-.119-wave*s*stride*(.363+run*.43)-.24*run
      arm.rotation.z=s*lerp(.112+.042*stride+breath,.026,grasp+sit)
      arm.rotation.x=lerp(lerp(swing,.446,grasp),.77,sit)
      fore.rotation.x=lerp(lerp(.243+.91*run+stride*(.16-.12*s*wave),.787,grasp),.816,sit)
      fore.rotation.z=-s*(.115*grasp+.27*sit)
      if(aiming && s===1 && sit===0){
        arm.rotation.z=0
        arm.rotation.x=1.48-chest.rotation.x
        fore.rotation.x=.09
      }
    }
  }
  root.userData={animate,muzzle}
  animate(0)
  return root
}
