import {BufferGeometry,Color,Float32BufferAttribute,Uint16BufferAttribute} from 'three'
import {height} from './street-surface.js'
import {record} from './obstacles.js'

// Follow the two arms of the Bakery corner. Across Juniper, leave the
// entire three-bay entrance open between a pair of larger civic bowls.
export const bakeryBeds=[[22,370.7,.83,0],[10.6,379.5,.73,1]]
export const waterworksBeds=[[19,433.75,1,2],[41,433.75,1,3]]

export function planter(shadows,x,z,r,variant){
  const position=[],normal=[],color=[],uv=[],index=[]
  const tint=new Color(),base=height(x,z)+.15
  const civic=variant>=2
  const enamel=civic?0x236367:0x813e2a
  const sides=8
  function vertex(u,h,v,nx,ny,nz,paint,s=0,t=0){
    position.push(x+u*r,base+h*r,z+v*r)
    const length=Math.hypot(nx,ny,nz)
    normal.push(nx/length,ny/length,nz/length)
    tint.setHex(paint)
    color.push(tint.r,tint.g,tint.b)
    uv.push(t,s*64)
  }

  // The plinth follows the sloping slab while the rim and soil stay
  // level. Alternate the two middle rings to inlay a running wave.
  function ring(radius,h,paint,ny,wave=0,foot=false){
    const first=position.length/3
    for(let i=0;i<sides;i++){
      const a=(i+.5)*2*Math.PI/sides,dx=Math.cos(a),dz=Math.sin(a)
      const u=dx*radius,v=dz*radius
      const rise=foot?(height(x+u*r,z+v*r)+.15-base)/r:0
      vertex(u,h+rise+(i%2?wave:-wave),v,dx,ny,dz,paint)
      const b=first+i,c=first+(i+1)%sides
      if(first)index.push(b-sides,b,c,c,c-sides,b-sides)
    }
  }
  ring(.76,-.03,0x181412,0,0,true)
  ring(.76,.045,0x382d21,.06,0,true)
  ring(.69,.11,0x463829,.24,0,true)
  ring(.84,.29,enamel,-.6,.074)
  ring(.88,.33,0xeaca8d,-.4,.074)
  ring(.92,.38,enamel,-.35,.074)
  ring(1,.57,0xa8835a,.1)
  ring(.87,.61,0xe0bd84,4)
  ring(.83,.53,0x422e1f,1)
  const middle=position.length/3
  vertex(0,.53,0,0,1,0,0x251c13)
  for(let i=0;i<sides;i++)index.push(middle,middle-sides+(i+1)%sides,middle-sides+i)

  // Reuse the two leaf masks already packed in the street trees' atlas.
  // Splay the sage over the lip. Roll each tip relative to its stem so
  // neither the low leaves nor the upright flowers collapse edge-on.
  for(let i=0;i<12;i++){
    const flower=i>=8
    const a=i*2.4+variant*1.31,dx=Math.cos(a),dz=Math.sin(a)
    const k=position.length/3
    const width=flower?.44:.63
    const reach=(flower?.47:.98)+.13*Math.sin(a*3)
    const roll=i%2?1:-1
    const tip=(flower?1.32:1.03)+.08*Math.cos(a*2)
    const leaf=i%2?0x91ac5b:0x578468
    const bloom=civic?0xffc437:0xe66664
    for(const end of [false,true])for(const sign of [-1,1]){
      const turn=roll*sign
      const out=end?reach+.16*turn:.07-.24*turn,side=sign*width
      const h=end?tip+(flower?.06:.2)*turn:.53
      vertex(dx*out-dz*side,h,dz*out+dx*side,dx,end?1:.12,dz,
        end?(flower?bloom:leaf):0x253c21,(flower?576:192)+sign*184,end?10:406)
    }
    index.push(k,k+1,k+2,k+2,k+1,k+3,k,k+2,k+1,k+2,k+3,k+1)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(position,3))
  g.setAttribute('normal',new Float32BufferAttribute(normal,3))
  g.setAttribute('color',new Float32BufferAttribute(color,3))
  g.setAttribute('uv',new Uint16BufferAttribute(uv,2,true))
  g.setIndex(index)
  shadows.foliage(x,base+.55*r,z,r,.76*r,r)
  record(x,z,r,0,base+1.46*r)
  return g
}
