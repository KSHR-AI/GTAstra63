import * as T from 'three'
import {height,promenadeRise} from './street-surface.js'
import {weathering} from './street-grit.js'
import {night} from './daylight.js'
import {staticView} from './visibility.js'
import {southWidth} from './south-ridge.js'

// One tile across the width of a railing bay. Keep the different finishes
// in horizontal strips so courses can run through the sloping corners.
function finish(){
  let seed=312
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const size=512, image=new Uint8ClampedArray(size*size*4), relief=new Uint8ClampedArray(image.length)
  const stains=weathering(size,random,[[64,19],[16,14],[4,11],[2,8]])
  const tones=Array.from({length:24},()=>random()*42-21)
  for(let x=0;x<size;x++){
    const drip=random()**7*42
    for(let y=0;y<size;y++){
      const i=y*size+x, stain=stains[i],grain=36*(random()-.5)
      const pit=random()<.021?53:0
      let value=220+stain+grain-pit, bump=176+grain+.5*stain-pit, rust=0
      let rough=220-grain,metal=0,reflector=0
      if(y<224){
        const slab=y>=96
        const row=Math.floor(y/32)
        const w=slab?256:64
        const shift=(x+(!slab && row%2?32:0))%512
        const u=shift%w,v=y%32
        const edge=Math.min(u,w-1-u,slab?32:Math.min(v,31-v))
        const chip=Math.max(0,stain-11)*.12+pit*.05
        const face=T.MathUtils.smoothstep(edge+.5+grain*.03-chip,0,slab?2:3)
        const tone=tones[Math.floor(shift/w)+(slab?0:8*row)]
        value+=(slab?.4:1)*tone-102*(1-face)
        bump-=111*(1-face)
        if(!slab)rust=drip*Math.max(0,y/96-.36)+Math.max(0,stains[x]-6)*.79
      }else if(y<320){
        rust=Math.max(0,-stain-14)+drip*.5
        rough=108+stain+rust
        metal=94+grain
        value+=grain*.32
        bump=156+grain*.41-pit*.34
      }else if(y<448){
        // Sage scrub and fractured rock beneath the parapet.
        value=175+stain*2.7+grain*2-pit
        bump+=stain*2
      }else{
        // A faceted amber lens, concentric steel rim and recessed gasket.
        const r=Math.hypot(x-256,y-480)
        const facet=(x+y)%5<2?43:0
        const lens=r<21
        const ring=r>=24&&r<27
        const edge=r>=19&&r<21
        value=lens?(edge?165:255):ring?180:46+grain
        bump=lens?190+facet:ring?207:92
        rough=lens?49:ring?76:178
        metal=ring?183:0
        if(lens){rust=76+facet;reflector=255}
      }
      image[4*i]=value
      image[4*i+1]=value-rust
      image[4*i+2]=value-rust*2.2
      image[4*i+3]=reflector
      relief[4*i]=bump
      relief[4*i+1]=rough
      relief[4*i+2]=metal
      relief[4*i+3]=255
    }
  }
  function texture(bytes){
    const map=new T.DataTexture(new Uint8Array(bytes.buffer),size,size)
    map.wrapS=T.RepeatWrapping
    map.generateMipmaps=true
    map.magFilter=T.LinearFilter
    map.minFilter=T.LinearMipmapLinearFilter
    map.anisotropy=4
    map.needsUpdate=true
    return map
  }
  const map=texture(image),bumpMap=texture(relief)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshStandardMaterial({map,bumpMap,bumpScale:.27,roughnessMap:bumpMap,
    metalnessMap:bumpMap,metalness:1,vertexColors:true})
  // The opaque map's alpha marks the prismatic lenses. Return a little
  // more of the street and headlamp illumination towards an approaching eye.
  material.onBeforeCompile=shader=>{
    shader.uniforms.overlookNight=night
    shader.fragmentShader='uniform float overlookNight;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        float returnAngle=clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.);
        diffuseColor.rgb*=1.+diffuseColor.a*returnAngle*returnAngle*(.32+2.8*overlookNight);
        diffuseColor.a=1.;
      `)
  }
  return material
}

const stone=0xc1a78a,cap=0xf1dfc0,iron=0x30565a,bronze=0xc79454
const limit=294,shore=-299.42

export function overlook(scene){
  const positions=[],colors=[],uv=[],indices=[],cells=new Map()
  const tint=new T.Color(),vertex=new T.Vector3()
  // Local coordinates run along the curb and outwards from the collision
  // plane. Mitre the last section of every course at the two high corners.
  for(const side of [-1,0,1]){
    function point(u,d,y){
      return side?[side*(limit+d),y,u]:[u,y,limit+d]
    }
    function grade(u,d=0){
      const [x,,z]=point(u,d,0)
      return z<=-286?promenadeRise(x,z):height(x,z)
    }
    function face(a,b,c,d,color,shades,u0,u1,v0,v1,keep=false){
      const start=positions.length/3
      positions.push(...a,...b,...c,...d)
      uv.push(u0,v0/512,u1,v0/512,u0,v1/512,u1,v1/512)
      tint.set(color)
      for(const tone of shades)colors.push(tint.r*tone,tint.g*tone,tint.b*tone)
      const i=start,j=i+1,k=i+2,l=i+3
      if(side===1)indices.push(i,j,k,k,j,l)
      else indices.push(i,k,j,k,l,j)
      const key=side*64+Math.floor((side?a[2]:a[0])/15)
      if(!cells.has(key))cells.set(key,{box:new T.Box3(),near:[],far:[]})
      const cell=cells.get(key)
      for(const p of [a,b,c,d])cell.box.expandByPoint(vertex.fromArray(p))
      for(let t=indices.length-6;t<indices.length;t++){
        cell.near.push(indices[t])
        if(keep)cell.far.push(indices[t])
      }
    }

    const stations=side?[shore,-297]:[]
    for(let u=-294;u<=294;u+=3)stations.push(u)
    if(side)stations.splice(stations.indexOf(-285),0,-286)
    const opening=u=>!side&&Math.abs(u)<southWidth
    function corner(u,d){
      return u===limit?u+d:!side && u===-limit?u-d:u
    }
    function course(color,profile,keep=0){
      for(let n=1;n<profile.length;n++){
        const [da,ya,va,sa]=profile[n-1],[db,yb,vb,sb]=profile[n]
        const at=(u,d,y)=>point(corner(u,d),d,grade(u)+y)
        for(let i=1;i<stations.length;i++){
          const a=stations[i-1],b=stations[i]
          if(opening((a+b)/2))continue
          face(at(a,da,ya),at(b,da,ya),at(a,db,yb),at(b,db,yb),
            color,[sa,sa,sb,sb],a/3,b/3,va,vb,n<=keep)
        }
      }
    }
    // Deep toe, two courses of sandstone, shadow under the projecting
    // bevel and a broad stone seat. The steel is set back from the lip.
    course(stone,[[.033,-.19,4,.2],[.033,.055,31,.76],[.033,.326,85,1],[.033,.36,90,.48]],3)
    course(cap,[[.033,.36,102,.45],[0,.36,108,.56],[0,.445,121,.94],
      [.027,.472,127,1],[.523,.472,207,1],[.55,.445,213,.83],[.55,.36,219,.59]],4)
    course(stone,[[.52,.36,90,.83],[.52,-.1,5,.44]])
    course(iron,[[.313,.668,242,.69],[.313,.723,261,1],[.368,.723,276,1],
      [.368,.668,296,.74],[.313,.668,311,.45]])
    course(iron,[[.288,1.064,234,.64],[.288,1.132,249,.93],[.309,1.153,255,1.2],
      [.371,1.153,270,1.1],[.392,1.132,277,1],[.392,1.064,296,.61],[.288,1.064,312,.44]],2)

    for(const u of stations){
      if(opening(u)||u===-286||(!side&&Math.abs(u)===limit))continue
      const lane=Math.abs(u-60*Math.round(u/60))
      const pillar=lane===6||lane===30||u===shore
      const center=u===shore?u+.222:corner(u,.34)
      const depth=pillar?.281:.34
      const pos=(offset,d,h)=>point(center+offset,depth+d,grade(u)+h)
      // Plumb uprights even on the steep approaches. Bury the foot just
      // enough to seat both sides in the pitched coping.
      function block(color,lower,upper,r1,r2=r1,top=false){
        const ring=(r,y)=>[pos(-r,-r,y),pos(r,-r,y),pos(r,r,y),pos(-r,r,y)]
        const a=ring(r1,lower),b=ring(r2,upper)
        const v=color===stone?7:color===cap?109:231
        for(let n=0;n<4;n++){
          const k=(n+1)%4
          face(a[n],a[k],b[n],b[k],color,[.68,.68,1,1],.16,.16+r1*.67,v,v+76,pillar&&n===0)
        }
        if(top)face(b[0],b[1],b[3],b[2],color,[1,1,1,1],.16,.16+r2*.67,v,v+59)
      }
      if(pillar){
        block(stone,.407,1.141,.206,.181)
        block(cap,1.141,1.216,.221)
        block(cap,1.216,1.266,.221,.17,true)
      }else{
        block(iron,.441,.531,.108,.078,true)
        block(iron,.531,1.099,.057,.049)
        block(bronze,1.011,1.045,.067,.067,true)
      }
      if(lane<=6&&u!==shore){
        const d=pillar?-.214:-.079
        face(pos(-.111,d,.77),pos(.111,d,.77),pos(-.111,d,.992),pos(.111,d,.992),
          0xffffff,[1,1,1,1],226/512,286/512,450,510)
      }
    }

    // Cover the unused strip of asphalt behind the wall. Follow the road's
    // crossfall, then fold the exposed bank down into the channel.
    function bank(u){
      const end=side?Math.min(1,(u-shore)/10):1
      const p=(d,h)=>point(corner(u,d),d,h)
      const turn=Math.abs(u)===limit
      const noise=turn?0:Math.sin(u*.57+side)*Math.cos(u*.81)
      const surface=d=>turn?height((limit+d)*(side||Math.sign(u)),limit+d):grade(u,d)
      const rise=.32+.28*noise
      const dune=surface(3)+rise*end
      const crest=surface(6)+.12
      return [p(.518,grade(u)+.09),p(2.8,dune+.13),p(6,crest),p(6+end*(2.8+noise),crest*.68-.61),
        p(6+end*(6+noise*2),-2)]
    }
    const palette=[0x757038,0xa39b53,0x897b65,0x645b52]
    for(let i=1;i<stations.length;i++){
      const a=stations[i-1],b=stations[i]
      if(opening((a+b)/2))continue
      const left=bank(a),right=bank(b)
      for(let j=0;j<4;j++){
        const light=.83+.17*Math.sin(i*5+j)
        face(left[j],right[j],left[j+1],right[j+1],palette[j],
          [light,1,1,light],a/4,b/4,329,438,true)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh=new T.Mesh(geometry,finish())
  mesh.name='Overlook railing'
  mesh.receiveShadow=true
  scene.add(mesh)
  // Keep the distant silhouette in the same draw. Only upload indices
  // when a 15 m stretch crosses a view, detail or shadow boundary.
  const view=staticView(scene),index=geometry.index
  index.setUsage(T.DynamicDrawUsage)
  for(const cell of cells.values()){
    cell.near=new index.array.constructor(cell.near)
    cell.far=new index.array.constructor(cell.far)
  }
  const previous=scene.onBeforeRender
  let shadows=0,count=indices.length
  mesh.onBeforeShadow=()=>geometry.setDrawRange(0,shadows)
  mesh.onAfterShadow=()=>geometry.setDrawRange(0,count)
  scene.onBeforeRender=function(renderer,scene,camera,...rest){
    previous.call(this,renderer,scene,camera,...rest)
    if(!camera.layers.test(mesh.layers))return
    const range=98*Math.max(1,camera.projectionMatrix.elements[5]/2.4)
    let changed=false
    for(const cell of cells.values()){
      const distance=cell.box.distanceToPoint(camera.position)
      const caster=distance<50 && view.shadow?.intersectsBox(cell.box)
      const active=caster?3:view.intersectsBox(cell.box)?distance<range?2:1:0
      if(active!==cell.active){cell.active=active;changed=true}
    }
    if(!changed)return
    count=0
    for(let priority=3;priority>0;priority--){
      for(const cell of cells.values()){
        if(cell.active!==priority)continue
        const data=priority===1?cell.far:cell.near
        index.array.set(data,count)
        count+=data.length
      }
      if(priority===3)shadows=count
    }
    mesh.castShadow=shadows>0
    mesh.visible=count>0
    geometry.setDrawRange(0,count)
    if(count){
      index.clearUpdateRanges()
      index.addUpdateRange(0,count)
      index.needsUpdate=true
    }
  }
}
