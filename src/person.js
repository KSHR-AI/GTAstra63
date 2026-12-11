import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Each joint gets one mesh. Copies of a pedestrian share geometry and material.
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
  function oval(node,color,x,y,z,w,h,d,rz=0) {
    add(node,color,new T.SphereGeometry(.5,hero?12:8,hero?8:5).scale(w,h,d).rotateZ(rz).translate(x,y,z))
  }
  const hips=bone(root,'hips',0,.90)
  const chest=bone(hips,'chest')
  const head=bone(chest,'head',0,.613,-.024)
  oval(hips,pants,0,.012,.012,.39,.229,.28)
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
    // A folded hood, with a raised lip surrounding the dark lining.
    loft(chest,shade(coat,.75),[[.308,.105,.077,.171],[.356,.248,.122,.169],
      [.455,.366,.195,.133],[.552,.358,.29,.046],[.591,.285,.263,.031]])
    loft(chest,coat,[[.535,.351,.294,.044],[.581,.372,.334,.039],[.606,.315,.296,.04]])
    oval(chest,shade(coat,.39),0,.598,.045,.301,.067,.266)
    // Canvas sling, shoulder webbing, adjuster, outer pocket and pull tab.
    box(chest,dark,.022,.367,.195,.055,.49,.023,-.79)
    box(chest,leather,.181,.502,.069,.061,.065,.285,-.6,.16)
    box(chest,dark,.026,.331,-.154,.055,.5,.019,-.79)
    box(chest,white,.12,.467,.21,.068,.031,.028,-.79)
    box(chest,dark,.12,.467,.215,.054,.017,.03,-.79)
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
    const thigh=bone(hips,'thigh'+s,.104*s,0)
    const shin=bone(thigh,'shin'+s,0,-.409)
    const foot=bone(shin,'foot'+s,0,-.405)
    loft(thigh,pants,[[-.457,.137,.132],[-.403,.159,.177],[-.36,.165,.184],
      [-.128,.189,.232],[.005,.185,.235]])
    loft(shin,pants,[[-.386,.107,.115],[-.345,.138,.143],[-.315,.117,.118],
      [-.133,.159,.179,.012],[-.039,.151,.167],[.019,.147,.149]])
    loft(foot,hero?white:dark,[[-.086,.152,.299,-.054],[-.052,.16,.311,-.055]])
    loft(foot,hero?leather:dark,[[-.052,.156,.309,-.055],[-.014,.151,.291,-.049],
      [.037,.135,.175,-.007],[.075,.123,.144]])
    if(hero) {
      box(foot,coat,0,-.015,.082,.097,.048,.014)
      for(let i=0;i<3;i++) box(foot,white,0,.003+i*.009,-.129+i*.019,.091,.008,.011)
      box(thigh,shade(pants,.78),s*.085,-.215,.021,.044,.161,.157)
      box(thigh,shade(pants,1.18),s*.09,-.163,.021,.047,.055,.172)
    }
    const arm=bone(chest,'arm'+s,s*.242,.47)
    const fore=bone(arm,'fore'+s,0,-.293)
    loft(arm,coat,[[-.353,.112,.119],[-.29,.145,.151],[-.233,.154,.159],
      [-.103,.16,.183],[-.011,.157,.173],[.039,.103,.117],[.053,.038,.05]])
    loft(fore,coat,[[-.247,.098,.109],[-.205,.129,.137],[-.173,.123,.128],
      [-.068,.143,.15],[.013,.14,.142]])
    loft(fore,shade(coat,.45),[[-.273,.095,.099],[-.23,.112,.117]])
    oval(fore,skin,0,-.313,-.008,.099,.147,.105)
    if(hero) {
      oval(fore,skin,-s*.036,-.301,-.043,.043,.072,.048)
      if(s===-1) box(arm,white,-.078,-.129,0,.01,.068,.081)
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
  let phase=id, last
  function animate(time,speed=0,jumping=false,aiming=false) {
    const dt=last===undefined?0:Math.max(0,Math.min(time-last,.1))
    last=time
    const pace=Math.abs(speed)
    const moving=Math.min(1,pace/1.2)
    const sprint=T.MathUtils.clamp((pace-2)/4,0,1)
    phase+=dt*(3.3+Math.min(pace,7)*1.36)*moving
    const wave=Math.sin(phase)
    const breath=Math.sin(time*2.8+id)*.012
    const stride=jumping?0:moving
    hips.position.y=.90+(jumping?0:stride*(wave*wave*(.04+sprint*.064)-.024))
    hips.rotation.y=wave*stride*.105
    chest.rotation.x=-.027-sprint*.20+breath
    chest.rotation.y=aiming?.16-hips.rotation.y:-hips.rotation.y*2
    chest.rotation.z=.038*stride*Math.cos(phase)
    head.rotation.x=-chest.rotation.x*.88
    head.rotation.y=-chest.rotation.y-hips.rotation.y+Math.sin(time*1.36)*.09*(1-moving)
    emitter.visible=aiming
    for(const {s,thigh,shin,foot,arm,fore} of limbs){
      const swing=wave*s
      const fold=Math.max(0,Math.cos(phase)*s)
      thigh.rotation.x=jumping?(s>0?1.16:.06):stride*(swing*(.41+.4*sprint)+.14+.19*sprint)
      shin.rotation.x=jumping?-.94:-stride*(.19+fold*(.63+.87*sprint))
      foot.rotation.x=jumping?-.34:-(thigh.rotation.x+shin.rotation.x)*.64
      arm.rotation.z=s*(.112+.055*stride+breath)
      arm.rotation.x=jumping?s*.72:-.119-swing*stride*(.469+sprint*.48)-.33*sprint+breath
      fore.rotation.x=.243+.99*sprint+stride*.19
      if(aiming && s===1){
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
