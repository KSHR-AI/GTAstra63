import {
  BufferGeometry, CatmullRomCurve3, Color, DoubleSide, DynamicDrawUsage,
  Float32BufferAttribute, InstancedMesh, MathUtils, Matrix4, MeshStandardMaterial,
  Quaternion, TubeGeometry, Vector3
} from 'three'
import {holdRail} from './driver-pose.js'

const colors=[0xab363a,0x385779,0xe6a432,0x398078,0x464052,0x944870,0xcc7140,0x487197].map(c=>new Color(c))
const up=new Vector3(0,1,0)
const tau=Math.PI*2

// The origin is the centre of the palm. Combine wet fabric, edging,
// stretchers, ferrule and the crooked handle into one instanced draw.
function umbrella(dome){
  const ribs=dome?10:8,radius=dome?.535:.605,rise=dome?.32:.248
  const top=dome?.932:.88
  const positions=[],indices=[],tones=[]
  function vertex(p,light){
    positions.push(p.x,p.y,p.z)
    tones.push(light,light,light)
  }
  function rod(a,b,r,light,n=5){
    const base=positions.length/3
    const axis=b.clone().sub(a).normalize()
    const u=new Vector3().crossVectors(axis,Math.abs(axis.y)>.95?new Vector3(1,0,0):up).normalize()
    const v=new Vector3().crossVectors(axis,u)
    const point=new Vector3()
    for(const p of [a,b])for(let i=0;i<n;i++){
      point.copy(p).addScaledVector(u,r*Math.cos(tau*i/n)).addScaledVector(v,r*Math.sin(tau*i/n))
      vertex(point,light)
    }
    for(let i=0;i<n;i++){
      const j=base+i,k=base+(i+1)%n
      indices.push(j,k,j+n,j+n,k,k+n)
    }
  }
  const fabric=(a,t,sag)=>{
    const distance=radius*t*(1-(dome?.029:.064)*sag*t**3)
    const y=top-rise*(.19*t+.81*t**(dome?2.75:2.04))-.023*sag*t*(1-t)+.017*sag*t**6
    return new Vector3(distance*Math.cos(a),y,distance*Math.sin(a))
  }
  // Independent gores leave a crisp normal break along each sprung rib.
  // Pull the hem inward between tips and give its folded edge two rows.
  const rows=[.012,.25,.46,.64,.79,.9,.958,.979,1]
  const columns=[0,.031,.27,.5,.73,.969,1]
  for(let k=0;k<ribs;k++){
    const angle=tau*k/ribs
    for(const t of rows)for(const u of columns){
      const p=fabric(angle+u*tau/ribs,t,Math.sin(u*Math.PI))
      const seam=u===0||u===1
      if(seam)p.y+=.002
      const hem=t===1?.43:t===.979?1.54:1
      const panel=k%2===0?1:dome?.77:.91
      vertex(p,panel*hem*(seam?.54:1)*(.85+.31*(1-t)))
      if(u && t>rows[0]){
        const i=positions.length/3-1,j=i-columns.length
        indices.push(j-1,j,i,j-1,i,i-1)
      }
    }
    const brace=fabric(angle,.53,0)
    brace.y-=.012
    rod(new Vector3(0,.58,0),brace,.003,.085,4)
    const tip=fabric(angle,1,0)
    const peg=tip.clone().add(new Vector3(.013*Math.cos(angle),-.014,.013*Math.sin(angle)))
    rod(tip,peg,.006,.12,4)
    // Follow the bow of the canopy, with the rib just below its seam.
    let start=new Vector3(0,top-.012,0)
    for(const t of [.25,.53,.79,1]){
      const end=fabric(angle,t,0)
      end.y-=.007
      rod(start,end,.0035,.11,4)
      start=end
    }
  }
  function shaft(y0,y1,r,light){
    rod(new Vector3(0,y0,0),new Vector3(0,y1,0),r,light,8)
  }
  shaft(.05,top+.041,.007,.32)
  shaft(.531,.61,.015,.087)
  shaft(.573,.591,.022,.26)
  shaft(top-.027,top+.018,.021,.155)
  shaft(top+.016,top+.047,.011,.091)
  shaft(.049,.074,.018,.24)
  const hook=new TubeGeometry(new CatmullRomCurve3([
    new Vector3(0,.057,0),new Vector3(0,-.084,0),new Vector3(0,-.121,-.016),
    new Vector3(0,-.125,-.057),new Vector3(0,-.097,-.075),new Vector3(0,-.079,-.075)
  ]),13,.016,6,false)
  const start=positions.length/3,point=new Vector3()
  for(let i=0;i<hook.attributes.position.count;i++)vertex(point.fromBufferAttribute(hook.attributes.position,i),.125)
  for(const i of hook.index.array)indices.push(start+i)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(positions,3))
  g.setAttribute('color',new Float32BufferAttribute(tones,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function grip(obj){
  const chest=obj.getObjectByName('chest'),arm=obj.getObjectByName('arm1'),fore=obj.getObjectByName('fore1')
  const hand=fore.children.find(o=>o.isMesh)
  const freeArm=new Quaternion(),freeFore=new Quaternion(),holding=new Quaternion()
  let curl
  const limbs=[{s:1,arm,fore}]
  return {
    chest,head:obj.getObjectByName('head'),hips:obj.getObjectByName('hips'),
    take(point){
      freeArm.copy(arm.quaternion)
      freeFore.copy(fore.quaternion)
      holdRail(chest,limbs,point)
      holding.copy(fore.quaternion)
      if(hand.morphTargetInfluences){
        curl=hand.morphTargetInfluences[0]
        hand.morphTargetInfluences[0]=.89
      }
    },
    release(){
      // Never overwrite a fresh simulation pose. A frame may also be
      // redrawn without a tick, or the weather may change while paused.
      if(!fore.quaternion.equals(holding))return
      arm.quaternion.copy(freeArm)
      fore.quaternion.copy(freeFore)
      if(hand.morphTargetInfluences && curl!==undefined)hand.morphTargetInfluences[0]=curl
    }
  }
}

export function installUmbrellas(scene,crowd){
  const rigs=new WeakMap(),held=[],batches=[]
  const material=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.39,metalness:.04})
  const matrix=new Matrix4(),rotation=new Quaternion(),turn=new Quaternion()
  const scale=new Vector3(),hand=new Vector3(),axis=new Vector3(),eye=new Vector3()
  function batch(style){
    let mesh=batches[style]
    if(mesh && mesh.instanceMatrix.count>=crowd.length)return mesh
    const geometry=mesh?.geometry??umbrella(style)
    if(mesh){
      mesh.removeFromParent()
      mesh.dispose()
    }
    mesh=new InstancedMesh(geometry,material,Math.max(16,crowd.length*2))
    mesh.name=style?'Dome umbrellas':'Folding umbrellas'
    mesh.userData.wetReflection=true
    mesh.castShadow=mesh.receiveShadow=true
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.count=0
    scene.add(mesh)
    batches[style]=mesh
    return mesh
  }

  function updateUmbrellas(camera,time){
    for(const rig of held)rig.release()
    held.length=0
    for(const mesh of batches)if(mesh){
      mesh.visible=false
      mesh.count=0
    }
    const rain=scene.userData.weather?.rain?.value??0
    if(rain<=.025)return
    camera.getWorldPosition(eye)
    const breeze=Math.sin(time*.83)*.026
    for(let i=0;i<crowd.length;i++){
      const {obj,stun,panic,seated}=crowd[i]
      // Persistent individual thresholds avoid synchronised changes. Some
      // commuters prefer their coats, even in the heaviest rain.
      const threshold=.025+.66*((i*.61803399)%1)
      if(i%7===5 || rain<=threshold || stun || panic || seated || !obj.visible ||
          !obj.userData.setRange || obj.parent!==scene || obj.position.distanceToSquared(eye)>84**2)continue
      let rig=rigs.get(obj)
      if(!rig){
        rig=grip(obj)
        rigs.set(obj,rig)
      }
      if(rig.hips.position.y<.66)continue
      const phase=i*2.39996,timeOffset=time*1.94+phase
      // Keep the shaft forward and to one side of the face. Aim the
      // canopy back over the crown while the arm rides the walking gait.
      // The higher grip and outward lean stagger the rims when two
      // walkers pass. Only the arm and canopy move, never the road route.
      let awayX=0,awayZ=0,passing=0
      for(const other of crowd){
        if(other.obj===obj || !other.obj.visible)continue
        const dx=obj.position.x-other.obj.position.x,dz=obj.position.z-other.obj.position.z
        const r2=dx*dx+dz*dz
        if(r2>1.96)continue
        const lean=1-MathUtils.smoothstep(r2,.55,1.96)
        passing=Math.max(passing,lean)
        awayX+=dx*lean
        awayZ+=dz*lean
      }
      const raise=passing*(i%2?.092:.019)
      rig.chest.localToWorld(hand.set(.208,.406+raise+.014*Math.sin(timeOffset),-.326))
      rig.take(hand)
      held.push(rig)
      rig.head.localToWorld(axis.set(0,.15,0))
      axis.sub(hand)
      const lean=.13/Math.max(1,Math.hypot(awayX,awayZ))
      axis.set(.83*axis.x+breeze+lean*awayX,obj.scale.y,
        .67*axis.z+.019*Math.sin(timeOffset)+lean*awayZ).normalize()
      rotation.setFromUnitVectors(up,axis)
      turn.setFromAxisAngle(up,obj.rotation.y+phase+.052*Math.sin(timeOffset*.8))
      rotation.multiply(turn)
      const width=obj.scale.y*(1+.049*Math.cos(phase))
      scale.set(width,obj.scale.y,width)
      const mesh=batch((i+Math.floor(i/5))%2)
      const slot=mesh.count++
      mesh.setMatrixAt(slot,matrix.compose(hand,rotation,scale))
      mesh.setColorAt(slot,colors[i%colors.length])
    }
    for(const mesh of batches)if(mesh?.count){
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
      mesh.visible=true
    }
  }

  updateUmbrellas.dispose=()=>{
    for(const rig of held)rig.release()
    held.length=0
    for(const mesh of batches)if(mesh){
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.dispose()
    }
    batches.length=0
    material.dispose()
  }
  return updateUmbrellas
}
