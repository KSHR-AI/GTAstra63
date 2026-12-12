import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Matrix3,Matrix4,Vector3} from 'three'

// Same rings as bareHand, in grip coordinates. +Y points back at the
// wrist, Z runs along the handle. Curl around the actual section of the
// rim, or stop under the shallow handle before reaching the door skin.
function shape(side,wheel){
  const points=[]
  function ring(count,x,y,z,width,depth,angle=0){
    for(let i=0;i<count;i++){
      const u=(i+.5)*2*Math.PI/count,dx=.5*width*Math.cos(u)
      const a=x+dx*side*Math.cos(angle),b=y+dx*side*Math.sin(angle)
      const c=z+.5*depth*Math.sin(u)
      if(wheel){
        const radius=.167+a
        points.push(new Vector3(side*(radius*Math.cos(c/.167)-.167),b,radius*Math.sin(c/.167)))
      }else points.push(new Vector3(side*a,b,c))
    }
  }
  const back=wheel?.038:.033
  ring(12,back,.002,-.004,.031,.075)
  ring(12,back+.002,.014,-.004,.041,.092)
  ring(12,.024,.036,-.005,.049,.086,.38)
  ring(12,.006,.05,-.003,.056,.072)
  // Last two palm rings stay inside the cuff in both poses.
  for(let i=0;i<24;i++)points.push(null)
  for(let i=0;i<4;i++){
    const z=.027-i*.021
    const end=(wheel?-2.21:-1.78)+[.23,.05,0,.13][i]
    for(const [a,d] of [[end,.011],[end+.17,.018],[-1.26,.02],[-.66,.021],[-.12,.023],[.38,.024]]){
      const r=wheel?.033:.026
      ring(7,r*Math.cos(a),r*Math.sin(a),z,d,d,a)
    }
  }
  // Opposed thumb follows the inside of the rim above the spoke.
  ring(9,wheel?-.024:-.009,.027,-.051,.015,.019)
  ring(9,-.012,.034,-.053,.024,.026)
  ring(9,.005,.039,-.05,.029,.03)
  ring(9,.014,.045,-.037,.037,.04)
  ring(9,.01,.054,-.024,.032,.036)
  return points
}

function prepare({fore,s}){
  const mesh=fore.children.find(c=>c.isMesh),rest=mesh.geometry
  const [[start,i0],[end,i1]]=rest.userData.hand
  const bent=rest.clone(),hand=new BufferGeometry()
  for(const name of ['position','normal']){
    const attribute=bent.attributes[name]
    attribute.setUsage(DynamicDrawUsage)
    hand.setAttribute(name,new BufferAttribute(attribute.array.subarray(3*start,3*end),3))
  }
  hand.setIndex(new BufferAttribute(rest.index.array.slice(i0,i1).map(i=>i-start),1))
  return {mesh,rest,bent,hand,start,end,rim:shape(s,true),handle:shape(s,false)}
}

const m=new Matrix4(),frame=new Matrix4(),axes=new Matrix3(),p=new Vector3(),base=new Vector3()

// Map to the current forearm after IK, including any torso stretch. Only
// the rider gets a private vertex buffer. The pedestrian and walking
// meshes stay shared, with no new shader permutations or draw calls.
export function curlHand(limb,object,weight,angle=null,inside=false){
  if(!weight)return
  const {mesh,rest,bent,hand,start,end,rim,handle}=limb.grip??=prepare(limb)
  const wheel=angle!==null
  const shape=wheel?rim:handle
  limb.fore.updateWorldMatrix(true,false)
  object.updateWorldMatrix(true,false)
  m.copy(limb.fore.matrixWorld).invert().multiply(object.matrixWorld)
  if(wheel)m.multiply(frame.makeRotationZ(angle-object.rotation.z)).multiply(frame.makeRotationX(Math.PI/2))
  else if(inside)m.multiply(frame.makeRotationY(Math.PI))
  axes.setFromMatrix4(m)
  const position=bent.attributes.position
  for(let i=start;i<end;i++){
    const target=shape[i-start]
    if(!target)continue
    p.copy(target).applyMatrix3(axes)
    p.y-=.337
    base.fromBufferAttribute(rest.attributes.position,i)
    // Retain the wrist attachment as the palm rolls around the grip.
    const follow=i-start>=36 && i-start<48 ? .45:1
    base.lerp(p,weight*follow)
    position.setXYZ(i,base.x,base.y,base.z)
  }
  hand.computeVertexNormals()
  for(const attribute of [position,bent.attributes.normal]){
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(3*start,3*(end-start))
    attribute.needsUpdate=true
  }
  mesh.geometry=bent
}
