import {updateGripNormals} from './grip-normals.js'
import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Matrix3,Matrix4,Vector3} from 'three'
import {fingerCount,fingerSides,palmSides,roundHandRows,thumbSides} from './hand-profile.js'

// Same rings as heroHand, in grip coordinates. +Y points back at the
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
  ring(palmSides,back,.002,-.004,.031,.075)
  ring(palmSides,back+.002,.014,-.004,.041,.092)
  ring(palmSides,.024,.036,-.005,.049,.086,.38)
  ring(palmSides,.006,.05,-.003,.056,.072)
  // Last two palm rings stay inside the cuff in both poses.
  for(let i=0;i<2*palmSides;i++)points.push(null)
  for(let i=0;i<fingerCount;i++){
    const z=.027-i*.021
    const end=(wheel?-2.21:-1.78)+[.26,.05,0,.14][i]
    const r=wheel?.033:.026
    // A small tip, a fuller finger pad, and a wider base at the knuckle.
    // Each section turns with the curl around the rim or the handle.
    for(const [a,w,d,offset] of roundHandRows([
      [end,.004,.006,-.002],[end+.15,.018,.017,-.001],
      [-1.26,.02,.02,0],[-.66,.021,.021,0],[-.12,.023,.022,0],[.38,.024,.023,0]
    ])){
      ring(fingerSides,r*Math.cos(a),r*Math.sin(a),z+offset,w,d,a)
    }
  }
  // The thumb pad bears down from the inside of the rim. Taper the tip
  // and bend the base across the palm through the web of the thumb.
  for(const [x,y,z,w,d,a] of roundHandRows([
    [wheel?-.027:-.013,wheel?.017:.024,-.049,.004,.006,.57],
    [wheel?-.019:-.007,wheel?.020:.029,-.053,.020,.022,.50],
    [-.008,wheel?.024:.035,-.052,.024,.028,.38],[.010,wheel?.039:.046,-.039,.032,.036,.21],
    [.014,.053,-.024,.035,.036,.08]
  ]))ring(thumbSides,x,y,z,w,d,a)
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

const m=new Matrix4(),frame=new Matrix4(),axes=new Matrix3(),p=new Vector3(),base=new Vector3(),origin=new Vector3()

// Map to the current forearm after IK, including any torso stretch. Only
// the rider gets a private vertex buffer. The pedestrian and walking
// meshes stay shared, with no new shader permutations or draw calls.
export function curlHand(limb,object,weight,angle=null,inside=false,wristOffset=0){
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
  // Transfer the wrist offset once. It shifts the cuff, while the
  // curled fingers stay in the same position relative to the grip.
  origin.set(wheel?0:-limb.s*wristOffset,wheel?-wristOffset:0,0).applyMatrix3(axes)
  origin.y-=.337
  const position=bent.attributes.position
  for(let i=start;i<end;i++){
    const target=shape[i-start]
    if(!target)continue
    p.copy(target).applyMatrix3(axes).add(origin)
    base.fromBufferAttribute(rest.attributes.position,i)
    // Retain the wrist attachment as the palm rolls around the grip.
    const follow=i-start>=3*palmSides && i-start<4*palmSides ? .45:1
    base.lerp(p,weight*follow)
    position.setXYZ(i,base.x,base.y,base.z)
  }
  updateGripNormals(hand)
  for(const attribute of [position,bent.attributes.normal]){
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(3*start,3*(end-start))
    attribute.needsUpdate=true
  }
  mesh.geometry=bent
}
