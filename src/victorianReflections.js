import * as T from 'three'

// Bake the four street elevations once from the actual placed shell triangles.
// The shader intersects reflected rays with those planes, so the opposite
// roofline moves with the viewer and with the height of each window. This
// avoids a recursive render of the district and any per-frame readbacks.
const width=768, row=128, height=4*row
export function streetElevations(batches,sun) {
  const bytes=new Uint8Array(width*height*4)
  const depth=new Float32Array(width*height).fill(Infinity)
  const maps=new Map()
  function sampleMap(map) {
    if(maps.has(map)) return maps.get(map)
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=128
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(map.image,0,0,128,128)
    const sample=ctx.getImageData(0,0,128,128).data
    maps.set(map,sample)
    return sample
  }

  const normal=new T.Vector3(),tint=[new T.Color(),new T.Color(),new T.Color()]
  const points=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
  // +X, -X, +Z and -Z, viewed outward from Hyde and Lombard. Match the
  // 120 by 32 metre coverage of each strip in the reflection shader.
  function draw(geometry,map,matrix,strip) {
    const {position,uv,color:tints,normal:normals}=geometry.attributes
    const indices=geometry.index.array
    const side=strip<2,sign=strip%2===0?1:-1
    const texels=sampleMap(map)
    for(let k=0;k<indices.length;k+=3) {
      const start=indices[k]
      normal.fromBufferAttribute(normals,start).transformDirection(matrix)
      if((side?normal.x:normal.z)*sign>=-.001) continue
      for(let j=0;j<3;j++) {
        const id=indices[k+j],p=points[j].fromBufferAttribute(position,id).applyMatrix4(matrix)
        const x=p.x,z=p.z-60
        p.x=((side?z:x)/120+.5)*width
        p.y=((p.y-36)/32+strip)*row
        p.z=(side?x:z)*sign
      }
      const [a,b,c]=points
      const x1=b.x-a.x,y1=b.y-a.y,x2=c.x-a.x,y2=c.y-a.y
      const det=x1*y2-y1*x2
      if(Math.abs(det)<.02) continue
      const left=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x)))
      const right=Math.min(width,Math.ceil(Math.max(a.x,b.x,c.x)))
      const bottom=Math.max(row*strip,Math.floor(Math.min(a.y,b.y,c.y)))
      const top=Math.min(row*(strip+1),Math.ceil(Math.max(a.y,b.y,c.y)))
      // Interpolate the real atlas address on the projected triangle.
      // Sampling the centroid alone would turn an entire row of siding
      // into two solid patches separated by a diagonal.
      const u=uv.getX(start)*128,v=(1-uv.getY(start))*128
      const du=uv.getX(indices[k+1])*128-u,dv=(1-uv.getY(indices[k+1]))*128-v
      const eu=uv.getX(indices[k+2])*128-u,ev=(1-uv.getY(indices[k+2]))*128-v
      // Keep the falloff beneath sills and crowns in the reflected image.
      // Compute three tints per face so the inner loop only has to blend
      // them with the same weights as depth and the texture coordinates.
      const light=.32+Math.max(0,normal.dot(sun))
      for(let j=0;j<3;j++)tint[j].fromBufferAttribute(tints,indices[k+j]).multiplyScalar(light).convertLinearToSRGB()
      for(let y=bottom;y<top;y++) for(let x=left;x<right;x++) {
        const tx=x+.5-a.x,ty=y+.5-a.y
        const s=(tx*y2-ty*x2)/det,t=(ty*x1-tx*y1)/det
        if(s<0||t<0||s+t>1) continue
        const z=a.z+(b.z-a.z)*s+(c.z-a.z)*t
        const i=y*width+x
        if(depth[i]<=z) continue
        const col=Math.min(127,Math.floor(u+du*s+eu*t))
        const line=Math.min(127,Math.floor(v+dv*s+ev*t))
        const sample=4*(col+128*line)
        depth[i]=z
        const r=1-s-t
        bytes[i*4]=Math.min(255,(tint[0].r*r+tint[1].r*s+tint[2].r*t)*texels[sample])
        bytes[i*4+1]=Math.min(255,(tint[0].g*r+tint[1].g*s+tint[2].g*t)*texels[sample+1])
        bytes[i*4+2]=Math.min(255,(tint[0].b*r+tint[1].b*s+tint[2].b*t)*texels[sample+2])
        bytes[i*4+3]=255
      }
    }
  }
  for(const {group,items} of batches) for(const matrix of items) {
    const x=matrix.elements[12],z=matrix.elements[14]-60
    if(Math.max(Math.abs(x),Math.abs(z))>64)continue
    if(Math.abs(Math.abs(x)-19.6)<.1)draw(group.geometry,group.material.map,matrix,x>0?0:1)
    if(Math.abs(Math.abs(z)-19.6)<.1)draw(group.geometry,group.material.map,matrix,z>0?2:3)
  }
  const map=new T.DataTexture(bytes,width,height)
  map.colorSpace=T.SRGBColorSpace
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}
