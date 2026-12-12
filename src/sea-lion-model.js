import * as T from 'three'
import {seaLionSkin} from './sea-lion-skin.js'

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

export function colony(specimens) {
  const buffers=()=>({positions:[],colors:[],indices:[],joints:[],weights:[],uv:[]})
  const near=buffers(),far=buffers(),bones=[]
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
  // Small facial features move rigidly with the head, eyelids or jaw.
  function loft(rings,n,tint,bone,detail=true,transverse=false){
    emit(near,rings,n,tint,bone,transverse)
    if(!detail)emit(far,rings,Math.max(6,Math.ceil(n*.5)),tint,bone)
  }
  function emit({positions,colors,indices,joints,weights,uv},rings,n,tint,bone,transverse=false){
    let row=0,length=0
    for(const [x,y,ry,rz,angle=0,z=0,fade=1] of rings){
      const start=positions.length/3
      let sidewaysX=0,sidewaysZ=1
      if(transverse){
        const a=rings[Math.max(row-1,0)],b=rings[Math.min(row+1,rings.length-1)]
        const dx=b[0]-a[0],dz=b[5]-a[5],length=Math.hypot(dx,dz)
        sidewaysX=-dz/length
        sidewaysZ=dx/length
      }
      if(row){
        const [px,py,r,,,pz=0]=rings[row-1]
        length+=Math.hypot(x-px,y-py,z-pz,.56*(ry-r))
      }
      for(let i=0;i<n;i++){
        const a=2*Math.PI*i/n,h=Math.cos(a),d=Math.sin(a)
        positions.push(x-ry*h*Math.sin(angle)+rz*d*sidewaysX,y+ry*h*Math.cos(angle),z+rz*d*sidewaysZ)
        // Mirror at the dorsal ridge to avoid a UV seam around the spine.
        uv.push(1.83*length,Math.min(i,n-i)*4/n+x*.06)
        colors.push(tint.r*fade,tint.g*fade,tint.b*fade)
        joints.push(bone.userData.id,0,0,0)
        weights.push(1,0,0,0)
        if(row) {
          const k=start+i,l=start+(i+1)%n
          if(rings[row-1][2]>1e-8)indices.push(k-n,l-n,k)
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
    loft(rings,n,new T.Color(col),bone,detail)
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
    for(const s of [-1,1]){
      fins.push(joint(chest,.176,.311,s*.273))
      feet.push(joint(root,-.84,.126,s*.082))
    }
    const rig={root,chest,head,jaw,fins,feet,eyes}
    seaLionSkin(near,rig,fur,leather,u,bulk,false)
    seaLionSkin(far,rig,fur,leather,u,bulk,true)
    const cream=fur.clone().lerp(new T.Color(0xe2be94),.28)
    loft([
      [x-.017,y-.049,0,0],
      [x+.056,y-.056,.046,.081],
      [x+.147,y-.064,.038,.077,0,0,1.14],
      [x+.208,y-.064,.028,.062,0,0,1.32],
      [x+.23,y-.06,.019,.04,0,0,1.32],
      [x+.239,y-.06,0,0,0,0,1.32]
    ],8,fur.clone().lerp(cream,.55),jaw,false)
    oval(jaw,0x441f20,x+.144,y-.044,0,.087,.018,.064)
    oval(jaw,0xb56157,x+.16,y-.037,0,.062,.014,.043)
    oval(head,0x261715,x+.164,y-.039,0,.068,.015,.071)
    oval(head,0x262020,x+.235,y+.026,0,.026,.028,.051,9,false)
    for(const s of [-1,1]){
      // External ear folds, reflective dark eyes, whisker pads and vibrissae.
      loft([
        [x-.162,y-.002,.004,.004,0,s*.15],
        [x-.149,y+.008,.012,.009,-.36,s*.151,.85],
        [x-.128,y+.016,.018,.013,-.25,s*.132],
        [x-.097,y+.023,.017,.021,0,s*.107]
      ],7,leather,head)
      oval(eyes,0x0c1115,x+.078,y+.043,s*.118,.024,.018,.016,10)
      oval(eyes,0xffedda,x+.089,y+.053,s*.132,.004,.004,.003,5)
      oval(head,cream,x+.178,y-.01,s*.047,.066,.04,.043,10)
      oval(head,0x0f0f12,x+.258,y+.033,s*.02,.006,.013,.008,5)
      if(u>.8){
        // Curved ivory canines exposed briefly as the lower jaw drops.
        const ivory=new T.Color(0xf4dbb3)
        loft([
          [x+.168,y-.078,.001,.001,Math.PI/2,s*.049],
          [x+.177,y-.065,.008,.008,Math.PI/2,s*.048],
          [x+.179,y-.042,.01,.01,Math.PI/2,s*.046]
        ],6,ivory,head)
        loft([
          [x+.202,y-.056,.009,.009,Math.PI/2,s*.038],
          [x+.199,y-.028,.001,.001,Math.PI/2,s*.039]
        ],6,ivory,jaw)
      }
      for(let i=0;i<6;i++){
        const q=i*.009
        // A transverse sweep keeps the bristles round when seen from above.
        const whisker=new T.Color(i%2?0xb5a18a:0xe0c7a4)
        loft([
          [x+.162+q,y+.003-q*.51,.0018,.0018,0,s*.084],
          [x+.158+q*1.8,y-.024-q*.76,.001,.001,0,s*(.219-q*.46)],
          [x+.117+q*2.45,y-.05-q*.92,.00025,.00025,0,s*(.277-q*.69)]
        ],3,whisker,head,true,true)
      }
    }
    return rig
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
