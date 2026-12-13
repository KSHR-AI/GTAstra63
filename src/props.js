import {hydeTrees} from './hyde-frontages.js'
import * as T from 'three'
import {staticView} from './visibility.js'
import {corner,downhill,lombard} from './hyde-canopy.js'
import {planting} from './planting.js'
import {garden} from './garden.js'
import {marketGate} from './market-gate.js'
import {record} from './obstacles.js'
import {streetSigns} from './streetSigns.js'
import {lampZ} from './street-lamps.js'
import {gateFootprints} from './jade-layout.js'
import {signalPhase} from './traffic.js'
import {weathering} from './street-grit.js'

const PI = Math.PI

function paint(w,h,draw) {
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d',{willReadFrequently:true}))
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// Share one small tile across the painted ironwork. The red channel
// controls polish, with bare metal at chips and rust in the deeper pits.
function ironwork(){
  const size=128,bytes=new Uint8ClampedArray(4*size*size)
  let seed=871
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const wear=weathering(size,random,[[32,35],[8,38],[2,31],[1,19]])
  for(let i=0;i<wear.length;i++){
    const pit=wear[i]+65*(random()-.5)
    const rust=Math.max(0,-pit-49)
    const chip=pit>72?64:0
    bytes[4*i]=135+pit+chip
    bytes[4*i+1]=126+pit*.86+chip
    bytes[4*i+2]=rust*4
    bytes[4*i+3]=255
  }
  const tile=new T.DataTexture(new Uint8Array(bytes.buffer),size,size)
  tile.wrapS=tile.wrapT=T.RepeatWrapping
  tile.magFilter=T.LinearFilter
  tile.minFilter=T.LinearMipmapLinearFilter
  tile.generateMipmaps=tile.needsUpdate=true
  const paint=new T.MeshPhongMaterial({specular:0x72706a,shininess:39,specularMap:tile})
  paint.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vSpecularMapUv.y*=max(1.,length(instanceMatrix[1].xyz));
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <specularmap_fragment>',`
      #include <specularmap_fragment>
      diffuseColor.rgb*=.44+texelSpecular.g*1.14;
      diffuseColor.rgb+=vec3(.114,.049,.018)*texelSpecular.b;
    `)
  }
  return paint
}

function signalVisor(){
  // Cut the sides back to the lens rim. The top still shields the glass
  // from the sun without covering the lit disc on oblique approaches.
  const hood=new T.CylinderGeometry(.194,.165,1,8,1,true,PI/2,PI)
  const p=hood.attributes.position
  for(let i=0;i<p.count;i++)if(p.getY(i)>0){
    const crown=Math.abs(p.getZ(i))/.194
    p.setY(i,-.32+.82*crown**3)
  }
  hood.computeVertexNormals()
  return hood
}

// Budget for the densest possible neighbourhood. The eye can sit up
// to half a cell from its centre on each axis. With a 105 m radius that
// puts at most 7 x 7 cells in range, even on a cell boundary.
const nearRadius=105,cellSize=30
function capacity(blocks,radius=Infinity){
  const windows=new Map()
  let peak=0,always=0
  for(const {cell,colors,distance} of blocks){
    const limit=Math.min(radius,distance)
    if(limit===Infinity){
      always+=colors.length/3
      continue
    }
    const reach=Math.ceil(limit/cellSize-.5)
    for(let i=-reach;i<=reach;i++)for(let j=-reach;j<=reach;j++){
      const key=cell.x+i*cellSize+1024*(cell.z+j*cellSize)
      const n=(windows.get(key)??0)+colors.length/3
      windows.set(key,n)
      peak=Math.max(peak,n)
    }
  }
  return peak+always
}

function pack(mesh,blocks,pass){
  let n=0
  for(const block of blocks)if(block.pass&pass){
    mesh.instanceMatrix.array.set(block.matrices,n*16)
    mesh.instanceColor?.array.set(block.colors,n*3)
    n+=block.colors.length/3
  }
  mesh.count=n
  mesh.visible=n>0
  if(!n || !mesh.layers.mask)return
  for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
    if(!attr)continue
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,n*attr.itemSize)
    attr.needsUpdate=true
  }
}

// The renderer uploads instance attributes before drawing the shadow map.
// Give the eye and sun independent arrays, each still one draw per mesh type.
function streetBatches(scene) {
  const matte=new T.MeshLambertMaterial()
  const transform=new T.Object3D()
  const builders=[],cells=new Map()
  const view=staticView(scene), bounds=new T.Box3()
  function batch(geometry,material=matte,cast=true,distance=Infinity,detailDistance=138) {
    const groups=new Map()
    geometry.computeBoundingBox()
    builders.push(()=>{
      const eye=1,sun=2,reflection=4
      function make(size,pass){
        const mesh=new T.InstancedMesh(geometry,material,size)
        mesh.visible=false
        mesh.count=0
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        if(pass===sun){
          mesh.castShadow=true
          if(material.canopyDepth)mesh.customDepthMaterial=material.canopyDepth
          // WebGLShadowMap passes the directional light's own frustum.
          mesh.intersectsFrustum=frustum=>frustum===view.shadow
        }else{
          mesh.frustumCulled=false
          mesh.receiveShadow=!material.isMeshBasicMaterial
          mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage)
          if(pass===reflection){
            // The vehicle and puddle passes copy nearby instances into
            // their own meshes. Never submit this CPU list to the GPU.
            mesh.layers.disableAll()
            mesh.userData.streetReflection=true
          }
        }
        scene.add(mesh)
        return mesh
      }
      const blocks=Array.from(groups.values())
      for(const block of blocks) {
        block.matrices=new Float32Array(block.matrices)
        block.colors=new Float32Array(block.colors)
        block.pass=0
      }
      const size=cast?capacity(blocks,nearRadius):0
      const visible=make(capacity(blocks),eye)
      const casters=cast&&make(size,sun)
      const probes=cast&&material.map&&make(size,reflection)
      return air=>{
        const scale=air ? .72 : 1
        let changed=0
        for(const block of blocks){
          const limit=block.distance*scale
          const {cell,box}=block
          let pass=0
          if(cell.distanceSq<limit*limit){
            if(view.intersectsBox(box))pass|=eye
            if(cast && cell.near){
              if(view.shadow?.intersectsBox(box))pass|=sun
              if(probes && !air)pass|=reflection
            }
          }
          changed|=block.pass^pass
          block.pass=pass
        }
        if(changed&eye)pack(visible,blocks,eye)
        if(changed&sun)pack(casters,blocks,sun)
        if(changed&reflection)pack(probes,blocks,reflection)
      }
    })
    return (x,y,z,w,h,d,color,yaw=0,pitch=0,roll=0,detail=false)=>{
      transform.position.set(x,y,z)
      transform.scale.set(w,h,d)
      transform.rotation.set(pitch,yaw,roll,'YXZ')
      transform.updateMatrix()
      const cx=(Math.floor(x/cellSize)+.5)*cellSize,cz=(Math.floor(z/cellSize)+.5)*cellSize
      const key=cx+1024*cz
      if(!cells.has(key))cells.set(key,{x:cx,z:cz})
      const bucket=key*2+Number(detail)
      if(!groups.has(bucket))groups.set(bucket,{
        cell:cells.get(key),box:new T.Box3(),distance:detail?detailDistance:distance,matrices:[],colors:[]
      })
      const block=groups.get(bucket)
      // Include the maximum breeze displacement of the animated leaf tips.
      bounds.copy(geometry.boundingBox)
      if(material.alphaTest)bounds.expandByScalar(.1)
      block.box.union(bounds.applyMatrix4(transform.matrix))
      transform.matrix.toArray(block.matrices,block.matrices.length)
      new T.Color(color).toArray(block.colors,block.colors.length)
    }
  }
  function install(animate) {
    const previous=scene.onBeforeRender
    const updates=builders.map(build=>build())
    scene.onBeforeRender=function(renderer,scene,camera,...rest){
      previous.call(this,renderer,scene,camera,...rest)
      for(const cell of cells.values()){
        const {x,z}=cell
        cell.distanceSq=(x-camera.position.x)**2+(z-camera.position.z)**2
        cell.near=cell.distanceSq<nearRadius**2
      }
      const air=scene.userData.graphics?.name==='air'
      for(const update of updates)update(air)
      animate(scene.userData.seconds??scene.userData.skyClock?.value??0)
    }
  }
  return {batch,install}
}

export function props(scene,height) {
  let seed=63
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const {batch,install}=streetBatches(scene)
  const metal=ironwork()
  const box=batch(new T.BoxGeometry(),metal,true,Infinity,76)
  const post=batch(new T.CylinderGeometry(.5,.5,1,9),metal)
  const cone=batch(new T.CylinderGeometry(.25,.5,1,8,1,true),metal,true,Infinity,76)
  const glow=batch(new T.BoxGeometry(),new T.MeshBasicMaterial(),false)
  const fine=batch(new T.CylinderGeometry(.5,.5,1,8),metal,false,115,56)
  const hood=batch(signalVisor(),
    new T.MeshPhongMaterial({side:T.DoubleSide,specular:0x55504b}),false,96)
  const wire=batch(new T.CylinderGeometry(.5,.5,1,4,1,true),new T.MeshBasicMaterial(),false)
  const signs=streetSigns(scene,paint)
  const shadow=paint(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'#120a05e0')
    g.addColorStop(.43,'#170e094d')
    g.addColorStop(1,'#201c1500')
    c.fillStyle=g
    c.fillRect(0,0,128,128)
  })
  const shade=batch(new T.PlaneGeometry(1,1).rotateX(-PI/2),
    new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}),false,108)

  function onSlope(place,x,z,size,rise) {
    const pitch=-Math.atan(height(x,z+.5)-height(x,z-.5))
    const roll=Math.atan((height(x+.5,z)-height(x-.5,z))*Math.cos(pitch))
    place(x,height(x,z)+.15+rise,z,size,1,size,0xffffff,0,pitch,roll)
  }
  // The lawn atlas records the same plant roots as the contact shadows.
  const stamp=scene.getObjectByName('grass')?.material?.userData?.plantFootprint
  const contact=(x,z,size,rise=0)=>{
    stamp?.(x,z,size)
    onSlope(shade,x,z,size,.009+rise)
  }
  let omitPlant=false
  const plantBatch=(...args)=>{
    const place=batch(...args)
    return (...pose)=>{if(!omitPlant)place(...pose)}
  }
  const breeze=new T.Uniform(0)
  const plants=planting({breeze,batch:plantBatch,paint,random,height,
    contact:(...args)=>{if(!omitPlant)contact(...args)},onSlope})
  const onLowerHyde=(x,z)=>Math.abs(x)<10 && z> -240 && z< -120
  function tree(x,z,palm,size,{crownHeight,form}={}){
    // Consume the same seed for suppressed crowns so adjacent blocks,
    // wire sag and other fixtures retain their authored positions.
    omitPlant=onLowerHyde(x,z)
    plants.tree(x,z,palm,size,false,crownHeight,omitPlant,1,1,form)
    omitPlant=false
  }
  function border(x,z,count){
    omitPlant=onLowerHyde(x,z)
    plants.border(x,z,count)
    omitPlant=false
  }
  garden({batch,paint,height,contact,onSlope})
  marketGate({batch,paint,post,cone,wire,fine,box,contact,height})
  gateFootprints(contact)

  const steel=0x414747,trim=0x77756a
  function lamp(x,z,side) {
    record(x,z,.21)
    const y=height(x,z)+.14
    contact(x,z,1.29)
    post(x,y+.048,z,.41,.25,.41,0x3c3935)
    fine(x,y+.158,z,.426,.045,.426,trim)
    cone(x,y+.63,z,.34,1,.34,steel)
    post(x,y+3.15,z,.145,6.3,.145,steel)
    for(const dy of [1.08,5.92,6.26])fine(x,y+dy,z,.217,.079,.217,trim)
    post(x-side*.35,y+6.56,z,.115,.98,.115,steel,0,0,side*.88)
    post(x-side*1.35,y+6.94,z,.09,1.99,.09,steel,0,0,side*1.5)
    post(x-side*.75,y+6.47,z,.047,1.79,.047,steel,0,0,side*1)
    post(x-side*2.25,y+6.99,z,.91,.107,.4,trim)
    cone(x-side*2.25,y+7.072,z,.89,.09,.39,steel,0,0,0,true)
    fine(x-side*2.25,y+7.114,z,.45,.021,.198,steel,0,0,0,true)
    glow(x-side*2.25,y+6.91,z,.65,.055,.228,0xffedc9)
  }

  function hydrant(x,z) {
    const y=height(x,z)+.15
    record(x,z,.23,0,y+.945)
    contact(x,z,1.1)
    post(x,y+.4,z,.28,.79,.28,0xd3ccba)
    post(x,y+.037,z,.41,.17,.41,0x655548)
    fine(x,y+.135,z,.354,.039,.354,0x9b7d5b,0,0,0,true)
    fine(x,y+.712,z,.318,.047,.318,0x6c6458,0,0,0,true)
    post(x,y+.769,z,.36,.068,.36,0xede1ca)
    cone(x,y+.85,z,.34,.09,.34,0xd5cab9)
    fine(x,y+.91,z,.11,.07,.11,0x67544d)
    post(x,y+.54,z,.143,.5,.143,0xebe5d5,0,0,PI/2)
    for(const s of [-1,1]){
      post(x+s*.239,y+.54,z,.184,.089,.184,0xb09b7a,0,0,PI/2)
      fine(x+s*.205,y+.54,z,.204,.027,.204,0x746654,0,0,PI/2,true)
      fine(x+s*.295,y+.54,z,.081,.059,.081,0x594336,0,0,PI/2)
    }
  }
  function parking(x,z,s) {
    record(x,z,.07)
    const y=height(x,z)+.15
    contact(x,z,.73)
    post(x,y+1.41,z,.057,2.86,.057,trim)
    const a=-s*PI*.39
    box(x+.044*Math.sin(a),y+2.57,z+.044*Math.cos(a),.47,.616,.035,trim,a)
    signs.face(x+.065*Math.sin(a),y+2.57,z+.065*Math.cos(a),.46,.61,a,23)
  }

  function signal(x,z,ix,iz,side,streetNames=true) {
    record(x,z,.25)
    const y=height(x,z)+.09
    contact(x,z,1.41,-.059)
    post(x,y+.026,z,.55,.25,.55,0x393734)
    post(x,y+.356,z,.35,.446,.35,steel)
    cone(x,y+.643,z,.354,.189,.354,steel)
    post(x,y+2.76,z,.19,5.52,.19,steel)
    // Cast ribs between the collars and four exposed anchor bolts.
    for(let i=0;i<4;i++){
      const a=PI*i/4
      box(x,y+.354,z,.034,.367,.374,0x585950,a,0,0,true)
      fine(x+.222*Math.cos(2*a),y+.165,z+.222*Math.sin(2*a),.051,.036,.051,0x857761,0,0,0,true)
    }
    for(const [dy,d,h,col] of [[.148,.491,.034,trim],[.179,.414,.039,steel],
      [.552,.399,.052,steel],[.589,.372,.025,trim],[.728,.222,.037,trim]])
      fine(x,y+dy,z,d,h,d,col)
    for(const dy of [1.54,2.35,2.74,3.08,3.41,4.36,4.61,5.21])
      fine(x,y+dy,z,.226,.031,.226,trim)
    for(const alongX of [true,false]) {
      const a=(alongX?PI/2:0)+(side>0?PI:0)
      const nx=Math.sin(a),nz=Math.cos(a)
      const sx=x+nx*.34-nz*.33,sz=z+nz*.34+nx*.33
      const sy=y+3.91
      // Two cast housings with projecting rims and a steel yoke.
      box((sx+x)/2,sy,(sz+z)/2,.115,.1,.49,steel,a-PI/4)
      box(sx,sy,sz,.406,1.189,.274,0x30302c,a)
      box(sx+nx*.15,sy,sz+nz*.15,.467,1.251,.052,0x282928,a,0,0,true)
      box(sx+nx*.024,sy-1.09,sz+nz*.024,.447,.45,.245,0xb07838,a)
      box(sx+nx*.154,sy-1.09,sz+nz*.154,.485,.485,.044,0x4d4234,a,0,0,true)
      box(sx+nx*.2,sy-.867,sz+nz*.2,.477,.026,.14,0x302f2c,a,0,0,true)
      box(sx,sy-.75,sz,.081,.334,.082,steel,a)
      signs.traffic(sx+nx*.179,sy,sz+nz*.179,a,alongX,(ix-4)*60,(iz-4)*60)
      for(let j=-1;j<=1;j++)hood(sx+nx*.248,sy+j*.407,sz+nz*.248,1,.16,1,0x2b2d2c,a,PI/2)
      if(!streetNames)continue
      // Clamp the blade outside the pole so both directions see the full name.
      const by=y+4.92+(alongX ? .58 : 0)
      const dx=alongX?0:side,dz=alongX?side:0
      const bx=x+dx*1.318,bz=z+dz*1.318
      box(x+dx*.129,by,z+dz*.129,.129,.33,.083,steel,a)
      box(bx,by,bz,2.31,.527,.048,trim,a)
      for(const dir of [-1,1])signs.face(bx+nx*dir*.029,by,bz+nz*dir*.029,
        2.28,.506,a+(dir<0?PI:0),alongX?ix:iz+9)
    }
  }

  // Stay outside door swings and curb ramps. Leave a gap between the palms
  // on the crest and use smaller broadleaf trees facing the painted houses.
  for(let ix=0;ix<9;ix++)for(let iz=0;iz<9;iz++) {
    const x=(ix-4)*60,z=(iz-4)*60
    for(const s of [-1,1]) {
      signal(x+s*9.2,z+s*9.2,ix,iz,s)
      if(ix===4&&iz===5)signal(x-s*9.2,z+s*9.2,ix,iz,s,false)
      if(iz<8) {
        const gate=x===120&&z===0
        lamp(x+s*8.83,lampZ(x,z,s),s)
        const tx=x+s*9.28
        if(x===0&&z===0){
          // Stagger crowns above Hyde so the descending road and the
          // bridge remain visible between them from street level.
          if(s<0){
            tree(-11.7,46.2,true,1.06,{crownHeight:9.45})
            tree(tx,28,false,.94,{form:downhill})
            border(-11.7,46.2,8)
          }else{
            tree(tx,44.7,true,.98,{crownHeight:8.53})
            tree(tx,29.5,true,.85,{crownHeight:10.5})
            border(tx,44.7,7)
          }
        }else{
          tree(tx,z+26+random()*7,ix%3===1,.87+random()*.18)
        }
        if((x!==0||z!==0)&&(ix===4 || random()>.26)){
          const fz=gate&&s===-1?38.4:z+(ix===4?44+random()*2:(s===1?15:45))
          tree(tx,fz,ix===4,.8+random()*.22)
          if(ix===4||random()<.23)border(tx,fz,6)
        }
        if(ix===4 || (ix+iz)%2===0)hydrant(x+s*8.81,z+(s===1?(gate?48.65:47.6):12.4))
        if(ix===4 || ix>5 || iz===0)parking(x+s*8.69,z+(s===1?21:36),s)
      }
      if(ix<8) {
        const tz=z+s*9.32
        if(x===0&&z===60&&s===-1){
          tree(16.6,tz,false,1.27,{form:corner})
          border(16.6,tz,7)
          hydrant(12.87,tz)
        }else{
          const tx=x+16+random()*2
          const form=x===0&&z===60&&s===1?lombard:null
          tree(tx,tz,iz===0,.82+random()*.24,{form})
        }
        if(x===-60&&z===60&&s===-1)hydrant(-12.74,tz)
        if(x===-60&&z===60&&s===-1)tree(-23,tz,false,.93)
        else if(random()>.28||iz===5)tree(x+42+random()*2,tz,iz===0,.79+random()*.23)
      }
    }
  }

  // Parabolic spans run from porcelain insulators along the hillside.
  function span(a,b,sag,gauge) {
    const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz)
    const n=Math.ceil(length/3)
    for(let i=0;i<n;i++){
      const t=(i+.5)/n
      const dy=(b[1]-a[1]-4*sag*(1-2*t))/n
      const y=a[1]+(b[1]-a[1])*t-4*sag*t*(1-t)+sag/(n*n)
      wire(a[0]+dx*t,y,a[2]+dz*t,gauge,Math.hypot(length/n,dy)+.01,gauge,
        0x282326,Math.atan2(dx,dz),Math.atan2(length/n,dy))
    }
  }
  for(const s of [-1,1]){
    let previous
    for(let j=-4;j<=4;j++){
      const x=9.2*s,z=60*j-9.2
      const y=height(x,z)+8.76
      if(s===1&&j!==1){
        record(x,z,.11)
        post(x,y-4.45,z,.21,8.93,.21,0x574438)
        contact(x,z,.98,-.055)
      } else post(x,y-1.56,z,.127,3.31,.127,steel)
      box(x,y-.19,z,1.7,.12,.12,0x685343)
      for(const off of [-.65,.65]){
        fine(x+off,y-.04,z,.105,.24,.105,0xbeb9a8)
        const point=[x+off,y,z]
        // The left feeder crosses at Lombard instead of running across the
        // open view down the hill. The lower blocks pick up the other side.
        if(previous && !(s<0 && j===1))span([previous[0]+off,previous[1],previous[2]],point,1.21+random()*.32,.022)
      }
      previous=[x,y,z]
      if(s===1&&(j===1||j===0||j===-1||j===-3||j===3)){
        const left=height(-x,z)+8.76
        for(const off of [-.65,.65]){
          span([-x+off,left,z],[x+off,y,z],off<0 ? .73 : 1.07,off<0 ? .037 : .022)
        }
      }
    }
  }
  for(const [x,z,size,spread,stature] of hydeTrees)plants.tree(x,z,false,size,false,undefined,false,spread,stature)
  const updateSigns=signs.install(signalPhase)
  install(time=>{
    // Set both passes before the sun draws. The tour also uses this clock.
    breeze.value=scene.userData.stillCanopy?0:time
    updateSigns(time)
  })
}
