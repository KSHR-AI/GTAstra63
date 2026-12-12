import * as T from 'three'

// Short, combed hairs over mottled underfur. The longitudinal grain
// follows each loft from its base to the nose or tip of a flipper.
function coatMap(){
  const n=256,data=new Uint8Array(n*n),pixels=new Uint8Array(n*n*4),gloss=new Uint8Array(n*n*4)
  let seed=627
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    data[i]=seed>>>24
  }
  const at=(x,y)=>data[(x&255)+256*(y&255)]
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x*Math.PI/128,v=y*Math.PI/128
    const curl=2.7*Math.sin(2*u+v)+1.7*Math.sin(3*v+u)
    const row=Math.floor(y+curl),f=y+curl-row
    let hair=0
    for(let j=-5;j<=5;j++){
      hair+=((1-f)*at(x+j,row)+f*at(x+j,row+1)-127)*(6-Math.abs(j))
    }
    const nap=Math.sin(3*v+curl)+.47*Math.cos(4*u-5*v)
    const tone=223+hair*.058+10*Math.cos(u*2+Math.sin(v*4))+12*nap
    const i=(x+y*n)*4
    pixels[i]=pixels[i+1]=pixels[i+2]=Math.min(255,tone)
    pixels[i+3]=255
    gloss[i+1]=176+26*nap+hair*.032
    gloss[i+3]=255
  }
  function texture(data){
    const map=new T.DataTexture(data,n,n)
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.minFilter=T.LinearMipmapLinearFilter
    map.magFilter=T.LinearFilter
    map.generateMipmaps=true
    map.needsUpdate=true
    return map
  }
  return {map:texture(pixels),roughnessMap:texture(gloss)}
}

