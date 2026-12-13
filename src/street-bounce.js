import {width as extent,depth,offset as origin} from './light-grid.js'

// One diffuse bounce from the sunlit sides of the blocks. Two heights
// follow the local street grade. Four 160 × 208 panels fit in a strip
// under the existing sky visibility map, sharing its linear sampler.
const spacing=4,cells=extent/spacing,rows=depth/spacing

// Look up a source in the same solar projection as the distant shadows.
// The third row of the projection is the direction towards the sun.
function sunField(atlas,low){
  const {data,width,height}=atlas.texture.image
  const m=(low?atlas.evening:atlas.matrix).elements
  const row=low?atlas.rows:0
  const h=low?height-row:atlas.rows
  function lit(x,y,z){
    const u=Math.floor(width*(m[0]*x+m[4]*y+m[8]*z+m[12]))
    const v=Math.floor(h*(m[1]*x+m[5]*y+m[9]*z+m[13]))
    if(u<0||v<0||u>=width||v>=h)return 1
    return data[(v+row)*width+u]<x*m[2]+y*m[6]+z*m[10]+1.14?1:0
  }
  return {lit,x:m[2],y:m[6],z:m[10]}
}

// Store the zeroth moment and the signed X/Z moments of the incoming
// light. A normal facing a sunlit block then receives a different return
// to one on the shaded side of the same car. Alpha holds pavement light.
export function bakeReturn(pixels,walls,atlas){
  const grade=(x,z)=>pixels[4*(Math.floor(z+origin)*extent+Math.floor(x+origin))+3]*(72/255)
  const count=cells*rows
  const heights=new Float32Array(count),roof=new Float32Array(count)
  const center=i=>(i+.5)*spacing-origin
  const cell=x=>Math.floor((x+origin)/spacing)
  for(let j=0;j<rows;j++)for(let i=0;i<cells;i++)
    heights[j*cells+i]=grade(center(i),center(j))
  for(const {min,max} of walls){
    for(let j=cell(min.z);j<=cell(max.z);j++)for(let i=cell(min.x);i<=cell(max.x);i++){
      if(i<0||j<0||i>=cells||j>=rows)continue
      if(center(i)<min.x||center(i)>max.x||center(j)<min.z||center(j)>max.z)continue
      const index=j*cells+i
      roof[index]=Math.max(roof[index],max.y)
    }
  }

  const layers=new Float32Array(2*count*3)
  function patch(x,y,z,nx,nz,area,power){
    const col=cell(x),row=cell(z)
    for(let j=Math.max(row-7,0);j<=Math.min(row+7,rows-1);j++){
      const dz=z-center(j)
      for(let i=Math.max(col-7,0);i<=Math.min(col+7,cells-1);i++){
        const dx=x-center(i),front=-nx*dx-nz*dz
        if(front<=0)continue
        const d2=dx*dx+dz*dz
        if(d2>=784)continue
        const falloff=1-d2/784
        const energy=power*front*area*falloff*falloff/Math.PI
        const index=j*cells+i
        // Avoid light crossing buildings or entering the block behind
        // its own sunlit face. Leave the thin window and bay trim out.
        const mid=cell(z-dz*.5)*cells+cell(x-dx*.5)
        const obstruction=roof[mid]
        for(let layer=0;layer<2;layer++){
          const receiver=heights[index]+(layer?9:1.15)
          if(roof[index]>receiver||obstruction>(receiver+y)*.5)continue
          const dy=y-receiver,r2=d2+dy*dy
          const inverse=1/Math.sqrt(r2+.25)
          // Bound the solid angle near a broad source. The estimate
          // tends to area*cos(theta)/r² in the far field.
          const flux=energy*inverse/(r2+area*.34)
          const k=3*(layer*count+index)
          layers[k]+=flux
          layers[k+1]+=flux*dx*inverse
          layers[k+2]+=flux*dz*inverse
        }
      }
    }
  }

  for(let bank=0;bank<2;bank++){
    const sun=sunField(atlas,bank===1 && atlas.rows<atlas.texture.image.height)
    layers.fill(0)
    for(const {min,max} of walls){
      for(let side=0;side<2;side++){
        const nx=side?Math.sign(sun.x):0,nz=side?0:Math.sign(sun.z)
        const cosine=nx*sun.x+nz*sun.z
        if(cosine<=.01)continue
        const x=side?(nx>0?max.x:min.x):(min.x+max.x)*.5
        const z=side?(min.z+max.z)*.5:(nz>0?max.z:min.z)
        if(x< -origin||x>=extent-origin||z< -origin||z>=depth-origin)continue
        const wide=side?max.z-min.z:max.x-min.x
        const bottom=Math.max(min.y,grade(x,z))
        const rise=Math.min(24,max.y-bottom)
        if(rise<=0)continue
        // Two diffuse patches per wall. Check three points across each
        // patch for partial exposure from the next block's shadow.
        for(const dy of [.25,.75]){
          const y=bottom+rise*dy
          const u=x+nx*.45,v=z+nz*.45,a=nz*wide*.33,b=nx*wide*.33
          const light=sun.lit(u,y,v)+sun.lit(u+a,y,v+b)+sun.lit(u-a,y,v-b)
          if(light>0)patch(x,y,z,nx,nz,wide*rise*.5,cosine*light/3)
        }
      }
    }
    for(let j=0;j<rows;j++)for(let i=0;i<cells;i++){
      const index=j*cells+i,x=center(i),z=center(j),y=heights[index]
      // The upward-facing pavement is a much darker, broader source.
      const floor=roof[index]>y?0:(sun.lit(x,y,z)*2+sun.lit(x+2,y,z)+
        sun.lit(x-2,y,z)+sun.lit(x,y,z-2)+sun.lit(x,y,z+2))*sun.y/6
      for(let layer=0;layer<2;layer++){
        const pos=4*((j+depth)*extent+i+(bank*2+layer)*cells)
        const k=3*(layer*count+index)
        pixels[pos]=Math.round(255*Math.min(1,layers[k]))
        pixels[pos+1]=128+Math.round(127*Math.max(-1,Math.min(1,layers[k+1])))
        pixels[pos+2]=128+Math.round(127*Math.max(-1,Math.min(1,layers[k+2])))
        pixels[pos+3]=Math.round(255*floor)
      }
    }
  }
}

