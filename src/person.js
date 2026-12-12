import * as T from 'three'
import { pedestrian, pedestrianStyle, pedestrianCount, gaitPeriod, fingerFlex } from './pedestrian.js'
import { driverPose,holdRail } from './driver-pose.js'
import { strideTracker } from './player-stride.js'
import { jumpPose } from './jump-pose.js'
import { garment, cargoPocket, knitBand } from './character-cloth.js'
import { jacketMaterial, surfaces } from './character-surface.js'
import { sculptFace, facialMotion, expression } from './character-face.js'
import { hairStyle } from './character-hair.js'
import { wardrobe } from './wardrobe.js'
import { jacketDetail } from './jacket-detail.js'
import { satchel, roundedPanel, sneaker, heroHand } from './character-detail.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Each joint gets one mesh. Copies of a pedestrian share geometry and material.
const femur=.438, tibia=.426, sole=.086
const models = new Map()
const fabric = new T.MeshStandardMaterial({vertexColors:true, roughness:.84})
// Keep morphing hands grouped under their own shader program.
const handFabric=fabric.clone()
const details=new Map(),portraits=new Map()

// Three visits every descendant of an invisible group for every scene
// render. Distant pedestrians aren't posed, so defer their world matrices
// as well. Explicit getWorldPosition/localToWorld calls use updateWorldMatrix
// and the first visible frame still computes the entire pose.
class Pedestrian extends T.Group {
  updateMatrixWorld(force){
    if(this.visible)super.updateMatrixWorld(force)
  }
}

