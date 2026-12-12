import {Vector3} from 'three'
import {axle,radius,track} from './car-model.js'

// Capture the actual rig after the simulation freezes. In particular the
// driver's head follows the cabin springs and the hub follows the road.
export function photoShots(player,ride,door){
  const face=player.getObjectByName('head').localToWorld(new Vector3(0,.157,-.048))
  if(!ride)return [
    {name:'Portrait',yaw:.24,pitch:.026,scale:.53,point:face,sharp:.135},
    {name:'Full length',yaw:-.49,pitch:-.061,scale:2.95,up:-.54},
    {name:'Street',yaw:Math.PI-.39,pitch:.072,scale:4.52,up:-.28}
  ]
  const hub=ride.obj.localToWorld(new Vector3(-track,radius+ride.obj.userData.wheelHeights[0],-axle))
  const wheel={name:'Front wheel',yaw:-1.13,pitch:-.021,scale:.495,point:hub,sharp:.39}
  const rear={name:'Rear',yaw:Math.PI-.77,pitch:-.036,scale:.95}
  if(door)return [
    {name:'Door',yaw:door*1.88,pitch:.056,scale:.86,up:.12},wheel,rear
  ]
  return [wheel,{name:'Driver',yaw:-1.22,pitch:.04,scale:.323,point:face,sharp:.28},rear]
}