// For a moving light retain four wall contributions instead of baking a
// specific illumination. RG faces +X/+Z, BA faces -X/-Z. Each channel
// estimates how much of the view the nearest wall fills at street level.
export function wallReturn(walls,mask){
  const width=mask.width/spacing,height=mask.height/spacing
  const data=new Uint8Array(4*width*height)
  const radius=24
  for(const {min,max} of walls){
    const left=Math.max(0,Math.floor((min.x+origin-radius)/spacing))
    const right=Math.min(cells,Math.ceil((max.x+origin+radius)/spacing))
    const bottom=Math.max(0,Math.floor((min.z+origin-radius)/spacing))
    const top=Math.min(rows,Math.ceil((max.z+origin+radius)/spacing))
    const frontage=Math.max(max.x-min.x,max.z-min.z)
    for(let j=bottom;j<top;j++){
      const z=(j+.5)*spacing-origin
      const dz=z-Math.max(min.z,Math.min(max.z,z))
      for(let i=left;i<right;i++){
        const x=(i+.5)*spacing-origin
        const dx=x-Math.max(min.x,Math.min(max.x,x))
        const r2=dx*dx+dz*dz
        if(r2===0||r2>=radius*radius)continue
        const index=(z+origin)*extent+x+origin
        const rise=max.y-mask.data[4*index+3]*(72/255)
        if(rise<=0)continue
        const span=frontage/(frontage+1.52*Math.sqrt(r2))
        const flux=210*span*rise*rise/(rise*rise+8+r2)*(1-r2/(radius*radius))
        const offset=4*(j*width+i)
        const a=offset+(dx>0?0:2),b=offset+(dz>0?1:3)
        data[a]=Math.max(data[a],Math.round(flux*dx*dx/r2))
        data[b]=Math.max(data[b],Math.round(flux*dz*dz/r2))
      }
    }
  }
  return {width,height,data}
}
