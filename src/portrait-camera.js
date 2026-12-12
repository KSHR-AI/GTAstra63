import {MathUtils,Vector3} from 'three'

const {clamp,radToDeg}=MathUtils
const clearance=.18

// The subject faces local -Z. Orbit and pan live entirely in the camera,
// independent of the walker, vehicle suspension and chase-camera integrator.
export function portraitCamera(camera){
  const subject=new Vector3(),target=new Vector3(),eye=new Vector3()
  let saved,ground,blocked,radius,heading,vehicle,frame
  let yaw,pitch,right,up,scale,shot

  // Test the whole sightline, including the end, with overlapping probes.
  // The base allows the camera to pass above a low bench or hydrant.
  function clear(a,b){
    const n=Math.ceil(a.distanceTo(b)/.11)
    for(let i=1;i<=n;i++){
      const t=i/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=a.y+(b.y-a.y)*t
      if(y<ground(x,z)+.07 || blocked(x,z,y-.08))return false
    }
    return true
  }

  function place(angle,offset,distance){
    const s=Math.sin(angle),c=Math.cos(angle)
    target.set(subject.x-c*offset,subject.y+up,subject.z-s*offset)
    target.y=Math.max(target.y,ground(target.x,target.z)+clearance)
    if((offset||up)&&!clear(subject,target))return false

    // Constrain elevation on the sphere. Recheck the ground as climbing
    // the orbit changes where the lens sits on a sloping street.
    const limit=vehicle ? 1.18 : Math.min(1.18,Math.acos(Math.min(1,.37/distance)))
    let elevation=clamp(pitch,-limit,limit)
    for(let i=0;i<12;i++){
      const horizontal=distance*Math.cos(elevation)
      eye.set(target.x+s*horizontal,target.y+distance*Math.sin(elevation),target.z-c*horizontal)
      const floor=ground(eye.x,eye.z)+clearance
      const height=clamp(eye.y,floor,subject.y+6)
      if(Math.abs(height-eye.y)<1e-5){
        return clear(target,eye)&&((!offset&&!up)||clear(subject,eye))
      }
      const rise=(height-target.y)/distance
      if(Math.abs(rise)>.95)return false
      elevation=Math.asin(rise)
    }
    return false
  }

  function clearAngle(offset,distance){
    for(let i=1;i<=24;i++)for(const sign of [-1,1]){
      const angle=yaw+sign*i*Math.PI/24
      if(place(angle,offset,distance))return angle
    }
  }

  function compose(){
    if(!saved)return
    const aspect=camera.aspect
    // Leave room for hair and shoulders, or the bumpers in a three-quarter
    // view. A narrow viewport needs extra height to retain the same width.
    const height=scale*(vehicle?Math.max(3.25,6.82/aspect):Math.max(.92,.76/aspect))
    const opening=vehicle ? 7.25*Math.max(1,.7/aspect) : 2.25
    const desired=clamp(opening*scale,radius,vehicle?18:11)
    let distance=desired,angle=yaw,offset=right,limited=false
    if(!place(angle,offset,distance)){
      limited=true
      // Whole-body shots need enough room for the requested framing
      // even with the widest lens. Try another bearing before cropping
      // a runner to their jacket as a cable car moves past.
      let nearest=radius
      if(shot&&!vehicle&&!shot.point){
        const minimum=Math.min(desired,Math.max(radius,height/(2*Math.tan(Math.PI*33/180))))
        const bearing=place(angle,offset,minimum)?angle:clearAngle(offset,minimum)
        if(bearing!==undefined){
          angle=bearing
          nearest=minimum
        }
      }
      // Don't squeeze the camera inside the subject. Relinquish pan before
      // looking for another clear bearing around a close wall or cable car.
      if(nearest===radius&&!place(angle,offset,radius)){
        if(offset&&place(angle,0,radius)){
          let lo=0,hi=1
          for(let i=0;i<8;i++){
            const t=(lo+hi)/2
            if(place(angle,right*t,radius))lo=t
            else hi=t
          }
          offset=right*lo
        }else{
          offset=0
          angle=clearAngle(offset,radius)
          // Leave the last safe camera in place if an enclosed subject
          // has no valid exterior shot, keeping HUD measurements available.
          if(angle===undefined){
            const d=camera.position.distanceTo(subject)
            const h=2*d*Math.tan(camera.getEffectiveFOV()*Math.PI/360)
            frame={distance:d,height:h,width:h*aspect,focalLength:Math.round(camera.getFocalLength()*camera.zoom),
              yaw,pitch,right:0,up:0,...frame,shot:shot?.name,blocked:true}
            return frame
          }
        }
      }
      let lo=nearest,hi=desired
      for(let i=0;i<9;i++){
        const d=(lo+hi)/2
        if(place(angle,offset,d))lo=d
        else hi=d
      }
      distance=lo
      place(angle,offset,distance)
    }
    camera.position.copy(eye)
    camera.lookAt(target)
    camera.zoom=1
    // Shorten the focal length when a wall pushes the lens forward, to
    // retain the requested framing without extreme wide-angle distortion.
    camera.fov=clamp(radToDeg(2*Math.atan(height/(2*distance))),10,66)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const visible=2*Math.tan(camera.fov*Math.PI/360)*distance
    frame={distance,focalLength:Math.round(camera.getFocalLength()),blocked:limited,
      yaw:angle,pitch:Math.asin((eye.y-target.y)/distance),right:offset,up:target.y-subject.y,
      width:visible*aspect,height:visible}
    if(shot){
      frame.shot=shot.name
      if(shot.point){
        // Optical depth is measured along the camera axis, even after
        // an orbit, a shift of the lens or a wall forcing the eye closer.
        frame.focus=-shot.point.clone().applyMatrix4(camera.matrixWorldInverse).z
        frame.sharp=shot.sharp
      }
    }
    return frame
  }

  function start(anchor,minimum,terrain,obstacle,facing=0){
    saved??={position:camera.position.clone(),quaternion:camera.quaternion.clone(),
      fov:camera.fov,zoom:camera.zoom}
    subject.copy(anchor)
    frame=null
    radius=minimum
    vehicle=radius>1
    ground=terrain
    blocked=obstacle
    heading=facing
    return reset()
  }
  function frameShot(next){
    shot=next
    yaw=heading+(shot?.yaw??(vehicle ? -.74 : .51))
    pitch=shot?.pitch??(vehicle ? .16 : .02)
    scale=shot?.scale??1
    right=0
    up=shot?.up??0
    if(shot?.point){
      // Keep collision probes and the minimum orbit radius centred on the
      // whole subject. Pan the optical axis through the selected point.
      const {x,y,z}=shot.point.clone().sub(subject)
      const s=Math.sin(yaw),c=Math.cos(yaw)
      right=-x*c-z*s
      up=y-(x*s-z*c)*Math.tan(pitch)
    }
    return compose()
  }
  const reset=()=>frameShot(null)
  function orbit(dx,dy){
    yaw-=dx
    pitch=clamp(pitch+dy,-.92,1.18)
    return compose()
  }
  function move(x,y){
    right=clamp(right+x,-1,1)
    up=clamp(up+y,-1.25,1.25)
    return compose()
  }
  function zoom(steps){
    scale=clamp(scale*Math.exp(-.14*steps),vehicle ? .24 : .16,vehicle?3:5)
    return compose()
  }
  function end(){
    if(!saved)return
    camera.position.copy(saved.position)
    camera.quaternion.copy(saved.quaternion)
    camera.fov=saved.fov
    camera.zoom=saved.zoom
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    saved=frame=ground=blocked=shot=null
  }
  return {start,orbit,move,zoom,reset,frameShot,end,get frame(){return frame}}
}
