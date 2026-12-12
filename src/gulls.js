import * as T from 'three'

// Flight corridors in world metres. The low passes use the gap between the
// fishing boat, the pier and the shipping lane. Wider flights clear the masts.
// Offsets are distances along a route, so a seek doesn't need a physics warmup.
const routes = [
  [8.7, 26, [[-13,7,-362],[2,7.7,-358],[24,6,-372],[31,3,-391],[7,2.7,-402],[-22,4,-397],[-34,5,-382],[-17,6.8,-375]]],
  [7.9, 56, [[-13,10,-341],[-38,8,-332],[-54,6.9,-316],[-34,7,-307],[4,10,-318],[23,8.8,-315],[29,8,-341],[3,9.4,-343]]],
  [10.1, 93, [[-11,13,-348],[9,12.7,-315],[26,16,-330],[14,14,-355],[21,13,-380],[4,11.9,-402],[-9,13.7,-385]]],
  [9.4, 12, [[-47,19,-343],[-8,18,-365],[11,17.6,-395],[-32,18.3,-396],[-59,18.6,-379],[-75,16.9,-340],[-66,17.3,-318]]],
  [11.8, 160, [[-51,22,-368],[-4,25,-353],[45,22.6,-365],[71,23,-406],[43,22,-434],[9,23,-402],[-39,22,-425],[-77,23,-405]]],
  [10.4, 231, [[-99,30,-357],[-69,28,-392],[-72,29,-440],[-26,31,-474],[13,30,-426],[-13,29,-368],[-86,28.7,-316]]],
  [12.3, 239, [[135,37,-406],[103,35,-348],[38,39,-390],[-32,36,-392],[-91,34,-468],[-73,35,-511],[21,36,-464],[76,34.5,-481]]]
]
let seed = 7831
const flights = routes.map(([speed,start,points])=>{
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),true)
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  const phase=seed/4294967296*Math.PI*2
  return {speed,start,curve,length:curve.getLength(),phase}
})

export const gullCount=flights.length
const sample=new T.Vector3()

// Audio can sample the same moving source even before a frame is rendered.
export function gullPosition(id,time,out={}){
  const {curve,length,start,speed,phase}=flights[id]
  const distance=start+time*speed+3.1*Math.sin(time*.31+phase)+1.2*Math.sin(time*.55-phase)
  const lap=distance/length
  curve.getPointAt(lap-Math.floor(lap),sample)
  out.x=sample.x+.81*Math.sin(time*.26+phase)
  out.y=sample.y+.31*Math.sin(time*.57+phase)
  out.z=sample.z+1.08*Math.cos(time*.24-phase)
  return out
}

