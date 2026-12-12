import {stands} from './lookout.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {record} from './obstacles.js'
import {deckGeometry,plankMap,saltPatina} from './pier-deck.js'
import {pierFittings} from './pier-fittings.js'
import {signalFlags} from './pier-flags.js'
import {lightScatter,pierLighting} from './wharf-light.js'
import {night} from './daylight.js'
import {staticView} from './visibility.js'
import {promenadeRise} from './street-surface.js'

function promenadeGeometry(){
  const positions=[],uv=[]
  function vertex(x,z,y=promenadeRise(x,z),v=-286-z){
    positions.push(x,y,z)
    uv.push(x+300,v)
  }
  function face(l,r,z){
    const a=promenadeRise(l,z),b=promenadeRise(r,z)
    vertex(l,z,a,a);vertex(l,z,-.02,-.02);vertex(r,z,b,b)
    vertex(l,z,-.02,-.02);vertex(r,z,-.02,-.02);vertex(r,z,b,b)
  }
  const edges=[-300,-4,-3,3,4,300]
  for(let i=1;i<edges.length;i++){
    const l=edges[i-1],r=edges[i]
    for(const [back,front] of [[-300,-288],[-288,-286]]){
      // Split each flare along the diagonal where it reaches full height.
      if(l>=0){
        vertex(l,back);vertex(l,front);vertex(r,front)
        vertex(l,back);vertex(r,front);vertex(r,back)
      }else{
        vertex(l,back);vertex(l,front);vertex(r,back)
        vertex(l,front);vertex(r,front);vertex(r,back)
      }
    }
    // Close the exposed curb face down to the supporting seawall.
    face(l,r,-286)
  }
  face(300,-300,-300)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.computeVertexNormals()
  return geometry
}

// Painted signage and the deck atlas are generated once. Wood grain follows
// the full length of each board, with staggered seams and paired fasteners.
function surface(w,h,draw) {
  const canvas = document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d',{willReadFrequently:true}))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}

function wharfSign() {
  return surface(1024,192,c=>{
    c.fillStyle='#183e43'
    c.fillRect(0,0,1024,192)
    c.strokeStyle='#ffcb83'
    c.lineWidth=4
    c.strokeRect(10,10,1004,172)
    c.textAlign='center'
    c.fillStyle='#fff4dd'
    c.font='bold 99px Georgia, serif'
    c.fillText('HYDE ST. PIER',512,110)
    c.fillStyle='#ffcb83'
    c.font='bold 31px sans-serif'
    c.fillText('S A N   F R A N C I S C O',512,155)
    for(const x of [86,938]) {
      c.beginPath()
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5, r=i%2?13:31
        c.lineTo(x+r*Math.sin(a),92-r*Math.cos(a))
      }
      c.fill()
    }
  })
}

// A 600 m batch of promenade posts can intersect the shadow camera even
// with every individual post outside it. Check small stretches against
// the actual shadow frustum, and send only that prefix to the depth pass.
function shoreCasters(mesh,items){
  const cells=new Map(),bounds=new T.Box3(),color=new T.Color()
  mesh.geometry.computeBoundingBox()
  const entries=items.map(([matrix,tint])=>{
    const e=matrix.elements
    const key=Math.floor(e[12]/20)+64*Math.floor(e[14]/20)
    if(!cells.has(key))cells.set(key,{box:new T.Box3()})
    const cell=cells.get(key)
    cell.box.union(bounds.copy(mesh.geometry.boundingBox).applyMatrix4(matrix))
    return {matrix,tint,cell}
  })
  let count=items.length
  mesh.onBeforeShadow=()=>{mesh.count=count}
  mesh.onAfterShadow=()=>{mesh.count=items.length}
  return shadow=>{
    let changed=false
    for(const cell of cells.values()){
      const active=shadow.intersectsBox(cell.box)
      if(active!==cell.active){cell.active=active;changed=true}
    }
    if(!changed){mesh.castShadow=count>0;return}
    let end=items.length
    count=0
    for(const {matrix,tint,cell} of entries){
      const i=cell.active?count++:--end
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color.set(tint))
    }
    mesh.castShadow=count>0
    mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
  }
}

