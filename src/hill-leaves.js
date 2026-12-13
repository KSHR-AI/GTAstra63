import * as T from 'three'
import {ground} from './world.js'

const turn=2*Math.PI
const shades=[0x926039,0xba8645,0xb46132,0x926336,0xcda457,0x96773b,0xb88950]

// A folded blade, nicked margins, turned tip and a bent petiole. Pale rib,
// dark dry patches at the edges. Lengths are fractions of the blade length.
function blade(){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    0,.027,-.4, .014,0,-.13, -.016,.019,.21, .042,.14,.6,
    -.17,.086,-.26, -.26,.122,.028, -.18,.061,.066, -.22,.073,.14, -.094,.085,.34,
    .17,.067,-.29, .268,.11,-.06, .23,.16,.145, .119,.083,.28, .14,.14,.335,
    -.013,.027,-.38, .014,.027,-.38, -.032,.061,-.61
  ],3))
  geometry.setAttribute('color',new T.Float32BufferAttribute([
    .85,.68,.37, 1.32,1.25,.96, 1.12,1.23,1, 1.29,1.37,1.26,
    .58,.41,.32, .99,.82,.68, .46,.32,.22, .79,.54,.44, .78,.76,.63,
    1.08,.91,.72, .76,.62,.56, 1.29,1.31,1.1, .59,.38,.23, .84,.64,.49,
    .74,.57,.41, .76,.58,.42, .4,.24,.15
  ],3))
  geometry.setIndex([
    0,4,1, 4,5,1, 5,6,1, 6,2,1, 6,7,2, 7,8,2, 8,3,2,
    0,1,9, 9,1,10, 1,2,10, 10,2,11, 11,2,12, 12,2,13, 13,2,3,
    14,15,16
  ])
  geometry.computeVertexNormals()
  return geometry
}

function contact(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,premultipliedAlpha:true,blending:T.MultiplyBlending,
    vertexShader:`
      attribute float strength;
      varying vec3 blot;
      void main(){
        blot=vec3(uv*2.-1.,strength);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 blot;
      void main(){
        float core=max(0.,1.-dot(blot.xy,blot.xy));
        gl_FragColor=vec4(vec3(1.-blot.z*core*core),1.);
        #include <colorspace_fragment>
      }`
  })
}

// Origin by the curb, inward travel of one loose leaf, number caught in
// the gutter, wind cycle. Keep the tree wells and the drain inlets open.
const pockets=[
  [-7.67,76.96,.89,.56,8,3],[7.69,73.22,-.73,-.48,6,1],
  [7.69,88.34,-.92,-.59,9,4],[-7.73,93.8,.75,.49,5,1],
  [-7.71,41.64,.8,.5,6,2],[7.69,47.82,-.76,-.52,7,5],
  [-7.7,27.8,1,.53,11,4],[7.69,18.78,-.84,-.42,5,0],
  [-7.71,-17.3,.71,.54,5,1],[7.7,-22.5,-.81,-.56,6,4],
  [17.64,52.3,.77,.67,10,2],[-21.5,52.3,.83,.75,6,1],
  [13.1,67.7,-.69,-.62,5,3],[-17.4,67.7,-.75,-.64,7,4]
]

function scatter(){
  let seed=681
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const leaves=[]
  function add(x,z,length,dx=0,dz=0,cycle=0){
    const angle=random()*turn
    const phase=x*.24+z*.14
    const start=turn*(Math.ceil((phase-.84)/turn)+cycle)+.84+(dx<0?Math.PI:0)
    leaves.push({
      x,y:ground(x,z),z,dx,dz,angle,length,first:start-phase,width:length*(.72+random()*.61),
      curl:length*(.65+random()*.99),tint:new T.Color(shades[Math.floor(random()*shades.length)]),
      body:new T.Matrix4(),shade:new T.Matrix4()
    })
  }
  for(const [x,z,dx,dz,count,cycle] of pockets){
    add(x,z,.113+random()*.037,dx,dz,cycle)
    const alongHyde=Math.abs(x)<8
    for(let i=0;i<count;i++){
      // Some collect just above the lip. Others scatter out of the
      // narrow concrete gutter onto the asphalt.
      const along=(random()-.5)*2.54
      const across=i%5===0?-.73-random()*.17:random()**3*.92-.141
      add(x+(alongHyde?Math.sign(dx)*across:along),
        z+(alongHyde?along:Math.sign(dz)*across),.062+random()*.085)
    }
  }
  // A few strays between the tram line and the old trench cut.
  add(-.91,74.4,.129,.53,.31)
  add(1.68,74.7,.118)
  add(1.81,74.33,.071)
  add(-4.45,70.77,.104)
  return leaves
}

