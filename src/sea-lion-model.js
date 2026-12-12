import * as T from 'three'

// Short, combed hairs over mottled underfur. The longitudinal grain
// follows each loft from its base to the nose or tip of a flipper.
function coatMap(){
  const n=256,data=new Uint8Array(n*n),pixels=new Uint8Array(n*n*4)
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
    const tone=214+hair*.036+9*Math.cos(u*2+Math.sin(v*4))+6*Math.sin(3*v+curl)
    const i=(x+y*n)*4
    pixels[i]=pixels[i+1]=pixels[i+2]=Math.min(255,tone)
    pixels[i+3]=255
  }
  const map=new T.DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// Profiles run tail-first along +X. Each cross section lists the spine
// position, dorsal and lateral radii, and tilt of the local frame. A single
// weighted skin bridges the thick shoulders, flexible neck and short muzzle.
export function colony(specimens) {
  const positions=[], colors=[], indices=[], joints=[], weights=[], bones=[],uv=[]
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
  function loft(rings,n,tint,bone,belly=false) {
    let row=0,length=0
    for(const [x,y,ry,rz,angle=0,z=0,fade=1,second=bone,weight=1] of rings) {
      const start=positions.length/3
      if(row){
        const [px,py,r,,,pz=0]=rings[row-1]
        length+=Math.hypot(x-px,y-py,z-pz,.56*(ry-r))
      }
      for(let i=0;i<n;i++){
        const a=2*Math.PI*i/n,h=Math.cos(a),d=Math.sin(a)
        positions.push(x-ry*h*Math.sin(angle),y+ry*h*Math.cos(angle),z+rz*d)
        // Mirror at the dorsal ridge to avoid a UV seam around the spine.
        uv.push(1.83*length,Math.min(i,n-i)*4/n+x*.06)
        const v=fade*(belly ? 1-.17*h+.055*Math.sin(23*x+7*d) : 1)
        colors.push(tint.r*v,tint.g*v*(belly?1-.049*h:1),tint.b*v*(belly?1-.087*h:1))
        joints.push(bone.userData.id,second.userData.id,0,0)
        weights.push(1-weight,weight,0,0)
        if(row) {
          const k=start+i,l=start+(i+1)%n
          indices.push(k-n,l-n,k,l-n,l,k)
        }
      }
      row++
    }
  }
  function oval(bone,col,x,y,z,w,h,d,n=7){
    const rings=[]
    for(let j=0;j<=4;j++){
      const a=Math.PI*(j/4-.5),s=Math.cos(a)
      rings.push([x+w*Math.sin(a),y,h*s,d*s,0,z])
    }
    loft(rings,n,new T.Color(col),bone)
  }
  const rigs=specimens.map(({coat,upright:u,bulk})=>{
    const fur=new T.Color(coat), leather=fur.clone().multiplyScalar(.42)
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
    ],16,fur,root,true)

    loft([
      [x-.159,y,.017,.019],
      [x-.137,y+.01,.083,.079],
      [x-.083,y+.018,.128,.118],
      [x-.017,y+.028,.138+.025*u,.134],
      [x+.042,y+.026,.126+.014*u,.131],
      [x+.091,y+.02,.092,.109,0,0,.87],
      [x+.128,y+.01,.068,.095],
      [x+.194,y+.004,.059,.082,0,0,1.32],
      [x+.227,y+.006,.037,.058,0,0,1.18],
      [x+.239,y+.008,.023,.028]
    ],14,fur,head,true)
    const cream=fur.clone().lerp(new T.Color(0xe2be94),.28)
    oval(jaw,cream,x+.136,y-.068,0,.105,.041,.071)
    oval(jaw,0x441f20,x+.144,y-.044,0,.088,.018,.067)
    oval(jaw,0xb56157,x+.17,y-.037,0,.062,.014,.043)
    oval(head,0x261715,x+.164,y-.039,0,.068,.015,.071)
    oval(head,0x211e21,x+.232,y+.029,0,.031,.034,.055,10)
    for(const s of [-1,1]){
      // External ear folds, reflective dark eyes, whisker pads and vibrissae.
      oval(head,leather,x-.104,y+.007,s*.113,.042,.026,.018)
      oval(eyes,0x271f1d,x+.072,y+.043,s*.114,.035,.029,.018)
      oval(eyes,0x0c1115,x+.078,y+.043,s*.122,.025,.024,.018,9)
      oval(eyes,0xffedda,x+.089,y+.053,s*.137,.006,.006,.005,5)
      oval(head,cream,x+.183,y-.009,s*.052,.062,.046,.043,9)
      oval(head,0x0f0f12,x+.258,y+.033,s*.02,.006,.013,.008,5)
      if(u>.8){
        // Curved ivory canines exposed briefly as the lower jaw drops.
        const ivory=new T.Color(0xf4dbb3)
        loft([
          [x+.168,y-.085,.001,.001,Math.PI/2,s*.049],
          [x+.177,y-.065,.008,.008,Math.PI/2,s*.048],
          [x+.179,y-.042,.01,.01,Math.PI/2,s*.046]
        ],6,ivory,head)
        loft([
          [x+.202,y-.056,.009,.009,Math.PI/2,s*.038],
          [x+.199,y-.028,.001,.001,Math.PI/2,s*.039]
        ],6,ivory,jaw)
      }
      for(let i=0;i<5;i++){
        const q=i*.012
        loft([
          [x+.157+q,y+.002-q*.51,.003,.003,0,s*.081],
          [x+.167+q*1.43,y-.017-q*.43,.0027,.003,0,s*(.208-q*.48)],
          [x+.17+q*1.94,y-.047-q*.84,.00025,.00025,0,s*(.273-q)]
        ],4,new T.Color(0xd3b691),head)
      }

      const fin=joint(chest,.219,.243,s*.242)
      fins.push(fin)
      loft([
        [-.38,.027,.007,.013,0,s*.579],
        [-.333,.031,.018,.065,0,s*.573],
        [-.227,.035,.031,.115,0,s*.565],
        [-.032,.05,.047,.121,0,s*.513],
        [.119,.097,.086,.12,.18,s*.435],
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
        ],5,leather,foot)
      }
    }
    return {root,chest,head,jaw,fins,feet,eyes}
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  g.setIndex(indices)
  g.computeVertexNormals()
  const map=coatMap()
  const skin=new T.SkinnedMesh(g,new T.MeshStandardMaterial({
    vertexColors:true,map,roughness:.52,roughnessMap:map,bumpMap:map,bumpScale:.0011
  }))
  skin.name='California sea lions'
  for(const {root} of rigs)skin.add(root)
  skin.updateMatrixWorld(true)
  skin.bind(new T.Skeleton(bones))
  skin.boundingSphere=new T.Sphere(new T.Vector3(),8)
  skin.castShadow=skin.receiveShadow=true
  return {skin,rigs}
}
