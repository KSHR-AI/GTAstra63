import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Each joint gets one mesh. Copies of a pedestrian share geometry and material.
const femur=.438, tibia=.426, sole=.086
const models = new Map()
const fabric = new T.MeshStandardMaterial({vertexColors:true, roughness:.84})
const wardrobe = [
  [0xcb4626, 0x242c38, 0xad6648, 0x23191b],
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
    for(let i=0;i<colors.length;i+=3) c.toArray(colors,i)
    g.setAttribute('color', new T.BufferAttribute(colors,3))
    g.deleteAttribute('uv')
    if(!parts.has(node)) parts.set(node,[])
    parts.get(node).push(g)
  }
  // Tailor a continuous surface from horizontal sections [height, width, depth, z, x].
  function loft(node,color,rows,n=hero?14:8) {
    const v=[], faces=[]
    rows.forEach(([y,w,d,z=0,x=0],k)=>{
      for(let j=0;j<n;j++){
        const a=(j+.5)*Math.PI*2/n
        v.push(x+w*.5*Math.cos(a), y, z+d*.5*Math.sin(a))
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
  const hips=bone(root,'hips',0,femur+tibia+sole)
  const chest=bone(hips,'chest')
  const head=bone(chest,'head',0,.625,-.022)
  head.scale.set(.82,.825,.87)
  chest.scale.set(.94,1,.95)
  oval(hips,pants,0,.012,.012,.36,.232,.26)
  loft(chest,coat,[
    [.015,.38,.28],[.056,.422,.314],[.088,.442,.333],[.11,.436,.31],
    [.22,.413,.294],[.39,.505,.337],[.483,.515,.301],
    [.51,.475,.254],[.565,.243,.208]
  ])
  loft(chest,shade(coat,.52),[[.014,.387,.29],[.055,.429,.315]])
  loft(chest,skin,[[.526,.161,.16],[.66,.155,.16,-.021]])
  loft(head,skin,[[.008,.105,.122,-.048],[.032,.156,.17,-.035],
    [.108,.218,.224,-.011],[.19,.216,.22],[.254,.169,.158]])
  for(const s of [-1,1]){
    oval(head,skin,s*.106,.113,0,.048,.077,.042)
    box(head,dark,s*.048,.137,-.112,.023,.012,.011)
    if(hero) box(head,hair,s*.048,.155,-.113,.055,.011,.008,s*.09)
  }
  oval(head,skin,0,.105,-.12,.04,.055,.043)
  box(head,shade(skin,.44),0,.056,-.12,.056,.006,.009)
  loft(head,hair,[[.076,.16,.09,.071],[.136,.229,.16,.047],
    [.18,.241,.267,.007],[.246,.25,.271],[.30,.19,.209,-.011],[.324,.094,.093,-.027]])
  if(hero) {
    oval(head,hair,.045,.266,-.068,.19,.12,.17,.32)
    oval(head,hair,-.068,.254,-.064,.151,.121,.19,-.53)
    for(const s of [-1,1]) {
      oval(head,shade(hair,1.6),s*.105,.20,.018,.047,.089,.14)
      box(chest,white,s*.065,.421,-.16,.007,.167,.009,s*.085)
    }
    box(chest,dark,0,.318,-.155,.014,.427,.018)
    box(chest,white,0,.497,-.17,.02,.038,.009)
    const thread=shade(coat,.51)
    for(const s of [-1,1]) {
      // Shoulder panel seams and hand-warmer pockets.
      piping(chest,thread,.0025,[[s*.238,.488,.043],[s*.182,.443,.113],[s*.146,.363,.14]])
      piping(chest,thread,.005,[[s*.165,.239,-.09],[s*.129,.16,-.123],[s*.099,.106,-.143]])
      oval(chest,leather,s*.065,.504,-.143,.023,.024,.013)
      box(chest,dark,s*.059,.338,-.163,.009,.026,.011)
      // Short swept locks help break up the hair silhouette.
      for(let j=0;j<6;j++){
        const a=1.18-j*.21
        oval(head,shade(hair,1.22+.17*(j%3)),s*.093*Math.sin(a),.214+.008*(j%2),
          .117*Math.cos(a),.066,.117,.046,s*.23)
      }
    }
    loft(chest,thread,[[.086,.447,.335],[.09,.445,.334]])
    // A folded hood, with a raised lip surrounding the dark lining.
    loft(chest,shade(coat,.75),[[.308,.105,.077,.171],[.356,.248,.122,.169],
      [.455,.366,.195,.133],[.552,.358,.29,.046],[.591,.285,.263,.031]])
    loft(chest,coat,[[.535,.351,.294,.044],[.581,.372,.334,.039],[.606,.315,.296,.04]])
    oval(chest,shade(coat,.39),0,.598,.045,.301,.067,.266)
    piping(chest,shade(coat,.46),.003,[[0,.33,.222],[0,.38,.247],[0,.453,.23],[0,.54,.194]])
    // Canvas sling, shoulder webbing, adjuster, outer pocket and pull tab.
    // The strap follows the bulge of the hood.
    const strap=new T.CatmullRomCurve3([
      new T.Vector3(-.114,.24,.205),new T.Vector3(-.021,.34,.248),
      new T.Vector3(.083,.436,.228),new T.Vector3(.163,.51,.148),
      new T.Vector3(.188,.536,.065)
    ])
    const webbing=new T.TubeGeometry(strap,20,.029,8,false)
    const pos=webbing.attributes.position
    for(let i=0;i<pos.count;i++) {
      const center=strap.getPointAt(Math.floor(i/9)/20)
      pos.setZ(i,center.z+(pos.getZ(i)-center.z)*.34)
    }
    webbing.computeVertexNormals()
    add(chest,dark,webbing)
    box(chest,leather,.181,.502,.069,.061,.065,.285,-.6,.16)
    box(chest,dark,.026,.331,-.154,.055,.5,.019,-.79)
    box(chest,0xd1b288,.115,.466,.204,.068,.031,.028,-.79)
    box(chest,dark,.115,.466,.207,.054,.017,.03,-.79)
    box(chest,dark,-.06,.204,.19,.348,.181,.09,.31)
    box(chest,leather,-.06,.203,.227,.334,.158,.055,.31)
    box(chest,dark,-.064,.186,.259,.289,.093,.026,.31)
    box(chest,0x9f805e,-.08,.23,.274,.283,.006,.008,.31)
    box(chest,white,-.142,.184,.276,.056,.032,.005,.31)
    box(chest,0xd79853,.035,.25,.277,.009,.035,.006,-.27)
  } else if(id%2===0) {
    oval(head,hair,0,.067,.081,.242,.346,.163)
  } else if(id===1 || id===5) {
    oval(head,coat,0,.257,0,.287,.186,.302)
    oval(head,coat,0,.216,-.117,.255,.026,.24)
  }

  for(const s of [-1,1]){
    const thigh=bone(hips,'thigh'+s,.093*s,0)
    const shin=bone(thigh,'shin'+s,0,-femur)
    const foot=bone(shin,'foot'+s,0,-tibia)
    loft(thigh,pants,[[-.485,.124,.121],[-.449,.14,.161],[-.413,.147,.162],[-.382,.151,.179],[-.366,.146,.168],
      [-.128,.189,.232],[.005,.185,.235]])
    loft(shin,pants,[[-.397,.105,.109],[-.364,.13,.137],[-.337,.115,.118],[-.321,.126,.132],[-.302,.117,.124],
      [-.161,.143,.176,.022],[-.097,.14,.166,.012],[-.048,.133,.156],[.038,.141,.155]])
    loft(foot,hero?white:dark,[[-sole,.132,.289,-.054],[-.078,.142,.31,-.055],[-.052,.141,.312,-.055]])
    loft(foot,hero?leather:dark,[[-.052,.14,.309,-.055],[-.014,.137,.291,-.049],
      [.037,.135,.175,-.007],[.075,.123,.144]])
    if(hero) {
      loft(foot,dark,[[-sole,.128,.288,-.052],[-.079,.141,.304,-.054]])
      loft(foot,coat,[[.041,.131,.159,-.006],[.057,.125,.142,-.003]])
      box(foot,coat,0,-.015,.089,.085,.043,.012)
      box(foot,white,0,-.012,.096,.044,.009,.004)
      piping(foot,white,.007,[[s*.067,-.03,-.087],[s*.072,-.012,-.027],[s*.061,.011,.052]])
      piping(thigh,shade(pants,.56),.003,[[s*.09,-.062,.032],[s*.084,-.247,.014],[s*.073,-.39,.02]])
      oval(thigh,0x968370,s*.116,-.177,.029,.008,.014,.014)
      loft(shin,shade(pants,.52),[[-.399,.111,.119],[-.368,.124,.133]])
      for(let i=0;i<3;i++) box(foot,white,0,.003+i*.009,-.129+i*.019,.091,.008,.011)
      box(thigh,shade(pants,.78),s*.085,-.215,.021,.044,.161,.157)
      box(thigh,shade(pants,1.18),s*.09,-.163,.021,.047,.055,.172)
    }
    const arm=bone(chest,'arm'+s,s*.248,.481)
    const fore=bone(arm,'fore'+s,0,-.306)
    loft(arm,coat,[[-.365,.109,.119],[-.309,.146,.149],[-.281,.138,.143],[-.233,.154,.159],
      [-.103,.16,.183],[-.011,.157,.173],[.039,.103,.117],[.053,.038,.05]])
    loft(fore,coat,[[-.247,.098,.109],[-.205,.129,.137],[-.173,.123,.128],
      [-.068,.143,.15],[.013,.14,.142]])
    loft(fore,shade(coat,.45),[[-.273,.095,.099],[-.23,.112,.117]])
    oval(fore,skin,0,-.313,-.008,.099,.147,.105)
    if(hero) {
      oval(fore,skin,-s*.036,-.301,-.043,.043,.072,.048)
      for(let i=0;i<4;i++) oval(fore,skin,s*.006,-.361+i*.003,.023-i*.021,.061,.067,.024)
      loft(fore,shade(coat,.67),[[-.19,.133,.14],[-.181,.13,.136]])
      loft(fore,shade(coat,.78),[[-.068,.146,.153],[-.063,.148,.154]])
      if(s===-1) {
        box(arm,dark,-.078,-.129,0,.01,.078,.087)
        box(arm,white,-.084,-.126,0,.008,.015,.062)
        box(arm,white,-.084,-.146,-.013,.008,.009,.036)
        loft(fore,dark,[[-.289,.107,.118],[-.259,.112,.12]])
        box(fore,dark,-.054,-.274,0,.022,.056,.056)
        box(fore,0x427e91,-.066,-.274,0,.006,.044,.044)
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
    const mesh = new T.Mesh(mergeGeometries(geometries),fabric)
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
  function animate(time,speed=0,jumping=false,aiming=false,slope=0,seated=0) {
    const dt=last===undefined?0:clamp(time-last,0,.1)
    last=time
    const sit=clamp(seated,0,1)
    pace=T.MathUtils.damp(pace,Math.abs(speed),20,dt)
    const moving=Math.min(1,pace/1.2)
    const run=clamp((pace-1.6)/3.2,0,1)
    const sprint=clamp((pace-4.8)/4.2,0,1)
    const grade=Math.atan(clamp(slope,-.45,.45))
    const stride=jumping?0:moving*(1-sit)
    // Match a full left-right stride to two footstep sounds.
    const period=1.02-.44*run-.22*sprint
    phase=(phase+dt*stride/period)%1
    const contact=.56-.26*run-.063*sprint
    const reach=Math.min(.385,pace*contact*period*.5)
    const cycle=phase*2*Math.PI
    const wave=Math.cos(cycle)
    const breath=Math.sin(time*2.8+id)*.011
    const bounce=Math.cos((phase-contact*.5)*4*Math.PI)
    let height=femur+tibia+sole-.003+stride*(-.059+.038*bounce+run*(.041-.115*bounce))
    // During stance, shoes travel backward at the ground speed. A cubic return
    // maintains that velocity through heel strike and toe-off.
    for(const leg of limbs){
      const t=(phase+(leg.s<0?.5:0))%1
      const swing=clamp((t-contact)/(1-contact),0,1)
      const arc=Math.sin(Math.PI*swing)
      const back=2*reach*(1-contact)/contact
      leg.forward=t<contact?reach*(1-2*t/contact):
        reach*(6*swing*swing-4*swing**3-1)-back*swing*(1-swing)*(1-2*swing)
      leg.lift=stride*arc*arc*(.109+run*.29+sprint*.09)*(1.15-.8*swing)
      leg.pitch=-arc*arc*stride*(.45+run*.79)*(1.24-swing)
      const extension=Math.sqrt(Math.max(0,(femur+tibia-.001)**2-leg.forward**2))
      height=Math.min(height,extension+sole+leg.lift)
    }
    hips.position.y=lerp(height/Math.cos(grade),.48,sit)
    hips.position.x=.019*stride*Math.sin(cycle)
    hips.rotation.y=wave*stride*.068
    chest.rotation.x=lerp(-.035-run*.14-sprint*.086-grade*stride*.43+breath,.112,sit)
    chest.rotation.y=aiming?.16-hips.rotation.y:-hips.rotation.y*2.6
    chest.rotation.z=.038*stride*Math.sin(cycle)
    head.rotation.x=-chest.rotation.x*.88
    head.rotation.y=-chest.rotation.y-hips.rotation.y+Math.sin(time*1.36)*.085*(1-moving)
    emitter.visible=aiming && sit===0
    for(const {s,thigh,shin,foot,arm,fore,forward,lift,pitch} of limbs){
      // Solve the two-link leg in a frame aligned with the street.
      const drop=height-sole-lift
      const length=Math.hypot(forward,drop)
      const bend=Math.acos(clamp((length**2-femur**2-tibia**2)/(2*femur*tibia),-1,1))
      const knee=Math.atan2(tibia*Math.sin(bend),femur+tibia*Math.cos(bend))
      const angle=grade+Math.atan2(forward,drop)+knee
      thigh.rotation.x=lerp(jumping?(s>0?1.16:.06):angle,1.49,sit)
      thigh.rotation.z=s*.106*sit
      shin.rotation.x=lerp(jumping?-.94:-bend,-1.08,sit)
      foot.rotation.x=lerp(jumping?-.34:grade+pitch-angle+bend,-.38,sit)
      arm.rotation.z=s*lerp(.112+.055*stride+breath,.039,sit)
      arm.rotation.x=lerp(jumping?s*.72:-.119-wave*s*stride*(.413+run*.54)-.33*run,.87,sit)
      fore.rotation.x=lerp(.243+.99*run+stride*.19,1.08,sit)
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
