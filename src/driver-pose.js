import { MathUtils, Quaternion, Vector3, Matrix4 } from 'three'
import { doorFront, hinge } from './car-model.js'

const {clamp,lerp,smoothstep}=MathUtils
const target=new Vector3(), pole=new Vector3(), elbow=new Vector3()
const xAxis=new Vector3(), yAxis=new Vector3(), zAxis=new Vector3()
const basis=new Matrix4(), rotation=new Quaternion(), anklePitch=new Quaternion()
const bendAxis=new Vector3(1,0,0)

// Solve in the upper joint's parent space, so a slope or a nonuniform
// torso scale cannot move the grip off the handle. The elbow bends toward
// its pole, the knee toward the toes. No iterations or per-frame objects.
function twoLinks(upper,lower,a,b,sign,weight){
  target.sub(upper.position)
  const length=clamp(target.length(),Math.abs(a-b)+.001,a+b-.001)
  target.normalize()
  pole.addScaledVector(target,-pole.dot(target)).normalize()
  const c=clamp((a*a+length*length-b*b)/(2*a*length),-1,1)
  const s=Math.sqrt(1-c*c)
  elbow.copy(target).multiplyScalar(c).addScaledVector(pole,s)
  yAxis.copy(elbow).negate()
  zAxis.copy(pole).multiplyScalar(sign*c).addScaledVector(target,-sign*s)
  xAxis.crossVectors(yAxis,zAxis)
  rotation.setFromRotationMatrix(basis.makeBasis(xAxis,yAxis,zAxis))
  upper.quaternion.slerp(rotation,weight)
  const flex=Math.acos(clamp((length*length-a*a-b*b)/(2*a*b),-1,1))
  lower.quaternion.slerp(rotation.setFromAxisAngle(bendAxis,sign*flex),weight)
}

function grip(chest,limb,weight){
  chest.worldToLocal(target)
  pole.set(limb.s*.44,-1,.48)
  twoLinks(limb.arm,limb.fore,-limb.fore.position.y,.337,1,weight)
}

// The same two-link solve holds the passenger at the brass stanchion.
export function holdRail(chest,limbs,worldPoint){
  target.copy(worldPoint)
  grip(chest,limbs.find(l=>l.s===1),1)
}

// Ankle paths in cabin metres. The inboard shoe crosses the sill while
// the other foot still supports the body. Reverse the same tracks to exit.
const inside=[
  [.11,1.384,.09,.883],[.169,1.51,.146,.91],[.225,1.68,.09,.924],
  [.282,1.57,.171,.82],[.344,1.29,.09,.54],[.385,1.123,.283,.265],
  [.426,1.03,.441,-.02],[.516,.641,.439,-.34],[.622,.33,.353,-.543],
  [.736,.232,.364,-.542],[.8,.224,.338,-.589]
]
const outside=[
  [.17,1.384,.09,.697],[.226,1.64,.153,.697],[.277,1.77,.09,.622],
  [.341,1.63,.173,.398],[.41,1.415,.09,.254],[.498,1.361,.09,.215],
  [.571,1.138,.414,-.195],[.661,.787,.454,-.418],[.736,.602,.377,-.534],
  [.8,.576,.338,-.589]
]
function stepOver(hips,leg,track,contact,side){
  const t=contact.progress
  const weight=smoothstep(t,0,.091)*(1-smoothstep(t,.76,.8))
  if(!weight)return
  let i=1
  while(i<track.length-1 && t>track[i][0])i++
  const a=track[i-1],b=track[i],u=smoothstep(t,a[0],b[0])
  target.set(side*lerp(a[1],b[1],u),lerp(a[2],b[2],u),lerp(a[3],b[3],u))
  // Follow the seat across the center console on the passenger side.
  if(side>0)target.x-=.8*contact.cross
  contact.cabin.localToWorld(target)
  if(t<.56)target.y=Math.max(target.y,contact.ground(target.x,target.z)+.095)
  hips.worldToLocal(target)
  pole.set(leg.s*.18,.92,-1)
  twoLinks(leg.thigh,leg.shin,-leg.shin.position.y,-leg.foot.position.y,-1,weight)
  // Cancel the changing knee bend to keep the sole parallel to the sill.
  rotation.copy(leg.thigh.quaternion).multiply(leg.shin.quaternion).invert()
  rotation.multiply(anklePitch.setFromAxisAngle(bendAxis,.32*smoothstep(t,.63,.8)))
  leg.foot.quaternion.slerp(rotation,weight)
}

export function driverPose(hips,chest,limbs,side,contact,wheel){
  const t=contact?.progress??1
  for(const leg of limbs){
    if(contact && t<.8)stepOver(hips,leg,leg.s===side?outside:inside,contact,side)
    if(contact && leg.s!==side){
      // Brace against the dashboard as the hips lower. Carry the hand
      // across the dashboard when entering through the passenger door.
      const brace=smoothstep(t,.31,.454)*(1-smoothstep(t,.672,.798))
      if(brace){
        target.set(side*lerp(.765,.296,smoothstep(t,.435,.71)),
          lerp(1.09,.816,smoothstep(t,.44,.694)),-.264)
        contact.cabin.localToWorld(target)
        grip(chest,leg,brace)
      }
    }
    if(contact && leg.s===side){
      const pull=smoothstep(t,.012,.113)*(1-smoothstep(t,.239,.311))
      if(pull){
        target.set(side*(.961-hinge),.766,.58-doorFront)
        contact.panel.localToWorld(target)
        grip(chest,leg,pull)
      }
      const close=smoothstep(t,side>0?.64:.72,side>0?.757:.858)*
        (1-smoothstep(t,side>0?.809:.921,side>0?.92:1))
      if(close){
        target.set(side*(.734-hinge),.746,-.29-doorFront)
        contact.panel.localToWorld(target)
        grip(chest,leg,close)
      }
    }
    // Regrip for tight turns. The palms slide along the inclined rim
    // instead of following a spoke beyond the driver's range of motion.
    let hold=1
    if(contact && side>0)hold=smoothstep(t,.88,1)
    else if(contact)hold=leg.s===side?smoothstep(t,.934,1):smoothstep(t,.68,.81)
    if(wheel && hold){
      const angle=clamp(wheel.rotation.z,-.69,.69)
      const y=.169*leg.s*Math.sin(angle)+.005
      target.set(.169*leg.s*Math.cos(angle),y*Math.cos(wheel.rotation.x),y*Math.sin(wheel.rotation.x)+.006)
      target.add(wheel.position)
      wheel.parent.localToWorld(target)
      grip(chest,leg,hold)
    }
  }
}
