import {MathUtils} from 'three'

export const southWidth=132
export const southEnd=492
export const southStreets=[-120,-60,0,60,120]
export const southCrossings=[
  [300,'Ridge Street'],[360,'Myrtle Street'],[420,'Juniper Street'],[480,'Reservoir Avenue']
]
export const waterworks={name:'Juniper Waterworks',x:30,z:432,walk:true}
export const southView=[-2,337,Math.PI-.13,.065]
export const pumpHouse={left:16,right:44,front:440,back:463}

// Continue the existing 16% descent at the seam, then ease up into the
// reservoir saddle. The derivative matches on both ends of each transition.
export function southGrade(z){
  const run=z-300
  if(run<60)return 27-.16*run+.00125*run*run
  const dip=run-60
  if(dip<60)return 21.9-.01*dip+.00075*dip*dip
  const rise=run-120
  if(rise<80)return 24+.08*rise-.0005*rise*rise
  return 27.2
}

export function southBlock(x,z){
  if(z>=480)return
  const a=Math.floor(x/60)*60+30,b=Math.floor(z/60)*60+30
  return a===30&&b===450?pumpHouse:
    {left:a-16,right:a+16,front:b-16,back:b+16}
}

export function southPosition(x,z){
  return Math.abs(x)<=300 && (z<=300 || Math.abs(x)<=southWidth && z<=southEnd)
}

export function ridgeWalkers(pedestrian,seed){
  const paths=[[-10.85,314,405,337,1],[70.85,375,466,406,-1],[-70.85,314,405,377,-1],
    [10.85,431,468,452,1],[430.85,-46,45,23,-1,true]]
  paths.forEach(([center,low,high,start,dir,alongX],i)=>{
    const phase=(Math.imul(seed+i,2654435761)>>>0)/4294967296*Math.PI*2
    const side=center+.38*Math.sin(start*.17+phase)
    pedestrian(alongX?start:side,alongX?side:start,dir,!!alongX,{center,low,high,phase})
  })
}
