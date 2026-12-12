// The grip is an indexed view of packed Float32 positions and normals.
// Keep the same face order, area weighting and per-add Float32 rounding as
// BufferGeometry.computeVertexNormals, without going through attribute
// accessors for each corner of each finger on every driving tick.
export function updateGripNormals(hand){
  const indices=hand.index.array
  const p=hand.attributes.position.array,n=hand.attributes.normal.array
  n.fill(0)
  for(let i=0;i<indices.length;i+=3){
    const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2]
    const cx=p[c]-p[b],cy=p[c+1]-p[b+1],cz=p[c+2]-p[b+2]
    const ax=p[a]-p[b],ay=p[a+1]-p[b+1],az=p[a+2]-p[b+2]
    const x=cy*az-cz*ay,y=cz*ax-cx*az,z=cx*ay-cy*ax
    n[a]+=x;n[a+1]+=y;n[a+2]+=z
    n[b]+=x;n[b+1]+=y;n[b+2]+=z
    n[c]+=x;n[c+1]+=y;n[c+2]+=z
  }
  for(let i=0;i<n.length;i+=3){
    const x=n[i],y=n[i+1],z=n[i+2]
    const scale=1/(Math.sqrt(x*x+y*y+z*z)||1)
    n[i]=x*scale;n[i+1]=y*scale;n[i+2]=z*scale
  }
  hand.attributes.normal.needsUpdate=true
}