function model(id,near=false,portrait=false) {
  const coat=0xa94428, pants=0x353b49, skin=0xb47659, hair=0x241a19
  const hero = id === 0
  const detailed=hero||portrait
  const material=detailed?jacketMaterial():fabric
  const dark = 0x222127, leather = 0x393338, white = 0xffedce
  const shade = (c, f) => new T.Color(c).multiplyScalar(f)
  const root = hero ? new T.Group() : new Pedestrian()
  const parts = new Map(),hands=new Map()
  function bone(parent, name, x=0,y=0,z=0) {
    const node = new T.Group()
    node.name = name
    node.position.set(x,y,z)
    parent.add(node)
    return node
  }
  let finish=surfaces.cotton
  function add(node,color,g) {
    const c = new T.Color(color)
    const colors = new Float32Array(g.attributes.position.count*3)
    const {position,color:tint}=g.attributes
    const uv=detailed?new Float32Array(position.count*2):null
    const surface=detailed?new Uint8Array(position.count*4):null
    for(let i=0;i<position.count;i++) {
      const intensity=g.attributes.intensity?.getX(i)??1
      colors[3*i]=c.r*intensity*(tint?.getX(i)??1)
      colors[3*i+1]=c.g*intensity*(tint?.getY(i)??1)
      colors[3*i+2]=c.b*intensity*(tint?.getZ(i)??1)
      if(detailed) {
        for(let j=0;j<4;j++)surface[i*4+j]=Math.round(255*finish[j])
        uv[2*i]=(position.getX(i)+.72*position.getZ(i))*3.55
        uv[2*i+1]=(position.getY(i)-.35*position.getZ(i))*3.55
      }
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    g.deleteAttribute('intensity')
    if(detailed){
      g.setAttribute('uv',new T.BufferAttribute(uv,2))
      g.setAttribute('surface',new T.BufferAttribute(surface,4,true))
    }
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
        intensity.push(light*(1+ripple*drape*5))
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
    g.setAttribute('intensity',new T.Float32BufferAttribute(intensity,1))
    g.setIndex(faces)
    g.computeVertexNormals()
    add(node,color,g)
  }
  function cloth(node,color,rows){
    add(node,color,garment(node,rows))
  }
  function box(node,color,x,y,z,w,h,d,rz=0,rx=0) {
    add(node,color,new T.BoxGeometry(w,h,d).rotateZ(rz).rotateX(rx).translate(x,y,z))
  }
  function piping(node,color,r,points) {
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    add(node,color,new T.TubeGeometry(path,points.length*3,r,5,false))
  }
  function oval(node,color,x,y,z,w,h,d,rz=0) {
    add(node,color,new T.SphereGeometry(.5,hero&&w>.05?12:8,hero&&w>.05?8:5).scale(w,h,d).rotateZ(rz).translate(x,y,z))
  }
  const tailor={loft,oval,piping,shade,add,box,finish(kind){finish=surfaces[kind]}}
  const style=portrait?pedestrianStyle(id):null
  const outfit=hero?null:portrait?wardrobe(id,tailor,style):pedestrian(id,near,tailor)
  const hips=bone(root,'hips',0,femur+tibia+sole)
  const chest=bone(hips,'chest')
  const head=bone(chest,'head',0,.625,-.022)
  head.scale.set(.82,.825,.87)
  chest.scale.set(.94,1,.95)
  if(outfit)outfit.body(hips,chest,head)
  else {
    finish=surfaces.twill
    loft(hips,shade(pants,.79),[
      [-.082,.208,.17,.006],[-.06,.322,.226,.014],[-.009,.37,.262,.006],
      [.043,.376,.248,.007],[.103,.346,.236]
    ],20)
    finish=surfaces.cotton
    cloth(chest,coat,[
      [.018,.424,.324,0,0,.003,.73],[.059,.449,.341,0,0,.011,.72],
      [.076,.464,.352,0,0,.013,1.16],[.102,.418,.316,0,0,.015,.85],
      [.14,.432,.329,0,0,.018,1.12],[.159,.419,.304,0,0,.019,.78],
      [.225,.396,.296,0,0,.014,.95],[.26,.413,.308,0,0,.017,.86],
      [.279,.419,.321,0,0,.016],[.31,.44,.312,0,0,.014,.88],
      [.389,.497,.341,0,0,.007],[.414,.506,.322,0,0,.004,.82],
      [.421,.512,.338],[.469,.525,.33],[.507,.487,.309],[.533,.408,.27],[.56,.316,.221],
      [.57,.217,.193]
    ])
    knitBand(chest,shade(coat,.74),tailor)
    finish=surfaces.skin
    // The nape curves into the skull behind the jaw. Keep its upper
    // edge inside the head even as the chin turns above the collar.
    loft(chest,skin,[
      [.526,.172,.163,0,0,0,.4],[.58,.149,.153,-.002,0,0,.53],
      [.614,.137,.148,-.006,0,0,.44],[.642,.129,.142,-.009,0,0,.39],
      [.666,.134,.144,-.01,0,0,.47],[.69,.139,.14,-.009,0,0,.54],
      [.712,.132,.133,-.009,0,0,.46],[.735,.095,.096,-.017,0,0,.29]
    ],20)
    finish=surfaces.cotton
    for(const s of [-1,1]) {
      piping(chest,white,.004,[[s*.065,.506,-.146],[s*.056,.447,-.168],[s*.058,.337,-.162]])
    }
    const thread=shade(coat,.38)
    for(const s of [-1,1]) {
      // Hand-warmer pockets.
      piping(chest,thread,.005,[[s*.165,.239,-.09],[s*.129,.16,-.123],[s*.099,.106,-.143]])
      oval(chest,leather,s*.065,.504,-.143,.023,.024,.013)
    }
    // Soft hood with a rolled edge and recessed lining.
    const hood=garment(chest,[
      [.435,.091,.066,.177,0,.006,.4],[.453,.176,.105,.182,0,.008,.71],
      [.481,.306,.136,.153,0,.011],[.505,.33,.166,.134,0,.014,.61],
      [.524,.358,.191,.128,0,.012,1.12],[.541,.351,.257,.072,0,.009,.62],
      [.564,.341,.312,.06,0,.011,1.22],[.581,.318,.289,.055,0,.009,.6],
      [.599,.325,.311,.039,0,.009,1.24],[.621,.286,.274,.041,0,.008],
      [.625,.24,.216,.03,0,.003,.48]
    ],'hood')
    add(chest,shade(coat,.94),hood)
    jacketDetail(chest,coat,tailor,hood)
    satchel(chest,tailor)
  }
  if(detailed){
    const tone=style?.skin??skin,locks=style?.hair??hair
    sculptFace(head,id,tone,locks,tailor)
    hairStyle(head,id,tone,locks,tailor)
  }

  for(const s of [-1,1]){
    const thigh=bone(hips,'thigh'+s,.093*s,0)
    const shin=bone(thigh,'shin'+s,0,-femur)
    const foot=bone(shin,'foot'+s,0,-tibia)
    finish=surfaces.twill
    if(outfit)outfit.legs(thigh,shin,foot,s)
    else {
      cloth(thigh,pants,[
        [-.484,.114,.108],[-.461,.139,.151,0,0,.004,.79],[-.423,.15,.17,0,0,.007],
        [-.389,.159,.18,-.006,0,.01,.82],[-.377,.156,.181,-.006,0,.009],
        [-.353,.145,.169,0,0,-.007,.7],[-.325,.16,.181,0,0,-.012],
        [-.294,.16,.189,0,0,-.011,.83],[-.271,.172,.199,0,0,-.011],
        [-.171,.179,.213,0,0,.011],[-.092,.2,.236,.006,0,.014,.83],
        [-.061,.195,.239,.008,0,.015],[-.039,.178,.207,0,0,.016,.68],[.018,.178,.206]
      ])
      cloth(shin,pants,[
        [-.393,.111,.118],[-.362,.141,.148,0,0,.008],
        [-.343,.121,.127,0,0,.011,.58],[-.324,.141,.151,0,0,.011],
        [-.302,.119,.123,0,0,.009,.78],[-.243,.124,.137,.011,0,-.011],
        [-.161,.142,.173,.02,0,-.009],[-.121,.149,.163,.016,0,.01,.74],
        [-.102,.153,.171,.011,0,.012],[-.079,.129,.146,0,0,.011,.68],
        [-.052,.146,.153,0,0,.01],[-.018,.139,.145],[.037,.131,.157]
      ])
      finish=surfaces.rubber
      sneaker(foot,s,tailor)
      finish=surfaces.twill
      piping(thigh,shade(pants,.56),.003,[[s*.09,-.062,.032],[s*.084,-.247,.014],[s*.073,-.39,.02]])
      loft(shin,shade(pants,.52),[[-.399,.111,.119],[-.368,.124,.133]])
      cargoPocket(thigh,s,pants,tailor)
    }
    const arm=bone(chest,'arm'+s,s*.248,.481)
    const fore=bone(arm,'fore'+s,0,-.306)
    finish=surfaces.cotton
    if(outfit)outfit.arms(arm,fore,s)
    else {
      cloth(arm,coat,[
        [-.36,.094,.107],[-.329,.14,.153,0,0,.006,.8],
        [-.304,.157,.166,0,0,.009],[-.283,.139,.143,0,0,.01,.71],
        [-.254,.158,.169,0,.005*s,.011],[-.231,.146,.157,0,.005*s,.01,.83],
        [-.194,.153,.167,0,.002*s,.008],[-.099,.16,.177,0,-.005*s,.009,.86],
        [-.05,.166,.184,0,-s*.009,.005],[0,.151,.178,0,-s*.017],
        [.026,.136,.15,0,-s*.032],[.044,.112,.128,0,-s*.052],[.062,.085,.074,0,-s*.067]
      ])
      cloth(fore,coat,[
        [-.243,.094,.107],[-.226,.129,.136,0,0,.005,.83],
        [-.193,.14,.147,0,0,.011],[-.172,.119,.128,0,0,.009,.75],
        [-.133,.133,.141,0,0,.009],[-.11,.13,.139,0,0,-.006,.78],
        [-.087,.151,.156,0,0,-.009],[-.065,.14,.146,0,0,-.011,.68],
        [-.038,.146,.155,0,0,-.009],[.011,.144,.144]
      ])
      knitBand(fore,shade(coat,.68),tailor,true)
      finish=surfaces.skin
      const start=parts.get(fore).length
      heroHand(fore,s,skin,tailor)
      hands.set(fore,[start,parts.get(fore).length])
      finish=surfaces.cotton
      if(s===-1) {
        box(arm,dark,-.071,-.129,0,.017,.078,.087)
        box(arm,white,-.078,-.126,0,.008,.015,.062)
        box(arm,white,-.078,-.146,-.013,.008,.009,.036)
        loft(fore,dark,[[-.289,.107,.118],[-.259,.112,.12]])
        roundedPanel(fore,dark,-.051,-.273,0,.019,.045,.048,.007,add)
        box(fore,0x426373,-.059,-.273,0,.005,.034,.039)
      }
    }
    finish=surfaces.rubber
    if(s===1){
      const fx=bone(fore,'emitter',0,-.317,-.058)
      box(fx,0x232839,0,-.062,0,.074,.211,.08)
      box(fx,0x38cdc8,0,-.149,0,.076,.022,.082)
      bone(fx,'muzzle',0,-.177,0)
    }
  }
  for(const [node,geometries] of parts){
    const g=mergeGeometries(geometries)
    if(hands.has(node)){
      // The hand shares the sleeve draw. Keep its range so we can bend
      // the digits without uploading the watch or the rest of the jacket.
      g.userData.hand=hands.get(node).map(end=>geometries.slice(0,end).reduce(
        ([v,i],part)=>[v+part.attributes.position.count,i+part.index.count],[0,0]))
    }
    if(detailed && node===head)facialMotion(g,geometries)
    if(near && node.name.startsWith('fore'))fingerFlex(g,Number(node.name.slice(4)))
    const mesh = new T.Mesh(g,material)
    // Animation transforms the joint group. The mesh stays at its origin.
    mesh.matrixAutoUpdate=false
    mesh.receiveShadow=hero
    mesh.castShadow=true
    node.add(mesh)
  }
  return root
}

export function person(variant=0) {
  const id=variant%(pedestrianCount+1)
  if(!models.has(id)) models.set(id,model(id))
  const root=models.get(id).clone()
  if(id) root.scale.setScalar(.915+id*.015)
  const nodes={}
  root.traverse(node=>{ if(node.name) nodes[node.name]=node })
  const {hips,chest,head,emitter,muzzle}=nodes
  const face=head.children.find(m=>m.isMesh)
  const limbs=[-1,1].map(s=>({
    s,hero:!id,thigh:nodes['thigh'+s],shin:nodes['shin'+s],foot:nodes['foot'+s],
    arm:nodes['arm'+s],fore:nodes['fore'+s]
  }))
  const {lerp,clamp,smoothstep}=T.MathUtils
  let tracker=id?null:strideTracker(root,limbs)
  const jump=id?null:jumpPose(hips,chest,head,limbs)
  if(id)for(const leg of limbs)leg.hand=leg.fore.children.find(o=>o.isMesh)
  let phase=id*.137, last, pace=0, gait=0, relaxed=1, lastHeight, restLead=1
  function animate(time,speed=0,jumping=false,aiming=false,slope=0,seated=0,doorReach=0,side=-1,transfer=null) {
    relaxed=jumping||aiming ? 0 : 1-smoothstep(speed,1.5,4.8)
    expression(face,id,time,relaxed)
    const contact=transfer?.progress>=0?transfer:null
    if(tracker)for(const leg of limbs)if(leg.grip)leg.grip.mesh.geometry=leg.grip.rest
    const approach=contact?0:transfer?.approach??0
    const restart=last===undefined || (tracker && (time<last || time-last>.3))
    const dt=restart?0:clamp(time-last,0,.1)
    last=time
    const sit=clamp(seated,0,1)
    const latch=clamp(doorReach,0,1)*(1-sit)
    const tuck=Math.sin(Math.PI*sit)
    const wheel=tracker && sit?(contact?.cabin??root.parent)?.getObjectByName('Steering wheel'):null
    const steer=wheel?clamp(wheel.rotation.z,-1,1)*sit:0
    const flight=jump && !transfer && !sit && !latch && !root.userData.rail && root.userData.flight
    // Leave the stride available to blend into at touchdown. Scripted
    // poses without a flight controller still accept the jumping flag.
    if(flight)jumping=false
    const walking=!jumping && !aiming && !(sit || latch || contact)
    // Traffic passes local speeds. Contact tracking measures world metres,
    // so convert at the skeleton boundary, including on the first frame.
    const scale=id?root.scale.y:1
    const travel=!id && walking && !transfer && !root.userData.rail && root.userData.firstPerson && root.userData.travel
    const actual=tracker?tracker.advance(dt,Math.abs(speed)*scale,walking&&!root.userData.rail,travel)/scale:Math.abs(speed)
    if(!id)slope=tracker.fitCurb(slope,!flight && !jumping && !transfer && !sit && !latch && !root.userData.rail)
    const forward=tracker?.forward??1,right=tracker?.right??0,across=tracker?.across??0
    if(tracker && (restart || (tracker.reset && !actual)))pace=actual
    pace=(contact || sit || latch)?0:T.MathUtils.damp(pace,actual,actual?20:13,dt)
    const turn=(tracker?.turn??0)*(1-approach)
    const moving=Math.min(1,pace/1.2)
    const run=clamp((pace-1.6)/3.2,0,1)*(1-approach)
    const sprint=clamp((pace-4.8)/4.2,0,1)
    const incline=clamp(slope,-.45,.45)
    const grade=Math.atan(incline)
    const stride=jumping?0:moving*(1-sit-latch)*(1-approach)
    // Launch at the measured stride length, then ease changes in cadence
    // when the player varies speed mid-step. The pelvis follows separately.
    if(!tracker || !walking || actual<=.03)gait=pace
    else if(tracker.departing || tracker.reset)gait=actual
    else gait=T.MathUtils.damp(gait,actual,16,dt)
    const cadence=clamp((gait-1.6)/3.2,0,1)*(1-approach)
    const fast=clamp((gait-4.8)/4.2,0,1)
    // Shuffle in shorter, quicker steps. Widen the stance by half the
    // sideways travel so the following shoe closes without crossing over.
    const period=1.02-.44*cadence-.22*fast+gaitPeriod[id]*(1-cadence)-across*(.57-.41*cadence-.12*fast)
    const distance=tracker?Math.max(.56,gait*period):gait*period
    const advance=tracker?Math.min(3.6,actual/distance)*(jumping?0:1-sit-latch):stride/period
    const span=Math.min(.766-.13*cadence,(.345-.04*cadence)/Math.max(across,.01))
    const stance=Math.min(.56-.26*cadence-.063*fast,span/Math.max(distance,.1))
    const reach=contact?0:distance*stance*.5*(1-sit-latch)
    const width=.093+reach*across
    if(tracker?.departing)phase=tracker.launch(reach,distance,stance,width)
    phase=(phase+dt*advance)%1
    if(jump)phase=jump.advance(flight,phase,stance,advance,tracker.lead,dt)
    const cycle=phase*2*Math.PI
    const swingCycle=Math.cos(cycle)
    const wave=swingCycle*(forward+.24*across)
    const breath=Math.sin(time*2.8+id)*.011
    const bounce=Math.cos((phase-stance*.5)*4*Math.PI)
    const idle=tracker && walking?Math.max(1-moving,tracker.leavingStance)*(1-approach):0
    restLead=travel && !tracker.reset?T.MathUtils.damp(restLead,tracker.lead,12,dt):tracker?.lead??1
    const stagger=idle*restLead
    const sway=stride*(1-idle)
    const twist=wave*sway*.105+stagger*(.094+.023*Math.sin(time*1.5))*Math.max(0,1-Math.abs(turn))
    // Transfer weight over the loaded shoe, then cross back through the
    // center during flight. Leave shuffles and hand-authored poses alone.
    const streetPose=!id && walking && !transfer && !root.userData.rail && !root.userData.firstPerson
    const groundedStride=streetPose && !flight
    const support=groundedStride?sway*Math.cos(cycle-stance*Math.PI):0
    const shift=(.037-.017*run)*support
    hips.rotation.y=turn+twist
    hips.position.x=-.009*stagger+shift
    const hipTravel=.093*Math.sin(twist)
    const hipWidth=travel ? .093*Math.cos(twist) : .093
    const pivot=Math.sin(grade)*.65
    const clearance=sole/Math.cos(grade)
    let height=femur+tibia+sole-.003+sway*(-.058+.036*bounce+run*(-.012-.081*bounce))
    height-=idle*(.022+.003*Math.cos(time*2.8))
    // A planted heel can be well behind the hips as a sprint slows.
    // Ease back up from that low stance when the heel releases. Do this
    // before solving either leg so both shoes still meet the street.
    const grounded=!id && walking && (!flight || travel && !flight.height) && !transfer && !root.userData.rail
    if(grounded && !tracker.reset && lastHeight!==undefined)
      height=Math.min(height,lastHeight+dt*(1.32+.19*pace))
    const curbLift=id?0:root.userData.curbLift
    height+=curbLift
    for(const leg of limbs){
      const t=(phase+(leg.s<0?.5:0))%1
      const swing=clamp((t-stance)/(1-stance),0,1)
      const arc=Math.sin(Math.PI*swing)
      const back=2*reach*(1-stance)/stance
      const step=t<stance?reach*(1-2*t/stance):
        reach*(6*swing*swing-4*swing**3-1)-back*swing*(1-swing)*(1-2*swing)
      // Resolve stance in horizontal metres, matching world movement even
      // on hills. Counter the pelvis twist and rotate the sole with the road.
      leg.step=step
      leg.lift=stride*arc*arc*(.132+run*.295+sprint*.098)*(1.23-.8*swing)*(1-.47*across)
      leg.pitch=-arc*arc*stride*(.44+run*.78)*(1.19-swing)*(1-.66*across)
      if(groundedStride){
        // Fold the trailing leg, then bring it forward close to the road.
        // Keep extra clearance on the uphill reach and at sprint speed.
        const clearance=.125+.121*run+.104*sprint+.10*Math.max(0,incline)
        leg.lift=stride*arc*arc*clearance*(1.35-.91*swing)
        leg.pitch=stride*arc*arc*(-.48-.53*run+(.79+.41*run)*swing)
      }
      // Takeoff predicts a distance along the stride. Apply that before
      // projecting onto the two local axes in first person.
      if(flight && travel)jump.pushOff(leg,actual)
      if(tracker && walking)tracker.settle(leg,swing,width)
      else leg.balance=0
      if(flight && walking && !travel)jump.pushOff(leg,actual)
      if(approach){
        leg.step*=1-approach
        leg.lift*=1-approach
        leg.pitch*=1-approach
      }
      leg.balance*=1-approach
      leg.plantX=leg.s*(.093+.019*leg.balance)+(travel?leg.shift:0)
      let target=leg.step+pivot
      if(!id)target=tracker.pivot(leg,target,dt,walking && !approach && !flight?.height)
      leg.forward=target-leg.s*hipTravel
      leg.lateral=leg.plantX-leg.s*hipWidth-hips.position.x
      if(streetPose){
        // Solve in the tracker heading so shifting the hips never moves
        // the foot target, even while the body is turning under the player.
        leg.forward+=hips.position.x*Math.sin(turn)
        leg.lateral+=leg.s*.093*(1-Math.cos(twist))+hips.position.x*(1-Math.cos(turn))
      }
      leg.roll=0
      if(tracker && root.userData.ground && (walking || contact?.progress<.1)){
        tracker.place(leg,target,root.userData.ground,dt)
        if(flight)leg.ankle+=flight.height
        if(contact){
          // Ease the support plane from the street into the cabin frame.
          const align=smoothstep(contact.progress,0,.1)
          leg.ankle=lerp(leg.ankle,clearance,align)
          leg.roll*=1-align
          leg.solePitch*=1-align
        }
      }else{
        leg.ankle=clearance+target*incline+leg.lift
        leg.solePitch=grade+leg.pitch
      }
      // The supporting foot controls the maximum hip height. Keep the
      // recovering leg within reach by bringing the ankle up in flight.
      const extension=Math.sqrt(Math.max(0,(femur+tibia-.004)**2-leg.forward**2-leg.lateral**2))
      let excess=height-extension-leg.ankle
      // Ease into the reaching heel's limit before contact. During a
      // shuffle either heel may be downhill, even while braking.
      if(grounded && excess>0 && (leg.step>0 || travel) && leg.lift<.16){
        const lower=excess*(1-smoothstep(Math.sqrt(leg.lift),.03,.4))
        height-=lower
        excess-=lower
      }
      if(tracker && (leg.lift<.005 || tracker.settling))height=Math.min(height,extension+leg.ankle)
      else if(excess>-.02){
        const raised=stride*(excess>.02?excess:(excess+.02)**2/.08)
        leg.ankle+=raised
        leg.lift+=raised
      }
    }
    lastHeight=grounded?height-curbLift:undefined
    height-=.146*latch
    if(flight)height-=jump.drop
    if(contact)height-=.056*smoothstep(contact.progress,.146,.215)*(1-smoothstep(contact.progress,.285,.36))
    // Unweight the seat during a passenger-side crossover, keeping the
    // head tucked below the roof as the hips pass over the center console.
    const crossing=contact && side>0?Math.sin(Math.PI*contact.cross):0
    hips.position.y=lerp(height,.48,sit)-.102*tuck+.063*crossing
    head.position.y=.625-.026*sit-.036*tuck-.012*idle-.022*crossing
    chest.rotation.x=lerp(lerp(-.035-run*.14-sprint*.086-grade*stride*.43+breath,-.33,latch),.112,sit)-.53*tuck
    chest.rotation.y=aiming?.16-hips.rotation.y:-twist*2.32-turn*.32
    chest.rotation.z=-.048*stride*Math.sin(cycle)-side*.15*tuck+
      stagger*(-.022+.011*Math.sin(time*1.5))+.064*clamp(turn,-1,1)
    if(travel){
      chest.rotation.x+=(1-forward)*(.09*run+.061*sprint)
      chest.rotation.z-=right*sway*(.044+.094*run)
    }
    chest.rotation.z+=.036*support
    if(contact){
      const lean=smoothstep(contact.close,0,.32)*(1-smoothstep(contact.close,.58,.92))
      chest.rotation.z-=side*.279*lean
      chest.rotation.x-=.172*lean+.215*crossing
    }
    if(wheel){
      chest.rotation.x+=sit*(-.066+.008*Math.sin(time*2.2))
      chest.rotation.z+=.054*steer
      chest.rotation.y+=.08*steer
    }
    head.rotation.x=-chest.rotation.x*.88-.22*latch-.14*tuck
    head.rotation.y=-chest.rotation.y-twist-.59*turn+Math.sin(time*1.36)*.085*(1-moving)-side*.23*tuck
    head.rotation.y+=.27*steer
    head.rotation.z=-chest.rotation.z*.66
    emitter.visible=aiming && sit===0
    for(const {s,thigh,shin,foot,arm,fore,forward,lateral,ankle,solePitch:pitch,roll,balance} of limbs){
      // The inside heel goes over the sill first. Keep the outside shoe
      // planted a little longer, then lift it as the body turns into the cab.
      const outer=s===side
      // Door and wheel poses rotate on all three axes. Clear residual
      // twist before composing the next frame, including after a reload.
      if(tracker)arm.rotation.y=fore.rotation.y=foot.rotation.y=0
      let drop=height-ankle, step=forward, solePitch=pitch, spread=0
      if(sit){
        const fold=sit+(outer?-.105:.105)*tuck
        const clear=T.MathUtils.smoothstep(fold,.02,.38)
        const settle=T.MathUtils.smoothstep(fold,.66,1)
        const raise=lerp(ankle,.445,clear)-.070*settle
        drop=hips.position.y-raise
        // Rest the heels on the carpet with the toes angled up against
        // the pedals. Leave space for the rounded front of the shoes.
        step=lerp(forward,.653,fold)+.088*Math.sin(Math.PI*fold)
        solePitch=lerp(pitch,.55,settle)
        spread=.22*tuck+.136*sit
        if(crossing){
          // Each shoe lifts only as it passes the transmission tunnel.
          const across=.4-.8*contact.cross+s*.182
          const clearConsole=1-smoothstep(Math.abs(across),.144,.233)
          drop-=.192*clearConsole
          solePitch-=.147*clearConsole
        }
      }
      // Sink onto the weight-bearing leg in the resting stance. The
      // ankles stay on the contact plane even as the pelvis moves across.
      const tilt=lateral?Math.atan2(lateral,drop):0
      if(lateral)drop=Math.hypot(drop,lateral)
      const bend=Math.acos(clamp((drop**2+step**2-femur**2-tibia**2)/(2*femur*tibia),-1,1))
      const knee=Math.atan2(tibia*Math.sin(bend),femur+tibia*Math.cos(bend))
      const angle=Math.atan2(step,drop)+knee
      thigh.rotation.set(jumping?(s>0?1.16:.06):angle,-twist-s*spread,tilt,'YZX')
      shin.rotation.x=jumping?-.94:-bend
      if(travel || streetPose){
        // Undo shin bend and sideways tilt in reverse order before
        // applying the road plane. The rotations do not commute.
        foot.rotation.set(bend-angle,0,-tilt,'XZY')
        foot.rotateX(solePitch).rotateZ(roll).rotateY(-s*balance*(s<0?.19:.072))
      }else if(tracker)foot.rotation.set(jumping?-.34:solePitch-angle+bend,-s*balance*(s<0?.19:.072),roll-tilt,'XZY')
      else foot.rotation.x=jumping?-.34:solePitch-angle+bend
      const grasp=outer?latch:0
      const swing=jumping?s*.72:-.119-wave*s*sway*(.363+run*.43)-.24*run-s*stagger*.154
      arm.rotation.z=s*lerp(.112+.042*stride+breath+(.017+.009*s)*idle,.026,grasp+sit)
      if(across)arm.rotation.z+=s*across*sway*(.16-.12*swingCycle)
      arm.rotation.x=lerp(lerp(swing,.446,grasp),.77,sit)
      fore.rotation.x=lerp(lerp(.243+.91*run+stride*(.16-.12*s*wave),.787,grasp),.816,sit)
      fore.rotation.z=-s*(.115*grasp+.27*sit+.092*idle)
      if(contact){
        arm.rotation.x+=.79*tuck
        arm.rotation.z+=s*.23*tuck
        fore.rotation.x+=.84*tuck
      }
      if(aiming && s===1 && sit===0){
        arm.rotation.z=0
        arm.rotation.x=1.48-chest.rotation.x
        fore.rotation.x=.09
      }
    }
    if(flight)jump.pose(flight,aiming)
    if(id && walking){
      // The trunk follows the pelvis, with a small delay in the swing of
      // the arms. Keep the gaze stable as the shoulders rise and fall.
      const beat=Math.sin(cycle-.27)*stride
      const relax=Math.sin(time*1.81+id)*.033
      chest.rotation.z+=beat*.019+relax*idle
      chest.rotation.x+=gaitPeriod[id]*.53
      head.rotation.x+=.018+relax*.51-gaitPeriod[id]*.53
      head.rotation.y+=.039*Math.sin(time*1.32+id)-beat*.04
      for(const {s,arm,fore,hand} of limbs){
        arm.rotation.x+=s*stride*(wave*.066-beat*.085)*(1-run)+relax*s
        arm.rotation.z-=s*(.026+gaitPeriod[id]*.23)
        fore.rotation.x+=.071*Math.sin(id+s)+.052*beat*s
        const fingers=hand.morphTargetInfluences
        if(fingers)fingers[0]=.23+.45*run+beat*s*.15+relax
        fore.rotation.y=s*(.12-.094*beat)
        fore.rotation.z-=s*(.051+.023*beat)
      }
    }
    if(root.userData.rail)holdRail(chest,limbs,root.userData.rail)
    if(tracker && (contact || wheel))driverPose(hips,chest,limbs,side,contact,wheel)
  }
  root.userData={animate,muzzle}
  if(id){
    // Use three sets of shared geometry. Only the closest walkers use
    // the player's garment shader and animated face. Hysteresis keeps the
    // head steady as the camera bobs around a transition distance.
    function partsByJoint(cache,portrait){
      if(!cache.has(id)){
        const byJoint=new Map()
        model(id,true,portrait).traverse(o=>{
          if(o.isMesh)byJoint.set(o.parent.name,o.geometry)
        })
        cache.set(id,byJoint)
      }
      return cache.get(id)
    }
    const near=partsByJoint(details,false),close=partsByJoint(portraits,true)
    const meshes=[]
    root.traverse(o=>{
      if(o.isMesh)meshes.push({mesh:o,geometry:[o.geometry,near.get(o.parent.name),close.get(o.parent.name)]})
    })
    let level=0
    root.userData.setRange=distanceSquared=>{
      tracker??=strideTracker(root,limbs)
      const next=distanceSquared<(level===2?9*9:7*7)?2:distanceSquared<(level?19*19:16*16)?1:0
      if(next===level)return
      level=next
      for(const {mesh,geometry} of meshes){
        const flex=mesh.morphTargetInfluences?.[0]
        mesh.geometry=geometry[level]
        const morphs=!!mesh.geometry.morphAttributes.position
        mesh.material=level===2?jacketMaterial():morphs?handFabric:fabric
        if(morphs){
          mesh.updateMorphTargets()
          if(mesh===face)expression(face,id,last??0,relaxed)
          else if(flex!==undefined)mesh.morphTargetInfluences[0]=flex
        }
        else{
          mesh.morphTargetInfluences=undefined
          mesh.morphTargetDictionary=undefined
        }
        mesh.receiveShadow=level>0
      }
    }
  }
  animate(0)
  return root
}