export function hillLeaves(scene){
  const leaves=scatter()
  const bodies=new T.InstancedMesh(blade(),new T.MeshLambertMaterial({
    vertexColors:true,side:T.DoubleSide
  }),leaves.length)
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),contact(),leaves.length)
  bodies.name='Fallen leaves'
  bodies.receiveShadow=true
  shadows.name='Leaf contact'
  shadows.renderOrder=-1
  const strength=new T.InstancedBufferAttribute(new Float32Array(leaves.length),1)
  shadows.geometry.setAttribute('strength',strength)
  for(const mesh of [bodies,shadows]){
    mesh.visible=mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
  }

  const up=new T.Vector3(0,1,0),normal=new T.Vector3(),slope=new T.Quaternion()
  const euler=new T.Euler(),rotation=new T.Quaternion(),scale=new T.Vector3(),point=new T.Vector3()
  const origin=new T.Vector3()
  const vertices=bodies.geometry.attributes.position
  function pose(leaf,t,back){
    const {body,shade,angle,length,width,curl}=leaf
    const progress=1-(1-t)**2
    const travel=back?1-progress:progress
    const x=leaf.x+travel*leaf.dx,z=leaf.z+travel*leaf.dz
    // The gutters and the service cut sit a few mm above the road.
    const lane=Math.min(Math.abs(x),Math.abs(z-60),Math.abs(z))
    const raised=lane>7.45&&lane<8||x< -4&&x> -5
    const y=ground(x,z)+(raised?.0054:.0023)
    normal.set(ground(x-.1,z)-ground(x+.1,z),.2,ground(x,z-.1)-ground(x,z+.1)).normalize()
    slope.setFromUnitVectors(up,normal)
    const yaw=angle+travel*1.86
    rotation.setFromEuler(euler.set(0,yaw,0)).premultiply(slope)
    // Two short skips, with a smaller, faster rebound. Broaden and
    // soften the contact as the blade leaves the ground.
    const u=t<.62?t/.62:(t-.62)/.38
    const lift=(t<.62?.114:.038)*4*u*(1-u)
    const spread=lift*1.23
    leaf.strength=.6/(1+lift*26)
    shade.compose(point.set(x,y,z),rotation,scale.set(width*.94+spread,1,length*1.49+spread))
    rotation.setFromEuler(euler.set(turn*travel,yaw,.68*Math.sin(turn*progress),'YXZ')).premultiply(slope)
    body.compose(origin.set(x,y,z),rotation,scale.set(width,curl,length))
    // Roll about the lowest edge, including on the steepest sections.
    let low=Infinity
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).applyMatrix4(body)
      low=Math.min(low,point.sub(origin).dot(normal))
    }
    body.elements[13]+=.0018+lift-low/normal.y
  }

  const slots=[]
  return (camera,time,reduced)=>{
    const {graphics,weather}=scene.userData
    scene.userData.stillCanopy=reduced
    const range=graphics?.name==='air'?24:34
    const dry=!reduced && (weather?.wet?.value??0)<.05
    const eye=camera.position
    let count=0,changed=false
    for(const leaf of leaves){
      if((eye.x-leaf.x)**2+(eye.z-leaf.z)**2+(eye.y-leaf.y)**2>range*range)continue
      // Match the travelling phase in planting.js. Only one loose
      // leaf per pocket responds, once every three and a half waves.
      const phase=leaf.dx?Math.max(0,time*1.46-leaf.first):0
      const half=turn*3.5
      let back=phase%(half*2)>=half
      let t=Math.min(1,(phase%half)/1.09)
      // Once damp, a settled leaf sticks where it landed. On drying
      // wait for the breeze to reach that end of its path again.
      if(leaf.dx&&(!dry||leaf.held)){
        if(dry&&t===1&&back===leaf.back)leaf.held=false
        else{
          leaf.held=true
          t=1
          back=(leaf.t??0)<.3 ? !leaf.back : leaf.back
        }
      }
      const update=t!==leaf.t||back!==leaf.back
      if(update){
        pose(leaf,t,back)
        leaf.t=t
        leaf.back=back
      }
      if(update||slots[count]!==leaf){
        bodies.setMatrixAt(count,leaf.body)
        bodies.setColorAt(count,leaf.tint)
        shadows.setMatrixAt(count,leaf.shade)
        strength.setX(count,leaf.strength)
        slots[count]=leaf
        changed=true
      }
      count++
    }
    for(const mesh of [bodies,shadows]){
      mesh.count=count
      mesh.visible=count>0
      if(changed)mesh.instanceMatrix.needsUpdate=true
    }
    if(changed)bodies.instanceColor.needsUpdate=strength.needsUpdate=true
  }
}
