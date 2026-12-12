import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {person} from './person.js'
import {expression} from './character-face.js'
import {jacketMaterial} from './character-surface.js'
import {houseX,houseY,houseZ} from './paloma-layout.js'

const {sin,cos,PI}=Math
const {smoothstep}=T.MathUtils

// Keep the portrait shader's weave, skin and iris detail. The auditorium
// has its own two light sources, a broad screen and warm side sconces.
function material(spill,breath,lightsDown){
  const fabric=jacketMaterial(),compile=fabric.onBeforeCompile
  const m=fabric.clone()
  m.fog=false
  m.customProgramCacheKey=()=>'Paloma audience'
  m.onBeforeCompile=(shader,renderer)=>{
    compile.call(fabric,shader,renderer)
    shader.uniforms.characterMoisture={value:0}
    shader.uniforms.spill={value:spill}
    shader.uniforms.breath={value:breath}
    shader.uniforms.lightsDown=lightsDown
    shader.vertexShader=`
      #ifndef USE_MORPHTARGETS
        attribute float viewer;
        uniform vec4 breath;
      #endif
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifndef USE_MORPHTARGETS
        transformed.y+=breath[int(viewer)]*smoothstep(.74,1.12,position.y);
      #endif
    `)
    shader.fragmentShader='uniform vec3 spill; uniform float lightsDown;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 nRoom=(vec4(normal,0.)*viewMatrix).xyz;
      vec3 eye=(vec4(normalize(vViewPosition),0.)*viewMatrix).xyz;
      vec3 seat=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz-vec3(${houseX},${houseY},${houseZ});
      vec3 key=normalize(vec3(9.3,2.35,4.93)-seat);
      float soft=max(0.,.31+.69*dot(nRoom,key));
      float warm=max(0.,.31+.51*nRoom.y-.23*nRoom.x+.19*sign(seat.z-4.93)*nRoom.z);
      float glint=max(0.,dot(nRoom,normalize(key+eye)));
      float house=1.-.74*lightsDown;
      vec3 lit=spill*(1.58*soft+.1)*(1.-.27*lightsDown)
        +house*(vec3(.49,.272,.137)*warm+vec3(.058,.046,.061));
      outgoingLight=diffuseColor.rgb*lit;
      outgoingLight+=spill*pow(glint,cornea?83.:18.)*(cornea?.91:tissue?.069:.022);
      vec3 rim=vec3(.048,.023,.012)*warm*(1.-.39*lightsDown)+spill*.053*soft;
      outgoingLight+=rim*pow(1.-saturate(dot(nRoom,eye)),2.);
      outgoingLight*=.52+.48*smoothstep(.01,.84,seat.y);
      #include <opaque_fragment>
    `)
  }
  return m
}

// The knee points toward the toe. Bend it just enough to put the entire
// sole on the carpet even with staggered feet and different heights.
function sit(actor,s,step,spread,lap){
  const get=name=>actor.getObjectByName(name+s)
  const thigh=get('thigh'),shin=get('shin'),foot=get('foot')
  // Slide the thighs out of the coat to clear the rounded cushion edge.
  thigh.position.z=-.055
  thigh.position.y=.012
  const a=-shin.position.y,b=.45
  const calf=shin.children.find(m=>m.isMesh)
  calf.scale.y=-b/foot.position.y
  calf.updateMatrix()
  foot.position.y=-b
  const drop=.545/actor.scale.y+thigh.position.y-.086
  const bend=Math.acos((drop*drop+step*step-a*a-b*b)/(2*a*b))
  const pitch=Math.atan2(step,drop)+Math.atan2(b*sin(bend),a+b*cos(bend))
  thigh.rotation.set(pitch,-s*spread,0,'YXZ')
  shin.rotation.x=-bend
  foot.rotation.x=bend-pitch

  // Settle either on the arm pad or across the knee, palm down.
  const arm=get('arm'),fore=get('fore')
  const reachOut=.203+Math.max(0,1-arm.parent.scale.x)*.93
  arm.rotation.set(lap?.265:.24,0,s*(lap?.132:reachOut))
  const elbow=lap?1.37-.74*arm.parent.rotation.x:1.407
  fore.rotation.set(elbow,lap?s*.44:s*.033-arm.parent.rotation.y,0,'YXZ')
  fore.quaternion.premultiply(arm.quaternion.clone().invert())
  fore.rotateY(s*(lap?1.31:1.08))
  fore.children.find(m=>m.isMesh).morphTargetInfluences[0]=lap?.13:.28
}

function spectator(group,fabric,parts,index,[id,x,z,size,lean,spread,lap,stagger]){
  const actor=person(id)
  actor.userData.setRange(0)
  actor.scale.setScalar(size)
  actor.position.set(x-.045,.545,z)
  actor.rotation.y=-PI/2
  const hips=actor.getObjectByName('hips'),chest=actor.getObjectByName('chest')
  const head=actor.getObjectByName('head'),face=head.children.find(m=>m.isMesh)
  // The cardigan outfit wears sunglasses on the street. Omit only the
  // metal-tagged frames and lenses, leaving its eyes and morphs intact.
  if(id===6){
    const {attributes,morphAttributes,index}=face.geometry
    const indoors=new T.BufferGeometry()
    indoors.attributes=attributes
    indoors.morphAttributes=morphAttributes
    indoors.setIndex(new T.BufferAttribute(index.array.filter(i=>attributes.surface.getZ(i)<.5),1))
    face.geometry=indoors
  }
  const turn=Math.atan2(z-4.93,9.3-x)
  hips.position.set(0,0,0)
  chest.rotation.set(lean,turn*.14,0)
  for(const s of [-1,1])sit(actor,s,.532+s*stagger,spread,lap===0 || lap===s)
  actor.updateMatrixWorld(true)

  // Freeze the individual joints in room space, baking in the fingers'
  // relaxed curl without touching the street pedestrians' shared meshes.
  actor.traverseVisible(m=>{
    if(!m.isMesh || m===face)return
    const g=m.geometry.clone(),p=g.attributes.position
    if(m.morphTargetInfluences){
      const vertex=new T.Vector3()
      for(let i=0;i<p.count;i++)m.getVertexPosition(i,vertex).toArray(p.array,i*3)
      g.morphAttributes={}
      g.computeVertexNormals()
    }
    g.setAttribute('viewer',new T.BufferAttribute(new Uint8Array(p.count).fill(index),1))
    parts.push(g.applyMatrix4(m.matrixWorld))
  })

  const neck=new T.Group()
  neck.applyMatrix4(chest.matrixWorld)
  neck.add(head)
  group.add(neck)
  face.material=fabric
  face.castShadow=face.receiveShadow=false
  const rest=neck.position.y,elevation=Math.atan2(1.06,Math.hypot(9.3-x,4.93-z))
  return t=>{
    const phase=t*(1.28+.063*id)+id*2.71
    const lift=.0036*sin(phase+.21*sin(phase*.48))
    neck.position.y=rest+lift
    const beat=.108*t+id*1.72
    const glance=smoothstep(cos(beat*PI),.78,.989)
    head.rotation.set(elevation-lean+.014*sin(phase*.81)-.051*glance,
      turn*.86+.036*sin(beat*5.4)+.107*glance*(z>4.93?-1:1),.038*sin(beat*2.3),'YXZ')
    expression(face,id,t,.45)
    return lift
  }
}

export function palomaAudience(root,spill,lightsDown={value:0}){
  const parts=[],breath=new T.Vector4(),group=new T.Group()
  const fabric=material(spill,breath,lightsDown)
  group.name='Paloma audience'
  // Outfit, seat X/Z, height scale, recline, knee spread, hand in lap
  // (0 for both, null for neither), and how far one foot leads the other.
  const watch=[
    [1,3.08,1.80,1.015,.092,.129,-1,.037],
    [2,3.08,7.38,.994,.119,.036,0,-.046],
    [6,4.38,3.16,1,.052,.071,1,.054],
    [3,5.68,7.38,1.026,.076,.153,null,-.029]
  ].map((pose,i)=>spectator(group,fabric,parts,i,pose))
  group.add(new T.Mesh(mergeGeometries(parts),fabric))
  root.add(group)
  function animate(seconds){
    for(let i=0;i<watch.length;i++)breath.setComponent(i,watch[i](seconds))
  }
  animate(0)
  return animate
}