// Reuse the water reflection's deck, railings, gateway, pilings and
// lamp standards. A few more shapes preserve the outline of the bait
// shop, benches and seawall without drawing the individual fittings.
function skyline(silhouette,globes,material,iron,timber){
  const parts=silhouette.slice()
  const add=(x,y,z,w,h,d,color)=>parts.push([new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z),color])
  for(const s of [-1,1]){
    add(154*s,.29,-299.7,292,.28,.56,0xa39a90)
    for(const y of [.77,1.33])add(154*s,y,-299.7,292,.067,.067,iron)
    for(let i=2;i<=14;i+=3)add(7*s,.65,-300-i*4.95,.55,.54,2.05,0xa8643c)
    add(7*s,7,-300,.42,.46,.42,0xc64c2e)
  }
  for(const [x,y,z] of globes)if(y===3.98)add(x,4.34,z,.57,.24,.57,iron)
  add(6.88,1.49,-317.34,1.29,2.63,3.21,0x246566)
  add(6.81,2.82,-317.34,1.64,.18,3.5,0xce4d31)
  add(6.33,1.1,-317.34,.63,.16,3.19,timber)
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,parts.length)
  mesh.name='Distant pier and promenade'
  const paint=new T.Color()
  parts.forEach(([matrix,color],i)=>{
    mesh.setMatrixAt(i,matrix)
    mesh.setColorAt(i,paint.set(color))
  })
  mesh.visible=false
  return mesh
}

