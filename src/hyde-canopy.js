// Pruned, spreading street trees. Distances from the existing wells, in
// metres. The long leaders grow into the gap between buildings and clear
// the trolley wires before they spread out above the open intersection.
// Each row describes a fork, its elbow, its tip and the size of its sprays.
export const lombard={
  trunk:[[0,0,0],[.06,2.65,-.09],[-.42,5.8,-.78],[-1.28,9.3,-1.4],[-2.8,12.6,-2.5],[-3.6,16.2,-3.9]],
  arms:[
    [2, 2.4,8.1,-1.2, 4.6,11.5,-3,1.58],
    [3, .9,12.1,-4.3, 2,14.1,-6.4,2.25],
    [3, -4.8,10.9,-2.6, -7.1,12.7,-3.6,1.85],
    [4, -5.7,14.2,-6.8, -8.4,15.1,-10.3,1.85],
    [4, -6.1,14.8,-2.9, -10.3,16.5,-2.2,2.25],
    [5, -8,16.3,-6.5, -12.34,17.4,-9.52,1.55],
    [5, -7.2,17.9,-4.7, -10.35,19.4,-5.25,1.76],
    [5, -4.1,18.4,-6, -5.5,20.1,-6.6,2.4],
    [5, -2.2,18.9,-3.5, -.5,20,-2.6,2.05]
  ]
}

export const downhill={
  trunk:[[0,0,0],[-.04,2,.06],[.18,3.52,-.15],[.78,4.8,.21],[.41,6,.5]],
  arms:[
    [2, .13,4.6,2.4, .61,6.42,3.1,1.05],
    [2, .72,4.3,-2, 1.2,5.1,-3.6,1.33],
    [3, 2.1,5.1,.5, 3.4,6.54,1.55,1.28],
    [3, 2.8,5.5,-1.7, 4.3,6,-2.5,1.1],
    [4, .4,6.4,1.5, .16,7.35,2.1,1.29],
    [4, 1,6.7,-1.1, 1.37,7.3,-1.9,1.32]
  ]
}

export const corner={
  trunk:[[0,0,0],[.13,2.3,-.12],[-.4,4,.31],[-1.2,5.1,.38],[-1.5,7.65,1.1]],
  arms:[
    [2, 1.2,5.4,.4, 3.55,6.32,.54,1.57],
    [2, -.52,5.8,2.5, -.25,6.84,3.4,1.51],
    [3, -2.9,6.2,.7, -3.36,7.05,2.86,1.44],
    [4, -2.5,8.7,.35, -3.74,9.9,.71,1.15],
    [4, -5.1,11.3,2.21, -8.14,12.68,4.65,1.68],
    [4, -2.83,11.2,2.29, -5.42,13.88,.5,1.67],
    [4, -1.4,9.3,1.5, -.27,10.2,2.1,1.92],
    [4, .4,8.15,.67, 2.27,9,.93,1.69]
  ]
}

const tint=[0xc2cfc4,0xe8edcf,0xfcffdb]

export function matureTree(form,x,y,z,size,stem,branch){
  const point=(dx,dy,dz)=>[x+dx,y+dy,z+dz]
  const trunk=form.trunk.map(p=>point(...p))
  trunk[0][1]-=.12
  stem([x,y-.18,z],[x,y+.66,z],size*.71,true)
  for(let i=1;i<trunk.length;i++)stem(trunk[i-1],trunk[i],size*(.57-.028*(i-1)))

  // Split the tips into horizontal fans with an open underside and a
  // separate, lighter flush above. Retain the main leaders at every LOD.
  function fan([px,py,pz],r,yaw,phase,v){
    for(let k=0;k<3;k++){
      const spin=yaw+2.4*k
      const length=r*(.77+.18*Math.sin(phase+5*k))
      branch(px+.36*r*Math.sin(spin),py+r*(.33*k-.26),pz+.36*r*Math.cos(spin),
        length,length*.89,length,tint[k],spin,.19+.73*Math.sin(v+spin),.33*Math.cos(phase+spin),k>1)
    }
  }
  for(const [i,u,v,w,a,b,c,r] of form.arms){
    const elbow=point(u,v,w),end=point(a,b,c)
    const angle=Math.atan2(a-u,c-w)
    stem(trunk[i],elbow,r*.145)
    if(v>10){
      // Break up long boughs with a second bend and a side shoot.
      const bend=point(u*.57+a*.43+.38*Math.cos(angle),v*.73+b*.27,w*.57+c*.43-.38*Math.sin(angle))
      stem(elbow,bend,r*.11)
      stem(bend,end,r*.082)
      const shoot=point(u+.61*r*Math.cos(angle),v+.58*r,w-.61*r*Math.sin(angle))
      stem(elbow,shoot,r*.062,true)
      fan(shoot,r*.78,angle+1.6,u,w)
      // Older, hanging foliage fills the inside of the fork. Use a
      // different direction from the high flush to leave shafts of sky.
      fan(bend,r*.74,angle-.97,c,a)
    }else{
      stem(elbow,end,r*.086)
      if(v>7)fan(elbow,r*.69,angle+1.4,c,b)
    }
    for(let j=-1;j<=1;j++){
      const yaw=angle+1.37*j+.26*Math.sin(u+v+j)
      const tip=point(a+.71*r*Math.sin(yaw),b+r*(.42+.38*Math.cos(w+j*3)),c+.71*r*Math.cos(yaw))
      stem(end,tip,.059*r,true)
      fan(tip,r,yaw,a+3*j,v)
    }
  }
}
