import {Vector3} from 'three'
import {axle,radius,track} from './car-model.js'

// Capture the actual rig after the simulation freezes. In particular the
// driver's head follows the cabin springs and the hub follows the road.
export function photoShots(player,ride,door){
  const face=player.getObjectByName('head').localToWorld(new Vector3(0,.157,-.048))
  const height=player.userData.flight?.height??0
  if(!ride)return [
    {name:'Portrait',yaw:.24,pitch:.026,scale:.53,point:face,sharp:.135},
    {name:'Full length',yaw:-.49,pitch:-.061,scale:2.95,up:-.54},
    {name:'Street',yaw:Math.PI-.39,pitch:.072,scale:4.52,up:-.28},
    {name:'Stride',yaw:-1.34,pitch:-.058,scale:3.32,up:-.58-height*.37},
    {name:'Overhead',yaw:Math.PI-.47,pitch:.96,scale:3.12,up:-.83-height*.42}
  ]
  const hub=ride.obj.localToWorld(new Vector3(-track,radius+ride.obj.userData.wheelHeights[0],-axle))
  const wheel={name:'Front wheel',yaw:-1.13,pitch:-.021,scale:.495,point:hub,sharp:.39}
  const rear=ride.variant===3?
    {name:'Rear',yaw:-Math.PI+.71,pitch:.048,scale:.94}:
    {name:'Rear',yaw:Math.PI-.77,pitch:-.036,scale:.95}
  if(door)return [
    {name:'Door',yaw:door*1.88,pitch:.056,scale:.86,up:.12},wheel,rear
  ]
  const back=ride.obj.localToWorld(new Vector3(-track,radius+ride.obj.userData.wheelHeights[2],axle))
  const views=[wheel,{name:'Driver',yaw:-1.22,pitch:.04,scale:.323,point:face,sharp:.28},rear,
    {name:'Rear wheel',yaw:-1.17,pitch:.018,scale:.62,point:back,sharp:.46},
    {name:'Front',yaw:-.64,pitch:.073+Math.max(-.16,Math.min(.16,ride.obj.rotation.x*.48)),scale:1.02,up:-.05}]
  if(ride.variant===3)views.push({name:'Open top',yaw:-1.98,pitch:.79,scale:1.06,up:.06})
  return views
}