// Profiles run tail-first along +X. Each cross section lists the spine
// position, dorsal and lateral radii, and tilt of the local frame. A single
// weighted skin bridges the thick shoulders, flexible neck and short muzzle.
export function colony(specimens) {
  const buffers=()=>({positions:[],colors:[],indices:[],joints:[],weights:[],uv:[]})
  const near=buffers(),far=buffers(),bones=[]
  const mix=T.MathUtils.lerp
  function joint(parent,x,y,z=0){
    const b=new T.Bone()
    b.position.set(x,y,z)
    if(parent){
      parent.add(b)
      b.position.sub(parent.getWorldPosition(new T.Vector3()))
    }
    b.userData.id=bones.length
    bones.push(b)
    return b
  }
  function loft(rings,n,tint,bone,belly=false,detail=false,transverse=false,smoothFrom=Infinity) {
    const profile=rings.map(([x,y,ry,rz,angle=0,z=0,fade=1,second=bone,weight=1])=>
      ({shape:[x,y,ry,rz,angle,z,fade],skin:new Map(second===bone?[[bone,1]]:[[bone,1-weight],[second,weight]])}))
    const smooth=[]
    for(let i=0;i<profile.length;i++){
      const b=profile[i],c=profile[i+1]
      smooth.push(b)
      if(!c||i<smoothFrom||i%2===0)continue
      const a=profile[i-1]??b,d=profile[i+2]??c
      const shape=b.shape.map((value,j)=>{
        const next=c.shape[j]
        const middle=mix(value,next,.5)+(next-a.shape[j]-d.shape[j]+value)/16
        return j<2?middle:T.MathUtils.clamp(middle,Math.min(value,next),Math.max(value,next))
      })
      const skin=new Map()
      for(const [joint,weight] of b.skin)skin.set(joint,weight*.5)
      for(const [joint,weight] of c.skin)skin.set(joint,(skin.get(joint)??0)+weight*.5)
      smooth.push({shape,skin})
    }
    emit(near,smooth,n,tint,belly,transverse)
    if(!detail)emit(far,profile,Math.max(6,Math.ceil(n*.5)),tint,belly)
  }
  function emit({positions,colors,indices,joints,weights,uv},rings,n,tint,belly,transverse=false) {
    let row=0,length=0
    for(const {shape:[x,y,ry,rz,angle,z,fade],skin} of rings) {
      const start=positions.length/3
      let sidewaysX=0,sidewaysZ=1
      if(transverse){
        const a=rings[Math.max(row-1,0)].shape,b=rings[Math.min(row+1,rings.length-1)].shape
        const dx=b[0]-a[0],dz=b[5]-a[5],length=Math.hypot(dx,dz)
        sidewaysX=-dz/length
        sidewaysZ=dx/length
      }
      if(row){
        const [px,py,r,,,pz]=rings[row-1].shape
        length+=Math.hypot(x-px,y-py,z-pz,.56*(ry-r))
      }
      for(let i=0;i<n;i++){
        const a=2*Math.PI*i/n,h=Math.cos(a),d=Math.sin(a)
        positions.push(x-ry*h*Math.sin(angle)+rz*d*sidewaysX,y+ry*h*Math.cos(angle),z+rz*d*sidewaysZ)
        // Mirror at the dorsal ridge to avoid a UV seam around the spine.
        uv.push(1.83*length,Math.min(i,n-i)*4/n+x*.06)
        const markings=.053*Math.sin(13*x+3*d)+.037*Math.sin(26*x-7*d+4*h)
        const v=fade*(belly ? 1-.25*h+markings : 1)
        colors.push(tint.r*v,tint.g*v*(belly?1-.049*h:1),tint.b*v*(belly?1-.087*h:1))
        let slot=0
        for(const [joint,weight] of skin){
          joints.push(joint.userData.id)
          weights.push(weight)
          slot++
        }
        for(;slot<4;slot++){joints.push(0);weights.push(0)}
        if(row) {
          const k=start+i,l=start+(i+1)%n
          if(rings[row-1].shape[2]>1e-8)indices.push(k-n,l-n,k)
          if(ry>1e-8)indices.push(l-n,l,k)
        }
      }
      row++
    }
  }
  function oval(bone,col,x,y,z,w,h,d,n=7,detail=true){
    const rings=[]
    for(let j=0;j<=4;j++){
      const a=Math.PI*(j/4-.5),s=Math.cos(a)
      rings.push([x+w*Math.sin(a),y,h*s,d*s,0,z])
    }
    loft(rings,n,new T.Color(col),bone,false,detail)
  }
  const rigs=specimens.map(({coat,upright:u,bulk})=>{
    const fur=new T.Color(coat), leather=fur.clone().lerp(new T.Color(0x302521),.63)
    const root=joint(null,0,.27)
    const chest=joint(root,.04,.28)
    // Stretch forward for resting animals and sweep up for a sitting bull.
    const x=.94-.44*u,y=.29+.73*u
    const head=joint(chest,x,y), jaw=joint(head,x+.046,y-.041)
    const fins=[],feet=[],eyes=joint(head,x+.072,y+.043)
    jaw.name='Jaw'
    const h=bulk
    loft([
      [-1.02,.081,.012,.025,0,0,.5],
      [-.945,.103,.078,.107,0,0,.68],
      [-.85,.125,.105,.14,0,0,.74],
      [-.69,.162,.15,.185],
      [-.51,.196,.194,.232],
      [-.29,.241,.245,.274*h],
      [-.078,.275,.28,.31*h,0,0,1,chest,.22],
      [.086,.286+.03*u,.291+.029*u,.313*h,.14*u,0,1,chest,.68],
      [.24-.029*u,.3+.086*u,.289+.063*u,.303*h,.48*u,0,.98,chest],
      [.37-.082*u,.306+.176*u,.255+.069*u,.265*h,.84*u,0,.94,chest],
      [.505-.17*u,.31+.266*u,.224+.048*u,.229*h,1.04*u,0,1.04,chest],
      [.57-.205*u,.304+.331*u,.21+.039*u,.214*h,1.13*u,0,.89,chest],
      [.65-.248*u,.296+.405*u,.19+.031*u,.193*h,1.08*u,0,.99,chest],
      [.726-.292*u,.294+.485*u,.163+.026*u,.168*h,.97*u,0,1.11,chest],
      [x-.138+.12*u,y-.157*u,.141+.023*u,.144,.74*u,0,1.03,chest],
      [x-.103+.116*u,y-.082*u,.125+.02*u,.128,.49*u,0,1.05,head,.62],
      [x+.063,y,.091,.104,0,0,.75,head]
    ],18,fur,root,true,false,false,7)

    loft([
      [x-.159,y,.017,.019],
      [x-.137,y+.01,.083,.079],
      [x-.083,y+.018,.128,.118],
      [x-.017,y+.028,.138+.025*u,.134],
      [x+.042,y+.026,.126+.014*u,.131],
      [x+.091,y+.02,.092,.109,0,0,.87],
      [x+.128,y+.01,.068,.095],
      [x+.194,y+.004,.056,.079,0,0,1.39],
      [x+.227,y+.006,.037,.058,0,0,1.18],
      [x+.239,y+.008,.023,.028]
    ],14,fur,head,true,false,false,1)
    const cream=fur.clone().lerp(new T.Color(0xe2be94),.28)
    oval(jaw,cream,x+.124,y-.060,0,.113,.034,.073,7,false)
    oval(jaw,0x441f20,x+.144,y-.044,0,.088,.018,.067)
    oval(jaw,0xb56157,x+.17,y-.037,0,.062,.014,.043)
    oval(head,0x261715,x+.164,y-.039,0,.068,.015,.071)
    oval(head,0x262020,x+.235,y+.026,0,.026,.028,.051,9,false)
    for(const s of [-1,1]){
      // External ear folds, reflective dark eyes, whisker pads and vibrissae.
      loft([
        [x-.184,y-.013,.002,.003,0,s*.132],
        [x-.162,y+.005,.012,.008,-.36,s*.142,.85],
        [x-.128,y+.016,.021,.014,-.25,s*.128],
        [x-.097,y+.023,.017,.021,0,s*.107]
      ],7,leather,head,false,true)
      oval(head,0x473328,x+.068,y+.043,s*.116,.036,.026,.021)
      oval(eyes,0x0c1115,x+.078,y+.043,s*.122,.022,.019,.016,9)
      oval(eyes,0xffedda,x+.089,y+.053,s*.137,.004,.004,.003,5)
      oval(head,cream,x+.179,y-.012,s*.049,.069,.039,.043,9)
      oval(head,0x0f0f12,x+.258,y+.033,s*.02,.006,.013,.008,5)
      if(u>.8){
        // Curved ivory canines exposed briefly as the lower jaw drops.
        const ivory=new T.Color(0xf4dbb3)
        loft([
          [x+.168,y-.085,.001,.001,Math.PI/2,s*.049],
          [x+.177,y-.065,.008,.008,Math.PI/2,s*.048],
          [x+.179,y-.042,.01,.01,Math.PI/2,s*.046]
        ],6,ivory,head,false,true)
        loft([
          [x+.202,y-.056,.009,.009,Math.PI/2,s*.038],
          [x+.199,y-.028,.001,.001,Math.PI/2,s*.039]
        ],6,ivory,jaw,false,true)
      }
      for(let i=0;i<6;i++){
        const q=i*.009
        // A transverse sweep keeps the bristles round when seen from above.
        const whisker=new T.Color(i%2?0xb5a18a:0xe0c7a4)
        loft([
          [x+.162+q,y+.003-q*.51,.0018,.0018,0,s*.084],
          [x+.158+q*1.8,y-.024-q*.76,.001,.001,0,s*(.219-q*.46)],
          [x+.117+q*2.45,y-.05-q*.92,.00025,.00025,0,s*(.277-q*.69)]
        ],3,whisker,head,false,true,true)
      }

      const fin=joint(chest,.219,.243,s*.242)
      fins.push(fin)
      loft([
        [-.395,.026,.003,.009,0,s*.593],
        [-.345,.03,.015,.057,0,s*.587,.81],
        [-.227,.035,.027,.103,0,s*.564,.92],
        [-.032,.05,.047,.121,0,s*.513],
        [.119,.097,.079,.113,.18,s*.435,1.1],
        [.237,.164,.127,.097,.39,s*.336,1.55],
        [.289,.242,.111,.082,.55,s*.254,1.92,chest,.47],
        [.296,.306,.059,.05,.62,s*.18,2,chest]
      ],10,leather,fin)
      const foot=joint(root,-.84,.126,s*.082)
      feet.push(foot)
      loft([
        [-1.26,.032,.006,.021,0,s*.236],
        [-1.217,.032,.018,.087,0,s*.186],
        [-1.134,.036,.027,.107,0,s*.147],
        [-1.02,.064,.046,.075,0,s*.096],
        [-.91,.096,.066,.067,0,s*.073,1.27,root,.4],
        [-.812,.118,.053,.063,0,s*.062,1.8,root]
      ],8,leather,foot)
      for(let j=0;j<4;j++){
        const z=s*(.109+j*.051)
        loft([
          [-1.235-j*.018,.033,.003,.003,0,z+s*.025],
          [-1.21-j*.012,.033,.014,.026,0,z+s*.015],
          [-1.147,.033,.02,.033,0,z]
        ],4,leather,foot,false,true)
      }
    }
    return {root,chest,head,jaw,fins,feet,eyes}
  })
  function mesh({positions,uv,colors,indices,joints,weights},material){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    g.setIndex(indices)
    g.computeVertexNormals()
    const skin=new T.SkinnedMesh(g,material)
    skin.boundingSphere=new T.Sphere(new T.Vector3(),8)
    skin.castShadow=skin.receiveShadow=true
    return skin
  }
  const maps=coatMap()
  const skin=mesh(near,new T.MeshStandardMaterial({
    vertexColors:true,...maps,roughness:.89,bumpMap:maps.map,bumpScale:.0018
  }))
  const distant=mesh(far,new T.MeshStandardMaterial({vertexColors:true,roughness:.68}))
  skin.name='California sea lions'
  distant.name='California sea lions (distant)'
  for(const {root} of rigs)skin.add(root)
  skin.updateMatrixWorld(true)
  skin.bind(new T.Skeleton(bones))
  distant.bind(skin.skeleton,skin.bindMatrix)
  distant.visible=false
  return {skin,distant,rigs}
}