export function pier(scene,concrete) {
  const V=T.Vector3, up=new V(0,1,0)
  const iron=0x224249, band=0x496668, timber=0x674635, rope=0xcba373
  const rust=0xc64c2e, orange=0xf76a23, cream=0xffefd0
  const group=new T.Group()
  group.name='Hyde Street Pier'
  scene.add(group)

  const patina=saltPatina(surface)
  const ironwork=new T.MeshStandardMaterial({roughness:.71,map:patina,metalness:.15})
  const view=scene.children.some(m=>m.isDirectionalLight&&m.castShadow)?staticView(scene):null
  const detailUpdates=[],silhouette=[],nearBatches=[],shadowUpdates=[]
  function batch(geometry,material=ironwork,distance=0) {
    const items=[]
    const place=(x,y,z,w,h,d,color,rotation=new T.Quaternion())=>{
      const matrix=new T.Matrix4().compose(new V(x,y,z),rotation,new V(w,h,d))
      items.push([matrix,color])
      // Reuse the real transforms for a single low-detail reflected draw.
      // Cylinders use a unit radius, boxes a unit width.
      if(geometry.type==='BoxGeometry'){
        if(w>=7||d>=4.9)silhouette.push([matrix,color])
      }else if(geometry.type==='CylinderGeometry'&&h>=3&&w>=.08){
        silhouette.push([matrix.clone().scale(new V(2,1,2)),color])
      }
    }
    place.commit=()=>{
      const mesh=new T.InstancedMesh(geometry,material,items.length)
      items.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,new T.Color(color))
      })
      mesh.receiveShadow=mesh.castShadow=true
      if(distance) {
        const order=[]
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.instanceColor.setUsage(T.DynamicDrawUsage)
        mesh.computeBoundingSphere()
        const color=new T.Color()
        detailUpdates.push((x,z,air)=>{
          const range=distance*(air ? .68 : 1)
          let count=0,changed=false
          for(const [matrix,tint] of items) {
            const m=matrix.elements
            if((m[12]-x)**2+(m[14]-z)**2>range*range)continue
            if(order[count]!==matrix) {
              mesh.setMatrixAt(count,matrix)
              mesh.setColorAt(count,color.set(tint))
              order[count]=matrix
              changed=true
            }
            count++
          }
          mesh.castShadow=!air
          mesh.count=count
          mesh.visible=count>0
          if(changed) {
            mesh.instanceMatrix.needsUpdate=true
            mesh.instanceColor.needsUpdate=true
          }
        })
      }else{
        if(material!==lantern)nearBatches.push(mesh)
        if(view)shadowUpdates.push(shoreCasters(mesh,items))
      }
      group.add(mesh)
      return mesh
    }
    return place
  }
  const box=batch(new T.BoxGeometry())
  const round=batch(new T.CylinderGeometry(1,1,1,8))
  const line=batch(new T.CylinderGeometry(1,1,1,5,1,true))
  const taper=batch(new T.CylinderGeometry(.18,1,1,10))
  const lantern=new T.MeshStandardMaterial({emissive:0xffb14e,emissiveIntensity:1.35})
  const lampGlass=batch(new T.CylinderGeometry(1,.72,1,8),lantern)
  const globes=[]
  function bulb(x,y,z,r,h,reach){
    lampGlass(x,y,z,r,h,r,cream)
    globes.push([x,y,z,reach])
  }
  const lifeRing=batch(new T.TorusGeometry(.34,.077,6,24))
  function cable(a,b,r,color) {
    const start=new V(...a), end=new V(...b), mid=start.clone().lerp(end,.5)
    const v=end.sub(start)
    line(mid.x,mid.y,mid.z,r,v.length(),r,color,new T.Quaternion().setFromUnitVectors(up,v.normalize()))
  }
  function lamp(x,z){
    record(x,z,.206)
    round(x,.208,z,.235,.115,.235,iron)
    round(x,.961,z,.116,.142,.116,band)
    round(x,.52,z,.17,.8,.17,iron)
    round(x,2.4,z,.08,3.2,.08,iron)
    for(const y of [.25,.87,3.64])round(x,y,z,.19,.085,.19,band)
    bulb(x,3.98,z,.24,.57,2.18)
    round(x,3.683,z,.219,.081,.219,iron)
    round(x,4.247,z,.294,.08,.294,iron)
    if(z<-300)for(let j=0;j<6;j++){
      const a=j*Math.PI/3
      cable([x+.178*Math.cos(a),3.668,z+.178*Math.sin(a)],
            [x+.254*Math.cos(a),4.236,z+.254*Math.sin(a)],.019,iron)
    }
    taper(x,4.4,z,.35,.26,.35,iron)
    round(x,4.56,z,.045,.13,.045,band)
  }
  function binoculars(x,z,side) {
    record(x,z,.33)
    const brass=0xc29954,glass=0x152332
    round(x,.22,z,.32,.14,.32,iron)
    taper(x,.41,z,.245,.32,.245,band)
    round(x,.88,z,.09,.92,.09,iron)
    round(x,1.3,z,.15,.12,.15,brass)
    box(x,1.51,z,.27,.31,.23,band)
    const aim=new T.Quaternion().setFromAxisAngle(new V(0,0,1),-Math.PI/2)
    for(const s of [-1,1]) {
      round(x,1.68,z+s*.133,.115,.42,.115,brass,aim)
      round(x+side*.22,1.68,z+s*.133,.125,.085,.125,iron,aim)
      round(x+side*.265,1.68,z+s*.133,.097,.012,.097,glass,aim)
      round(x-side*.246,1.68,z+s*.133,.063,.105,.063,glass,aim)
      cable([x,1.51,z+s*.1],[x,1.37,z+s*.28],.027,brass)
      round(x,1.37,z+s*.28,.035,.17,.035,iron,aim)
    }
  }

  // Shore wall. Contraction joints stop at the apron of the pier.
  box(0,-1.06,-293,600,2.10,13.998,0x796f66)
  // The rest of the city also uses this concrete. Preserve the wet
  // surface pass on a local copy before attaching waterfront lighting.
  const apron=concrete.clone()
  apron.onBeforeCompile=concrete.onBeforeCompile
  apron.customProgramCacheKey=()=>concrete.customProgramCacheKey()
  const pavement=new T.Mesh(promenadeGeometry(),apron)
  pavement.name='Promenade'
  pavement.receiveShadow=true
  group.add(pavement)
  for(const side of [-1,1]){
    for(let i=0;i<73;i++){
      const x=(10+i*4)*side
      box(x,.29,-299.7,3.98,.28,.56,0xa39a90)
      round(x-2*side,.81,-299.7,.058,1.14,.058,iron)
      for(const y of [.77,1.33])box(x,y,-299.7,4,.067,.067,iron)
      if(i%5===0)lamp(x,-298.6)
    }
  }

  box(0,-.12,-335,16,.5,70,timber)
  const map=plankMap(surface)
  map.wrapS=map.wrapT=T.RepeatWrapping
  const closeDeck=deckGeometry()
  const farDeck=new T.PlaneGeometry(16,70).rotateX(-Math.PI/2).translate(0,.15,-335)
  const farUV=farDeck.getAttribute('uv')
  for(let i=0;i<farUV.count;i++)farUV.setXY(i,farUV.getX(i)*4,farUV.getY(i)*10)
  farDeck.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(12).fill(.9),3))
  const deck=new T.Mesh(closeDeck,new T.MeshStandardMaterial({
    map,roughness:.81,bumpMap:map,bumpScale:.0026,vertexColors:true
  }))
  deck.receiveShadow=true
  group.add(deck)

  // An industrial gateway frames the water, leaving the roadway clear.
  const faces=[-1,1].map(s=>new T.PlaneGeometry(8,1.5).rotateY(s<0?Math.PI:0).translate(0,0,s*.2))
  const sign=new T.Mesh(mergeGeometries(faces),new T.MeshStandardMaterial({map:wharfSign()}))
  sign.position.set(0,5.65,-300)
  box(0,5.65,-300,8.16,1.62,.33,iron)
  group.add(sign)
  for(const x of [-2.86,0,2.86])for(const s of [-1,1]){
    cable([x,6.39,-300+s*.05],[x,6.82,-300+s*.17],.033,band)
    cable([x,6.82,-300+s*.17],[x,6.82,-300+s*.63],.033,band)
    cable([x,6.82,-300+s*.63],[x,6.67,-300+s*.72],.033,band)
    taper(x,6.63,-300+s*.72,.242,.141,.242,iron)
    bulb(x,6.515,-300+s*.72,.129,.094,.85)
  }
  for(const z of [-318.1,-316.58])bulb(6.128,2.056,z,.073,.116,.51)
  for(const y of [5.1,6.2])box(0,y,-300,14,.14,.15,iron)
  for(const {x,z} of stands)binoculars(x,z,Math.sign(x))
  for(const side of [-1,1]){
    const x=side*7
    record(x,-300,.23)
    round(x,3.5,-300,.19,6.7,.19,iron)
    taper(x,7,-300,.29,.46,.29,rust)
    for(let i=0;i<3;i++)
      cable([side*(4+i),i%2?5.1:6.2,-300],[side*(5+i),i%2?6.2:5.1,-300],.07,band)
    cable([x,3.9,-300],[side*5.7,5.1,-300],.09,iron)
    for(let i=0;i<=14;i++){
      const z=-300-4.95*i, post=7.62*side
      round(post,-.54,z,.19,3.75,.19,timber)
      round(post,1.34,z,.205,.13,.205,band)
      round(post,.57,z,.195,.09,.195,iron)
      if(i<14){
        box(post,1.14,z-2.475,.12,.12,4.95,timber)
        for(let j=0;j<6;j++){
          const pt=t=>[post,.76-.24*Math.sin(Math.PI*t/6),z-4.95*t/6]
          cable(pt(j),pt(j+1),.037,rope)
        }
      }
      if(i%3===1)lamp(x,z)
      if(i%3===2){
        record(x,z,.31,.72)
        // Slatted seats facing the water.
        for(const dz of [-.72,.72]){
          box(x,.36,z+dz,.57,.42,.074,iron)
          box(x-side*.28,.79,z+dz,.064,.68,.084,iron)
        }
        for(let j=0;j<5;j++)box(x+side*(j-2)*.116,.585,z,.102,.055,2.05,0xa8643c)
        for(let j=0;j<3;j++)box(x-side*.23,.788+j*.14,z,.054,.12,2.05,0xa8643c)
      }
      if(i%3===0){
        lifeRing(side*7.37,.9,z,1,1,1,orange,new T.Quaternion().setFromAxisAngle(up,Math.PI/2))
        for(const s of [-1,1]){
          box(side*7.37,.9+s*.34,z,.158,.16,.102,cream)
          box(side*7.37,.9,z+s*.34,.158,.102,.16,cream)
        }
      }
      if(i%3===1){
        // Paired dolphins and tide bands outside the rail, with a rope coil.
        for(const s of [-1,1]){
          const px=8.54*side,pz=z+2.45+s*.27
          round(px,-.84,pz,.26,3.83,.26,timber)
          round(px,-.65,pz,.27,.59,.27,0x484336)
          round(px,1.12,pz,.28,.16,.28,band)
          box(side*8,.02,pz,1.05,.22,.34,timber)
        }
        for(let j=0;j<4;j++)round(side*8.54,.55+j*.082,z+2.45,.316,.072,.612,rope)
      }
    }
  }
  for(const y of [.55,1.16])box(0,y,-369.3,15.24,.11,.12,timber)
  for(let i=-3;i<=3;i++)round(i*1.95,-.5,-369.3,.12,3.55,.12,timber)

  const flagDetail=signalFlags(scene,group,surface,cable,(x,y,z)=>{
    line(x,y-.052,z,.023,.104,.023,iron)
    bulb(x,y-.138,z,.049,.089,.67)
  })
  const placards=pierFittings(group,{surface,batch,box,round,cable,patina})
  for(const add of [box,round,line,taper,lifeRing])add.commit()
  const lamps=lampGlass.commit(),fullLanterns=lamps.geometry
  const distantLanterns=new T.CylinderGeometry(1,.72,1,4,1,true)
  const distant=skyline(silhouette,globes,ironwork,iron,timber)
  group.add(distant)
  group.userData.baySilhouette=silhouette
  pierLighting(group,lantern,deck.material,scene.userData.weather?.wet)
  const glow=lightScatter(group,globes.length,'Wharf lamp halos')
  globes.forEach(([x,y,z,r],i)=>{
    glow.positions.setXYZ(i,x,y,z)
    glow.lights.setXYZW(i,1,.487,.174,r)
  })

  // Keep the gateway and pier silhouette in the downhill view. Only resolve
  // individual plank bevels and fittings near the water.
  const previous=scene.onBeforeRender
  let lastX=Infinity,lastZ=Infinity,lastAir,wasClose,wasDetailed
  scene.onBeforeRender=function(renderer,scene,camera,...rest){
    previous.call(this,renderer,scene,camera,...rest)
    if(camera.name==='Water reflection')return
    glow.points.visible=night.value>0
    const {x,z}=camera.position,air=scene.userData.graphics?.name==='air'
    const zoom=Math.max(1,camera.projectionMatrix.elements[5]/2.4)
    const toDeck=x*x+Math.max(0,Math.abs(z+335)-35)**2
    const close=toDeck<(air?81:114)**2
    const toShore=Math.max(0,Math.abs(z+293)-7)**2+Math.max(0,Math.abs(x)-300)**2
    const detailed=Math.min(toShore,toDeck)<((air?116:148)*zoom)**2
    if(detailed && view?.shadow)for(const update of shadowUpdates)update(view.shadow)
    if(lastAir===air && wasClose===close && wasDetailed===detailed && (lastX-x)**2+(lastZ-z)**2<1)return
    if(detailed!==wasDetailed){
      for(const mesh of nearBatches)mesh.visible=detailed
      if(!detailed)lamps.castShadow=false
      else if(!view)lamps.castShadow=true
      distant.visible=!detailed
      placards.visible=detailed
      lamps.geometry=detailed?fullLanterns:distantLanterns
      flagDetail(detailed)
    }
    if(close!==wasClose)deck.geometry=close?closeDeck:farDeck
    if(close||close!==wasClose)for(const update of detailUpdates) update(x,z,air)
    wasClose=close
    wasDetailed=detailed
    lastX=x
    lastZ=z
    lastAir=air
  }
}
