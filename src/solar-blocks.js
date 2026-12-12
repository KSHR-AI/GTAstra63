import {depth,offset,lightUV} from './light-grid.js'

// The moving shadow camera still covers the first block. Farther out,
// march through a two-metre roof field in the sky texture's first mip.
// RG stores height in half metres and occupancy. Bilinear filtering thus
// gives a coverage-weighted roof height at the edge of each building.
// BA widens the footprints for the more widely spaced, distant probes.
export function solarBlocks(walls,mask){
  const width=mask.width/2,height=mask.height/2
  const data=new Uint8Array(4*width*height)
  function cover(k,roof,area){
    const coverage=Math.round(area*255)
    if(coverage<data[k+1])return
    const elevation=Math.round(roof*area)
    data[k]=coverage===data[k+1]?Math.max(data[k],elevation):elevation
    data[k+1]=coverage
  }
  for(const {min,max} of walls){
    const roof=Math.min(255,Math.max(0,2*max.y))
    const left=Math.max(0,Math.floor((min.x+offset-2)/2))
    const right=Math.min(width,Math.ceil((max.x+offset+2)/2))
    const bottom=Math.max(0,Math.floor((min.z+offset-2)/2))
    const top=Math.min(depth/2,Math.ceil((max.z+offset+2)/2))
    for(let j=bottom;j<top;j++){
      const z=2*j-offset
      const dz=Math.min(z+2,max.z)-Math.max(z,min.z)
      for(let i=left;i<right;i++){
        const x=2*i-offset,k=4*(j*width+i)
        const dx=Math.min(x+2,max.x)-Math.max(x,min.x)
        if(dx>0&&dz>0)cover(k,roof,dx*dz*.25)
        cover(k+2,roof,Math.min(2,dx+2)*Math.min(2,dz+2)*.25)
      }
    }
  }
  return {width,height,data}
}

export const solarShadow=`
${lightUV}
float blockSun(vec3 surface){
  // Bias off the receiving facade. Unit-distance steps keep more samples
  // close to the wall at noon and stretch along the street at low angles.
  vec2 origin=districtPoint.xz+1.16*surface.xz;
  float shade=0.;
  float travel=1.7;
  for(int probe=0;probe<13;probe++){
    float stride=3.9+1.1*float(probe);
    float y=districtPoint.y+.48+lightBearing.y*(travel-.35*stride);
    if(y>127.5||shade>=.64)break;
    vec2 uv=lightGridUV(origin+lightBearing.xz*travel);
    vec4 block=textureLod(skyMask,uv*vec2(1.,.8),1.);
    vec2 roof=mix(block.rg,block.ba,smoothstep(26.,89.,travel));
    float over=roof.x*127.5-roof.y*y;
    float softness=1.2+.035*travel+lightBearing.y*stride;
    shade=max(shade,clamp(.5*roof.y+over/softness,0.,roof.y));
    travel+=stride;
  }
  return 1.-.88*smoothstep(.08,.64,shade);
}
`