// Local +X is the bill, Y is up. The smooth body and the swept, layered
// wings share one indexed mesh. Hinge weights stay zero on the torso.
function plumage(){
  const positions=[],colors=[],joints=[],indices=[]
  const color=new T.Color()
  const white=0xf3f1e8, pearl=0xd9dad8, slate=0x596474, black=0x202332
  function vertex(p,tint,joint=0){
    positions.push(...p)
    color.set(tint)
    colors.push(color.r,color.g,color.b)
    joints.push(joint)
    return joints.length-1
  }
  function quad(a,b,c,d){
    indices.push(a,b,d,b,c,d)
  }
  // Each station describes length, centre height and two radii.
  function form(rows,n,base,back=base,z=0){
    for(let i=0;i<rows.length;i++){
      const [x,y,h,w]=rows[i],first=joints.length
      for(let j=0;j<n;j++){
        const a=Math.PI*2*j/n
        vertex([x,y+h*Math.cos(a),z+w*Math.sin(a)],Math.cos(a)>.55?back:base)
        if(i){
          const k=first+j,l=first+(j+1)%n
          quad(k-n,l-n,l,k)
        }
      }
    }
  }
  form([[-.235,.008,.013,.043],[-.17,.005,.039,.058],[-.06,0,.07,.077],
    [.044,.001,.083,.081],[.113,.002,.071,.066],[.18,.029,.05,.045],
    [.218,.048,.036,.034]],10,white,slate)
  form([[.115,.035,.029,.031],[.171,.055,.059,.054],[.22,.064,.058,.053],
    [.25,.063,.042,.044],[.266,.061,.022,.028]],10,white)
  form([[.242,.056,.017,.022],[.294,.055,.014,.017],[.323,.052,.016,.011],
    [.337,.04,.003,.003]],7,0xd99229,0xf5ba34)
  form([[.301,.043,.003,.009],[.316,.04,.007,.012],[.325,.04,.002,.008]],5,0xbf4921)
  for(const side of [-1,1]){
    form([[.213,.074,.002,.002],[.222,.074,.009,.008],[.23,.074,.002,.002]],
      6,0x241b18,0x241b18,side*.051)
    // Folded feet extend just aft of the belly.
    form([[-.19,-.037,.003,.012],[-.15,-.04,.008,.013],[-.094,-.032,.008,.006]],
      5,0xb67867,0xb67867,side*.032)
  }
  for(let i=-3;i<=3;i++){
    const left=vertex([-.145,.011,i*.012-.006],pearl)
    const right=vertex([-.145,.011,i*.012+.006],pearl)
    const end=[-.303+.003*i*i,-.003+.001*i*i,i*.028]
    const a=vertex([end[0],end[1],end[2]-.016],white,-1)
    const b=vertex([end[0],end[1],end[2]+.016],white,-1)
    quad(left,a,b,right)
  }
  // Cambered coverts rise to the wrist before bending down toward the tips.
  // Each cross section runs from the leading edge to the trailing edge.
  const stations=[
    [.046,.04,.092,-.155],[.125,.048,.098,-.137],[.205,.067,.081,-.133],
    [.29,.095,.116,-.11],[.375,.112,.139,-.085],[.454,.086,.103,-.098],
    [.536,.058,.054,-.093],[.582,.047,.015,-.088]
  ]
  for(const side of [-1,1]){
    for(const upper of [true,false]){
      for(let j=0;j<stations.length;j++){
        const [span,y,front,back]=stations[j]
        for(const [u,rise] of [[0,0],[.22,.027],[.75,.013],[1,-.011]]){
          const tint=upper?(u===1?pearl:j>5?0x39414e:slate):(j>5?0x969da4:white)
          const k=vertex([front+u*(back-front),y+rise-(upper?0:.013*Math.sin(u*Math.PI)),side*span],tint,1)
          if(j && u!==0)quad(k-5,k-4,k,k-1)
        }
      }
    }
    // Separated outer primaries with small white mirrors in the dark tips.
    for(let i=0;i<7;i++){
      const f=i/6, tip=.766-.185*f*f, root=.474-.063*f
      const x0=.074-.145*f,x1=-.052-.139*f
      for(const t of [0,.43,.79,.91,1]){
        const z=root+(tip-root)*t
        const x=x0+(x1-x0)*t+.014*Math.sin(t*Math.PI)
        const y=.08-.06*t-.018*f+.009*Math.sin(f*Math.PI)
        const w=t===1?.004:.019*(1-.36*t)
        const tint=t===1 || (t===.79 && i<2)?white:t===0?slate:black
        const a=vertex([x-w,y,side*z],tint,1+f)
        const b=vertex([x+w,y+.002,side*z],tint,1+f)
        if(t>0)quad(a-2,b-2,b,a)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('joint',new T.Float32BufferAttribute(joints,1))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Apply the same rotations to the normals as to the feathers. The hand wing
// lags the shoulder on each downstroke and folds aft on the return stroke.
function bendWings(shader){
  shader.vertexShader=`
    attribute float joint;
    attribute vec4 flight;
    vec2 turnWing(vec2 p,float angle){
      float c=cos(angle),s=sin(angle);
      return vec2(c*p.x-s*p.y,s*p.x+c*p.y);
    }
    vec3 articulate(vec3 p,float point){
      if(joint<0.) {
        p.xy=turnWing(p.xy,flight.w);
      } else if(joint>0.) {
        float side=sign(position.z);
        p.z*=side;
        float hand=smoothstep(.29,.454,abs(position.z));
        vec3 wrist=point*vec3(.085,.112,.375);
        p-=wrist;
        p.xz=turnWing(p.xz,flight.z*hand*(1.-.23*(joint-1.)));
        p.zy=turnWing(p.zy,flight.y*hand);
        p+=wrist;
        vec2 shoulder=point*vec2(.046,.04);
        p.zy=shoulder+turnWing(p.zy-shoulder,flight.x);
        p.z*=side;
      }
      return p;
    }
  `+shader.vertexShader
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=articulate(normal,0.);')
    .replace('#include <begin_vertex>', 'vec3 transformed=articulate(position,1.);')
}

export function gulls(scene){
  const geometry=plumage()
  const motion=new T.InstancedBufferAttribute(new Float32Array(gullCount*4),4)
  geometry.setAttribute('flight',motion.setUsage(T.DynamicDrawUsage))
  const plumageMaterial=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  plumageMaterial.onBeforeCompile=bendWings
  const flock=new T.InstancedMesh(geometry,plumageMaterial,gullCount)
  flock.name='Western gulls'
  flock.instanceMatrix.setUsage(T.DynamicDrawUsage)
  flock.boundingSphere=new T.Sphere(new T.Vector3(10,19,-405),174)
  scene.add(flock)

  const pose=new T.Object3D(), before=new T.Vector3(),after=new T.Vector3()
  const velocity=new T.Vector3(),acceleration=new T.Vector3()
  let last
  function update(){
    const t=scene.userData.seconds ?? 0
    if(t===last)return
    last=t
    for(let i=0;i<gullCount;i++){
      const {phase}=flights[i]
      const p=gullPosition(i,t,pose.position)
      // Estimate the path tangent and lateral acceleration on both sides
      // of the current time so banking works during seeks and slow motion.
      const dt=.42
      gullPosition(i,t-dt,before)
      gullPosition(i,t+dt,after)
      velocity.subVectors(after,before).multiplyScalar(.5/dt)
      acceleration.addVectors(after,before).addScaledVector(p,-2).multiplyScalar(1/(dt*dt))
      const yaw=Math.atan2(-velocity.z,velocity.x)
      const pitch=Math.atan2(velocity.y,Math.hypot(velocity.x,velocity.z))
      const lateral=acceleration.z*Math.cos(yaw)+acceleration.x*Math.sin(yaw)
      const bank=T.MathUtils.clamp(Math.atan2(lateral,9.81),-.86,.86)

      const burst=Math.sin(t*(.93+.18*Math.sin(phase))+phase+i*1.45)
        +.48*Math.sin(t*(1.46+.26*Math.cos(phase))+phase*3)+.39*velocity.y
      const power=T.MathUtils.smoothstep(burst,.35,1.05)
      const beat=t*(18.3+1.61*Math.sin(phase))+.71*Math.sin(t*1.15+phase)+phase
      const stroke=Math.sin(beat),fold=power*Math.max(0,Math.cos(beat))
      const shoulder=.035+.038*Math.sin(t*2.4+phase)+power*(.075+.71*stroke)
      const wrist=-.066+.58*power*(Math.sin(beat-.85)-stroke)-.32*fold
      motion.setXYZW(i,shoulder,wrist,.05+.48*fold,.04*power*stroke-.15*pitch)
      pose.rotation.set(bank,yaw,pitch+.018*power*stroke,'YZX')
      pose.scale.setScalar(1+.071*Math.cos(phase))
      pose.updateMatrix()
      flock.setMatrixAt(i,pose.matrix)
    }
    motion.needsUpdate=flock.instanceMatrix.needsUpdate=true
  }
  update()
  const previous=scene.onBeforeRender
  scene.onBeforeRender=function(...args){
    previous.apply(this,args)
    update()
  }
}
