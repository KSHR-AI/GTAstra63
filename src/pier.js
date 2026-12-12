import * as T from 'three'

// Painted signage and the deck atlas are generated once. Wood grain follows
// the full length of each board, with staggered seams and paired fasteners.
function surface(w,h,draw) {
  const canvas = document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}

function deckMap() {
  let seed=416
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const map=surface(1024,1024,c=>{
    c.fillStyle='#463c35'
    c.fillRect(0,0,1024,1024)
    for(let y=0;y<1024;y+=32) {
      for(let x=0;x<1024;x+=512) {
        c.fillStyle='hsl('+ (25+rand()*8)+' 24% '+(49+rand()*16)+'%)'
        c.fillRect(x,y,510,30)
        for(let j=0;j<110;j++){
          c.fillStyle=rand()>.55?'#fff3d522':'#34241b22'
          const u=rand()*490
          c.fillRect(x+u,y+rand()*29,Math.min(510-u,rand()*155),rand()*1.5+.3)
        }
        c.fillStyle='#f1d4ac'
        c.fillRect(x,y,510,1)
        for(let u=10;u<511;u+=245)for(const v of [6,24]){
          c.fillStyle='#54493e'
          c.beginPath()
          c.arc(x+u,y+v,1.9,0,Math.PI*2)
          c.fill()
        }
      }
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(2,10)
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

export function pier(scene) {
  const V=T.Vector3, up=new V(0,1,0)
  const iron=0x224249, band=0x496668, timber=0x674635, rope=0xcba373
  const rust=0xc64c2e, orange=0xf76a23, cream=0xffefd0
  const group=new T.Group()
  group.name='Hyde Street Pier'
  scene.add(group)

  function batch(geometry,material=new T.MeshStandardMaterial({roughness:.76})) {
    const items=[]
    const place=(x,y,z,w,h,d,color,rotation=new T.Quaternion())=>{
      items.push([new T.Matrix4().compose(new V(x,y,z),rotation,new V(w,h,d)),color])
    }
    place.commit=()=>{
      const mesh=new T.InstancedMesh(geometry,material,items.length)
      items.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,new T.Color(color))
      })
      mesh.receiveShadow=mesh.castShadow=true
      group.add(mesh)
    }
    return place
  }
  const box=batch(new T.BoxGeometry())
  const round=batch(new T.CylinderGeometry(1,1,1,10))
  const taper=batch(new T.CylinderGeometry(.18,1,1,10))
  const lampGlass=batch(new T.CylinderGeometry(1,.72,1,8),new T.MeshStandardMaterial({emissive:0xffb14e,emissiveIntensity:1.35}))
  const lifeRing=batch(new T.TorusGeometry(.34,.077,6,24))
  function cable(a,b,r,color) {
    const start=new V(...a), end=new V(...b), mid=start.clone().lerp(end,.5)
    const v=end.sub(start)
    round(mid.x,mid.y,mid.z,r,v.length(),r,color,new T.Quaternion().setFromUnitVectors(up,v.normalize()))
  }
  function lamp(x,z){
    round(x,.52,z,.17,.8,.17,iron)
    round(x,2.4,z,.08,3.2,.08,iron)
    for(const y of [.25,.87,3.64])round(x,y,z,.19,.085,.19,band)
    lampGlass(x,3.98,z,.24,.57,.24,cream)
    taper(x,4.4,z,.35,.26,.35,iron)
    round(x,4.56,z,.045,.13,.045,band)
  }

  // Shore wall. Contraction joints stop at the apron of the pier.
  box(0,-1,-293,600,2.24,14,0x796f66)
  for(let i=0;i<150;i++)for(let j=0;j<3;j++)
    box(-298+4*i,.13,-288.32-j*4.667,3.976,.04,4.643,[0xc9bbaa,0xc3b8a8,0xbeb5a7][(j+i*7)%3])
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
  const deck=new T.Mesh(new T.PlaneGeometry(16,70),new T.MeshStandardMaterial({map:deckMap(),roughness:.92}))
  deck.rotation.x=-Math.PI/2
  deck.position.set(0,.15,-335)
  deck.receiveShadow=true
  group.add(deck)

  // An industrial gateway frames the water, leaving the roadway clear.
  const sign=new T.Mesh(new T.PlaneGeometry(8,1.5),new T.MeshStandardMaterial({map:wharfSign()}))
  sign.position.set(0,5.65,-299.8)
  box(0,5.65,-300,8.16,1.62,.33,iron)
  group.add(sign)
  for(const y of [5.1,6.2])box(0,y,-300,14,.14,.15,iron)
  for(const side of [-1,1]){
    const x=side*7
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
    }
  }
  for(const y of [.55,1.16])box(0,y,-369.3,15.24,.11,.12,timber)
  for(let i=-3;i<=3;i++)round(i*1.95,-.5,-369.3,.12,3.55,.12,timber)

  // Pennants follow a slack line between lamps.
  const vertices=[],colors=[]
  const palette=[rust,0x27a6a1,0xffb83e,cream,0x215982]
  for(const s of [-1,1])for(let span=0;span<4;span++){
    const point=i=>[s*7,3.61-.5*Math.sin(Math.PI*i/15),-304.95-span*14.85-i*.99]
    for(let i=0;i<15;i++){
      const a=point(i), b=point(i+1)
      cable(a,b,.014,iron)
      vertices.push(...a,...point(i+.79),a[0]+.32,a[1]-.7,a[2]-.33)
      const tint=new T.Color(palette[(i+span)%5]).toArray()
      colors.push(...tint,...tint,...tint)
    }
  }
  const flags=new T.BufferGeometry()
  flags.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  flags.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  flags.computeVertexNormals()
  group.add(new T.Mesh(flags,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})))
  for(const add of [box,round,taper,lampGlass,lifeRing])add.commit()
}
