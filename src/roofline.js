import * as T from 'three'
import {houses} from './victorians.js'
import {skyline} from './skyline.js'

// Six small mipmapped finishes in linear light. The stair enclosure has
// a weathered metal access panel on one face and louvers on its returns.
function finishes(){
  const pixels=new Uint8Array(128*192*4)
  for(let i=0;i<128*192;i++){
    const x=i%64,y=(i>>7)%64,pattern=((i>>6)&1)+2*(i>>13)
    const inset=x>4&&x<59&&y>5&&y<58
    const stain=(37*x%41)*.52+(i*67%35)*.68
    let value=x%16===0?135:x%16===1?255:222
    if(pattern===1)value=y%5===0||(x+(Math.floor(y/5)%2)*6)%13===0?152:238
    if(pattern===2&&inset)value=y%5===0?207:y%5===1?125:64
    if(pattern===3&&inset)value=x%14<2||y%27<2?178:57+y
    if(pattern>=4){
      value=y%6===0?153:y%6===1?244:216
      if(pattern===4&&x>=16&&x<46&&y<55){
        value=x<19||x>42||y>=52?91:138
        if(y>29&&y<46&&x>22&&x<39)value=y%2?54:84
        if(y===25&&x>36&&x<42)value=244
      }else if(pattern===5&&Math.abs(x-32)<17&&Math.abs(y-39)<10){
        value=y%3===0?164:63
      }
      value*=.65+.35*Math.min(1,(64-y)/9)
    }
    const light=Math.max(0,value-stain)
    pixels.set([light,light,light,255],4*i)
  }
  const map=new T.DataTexture(pixels,128,192)
  map.name='Roof finishes'
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// Equipment sits on the existing roof planes in plot coordinates. Seed the
// layout from the street address, independently of facade and door selection.
export function roofline(sets){
  const position=[],color=[],uv=[],indices=[]
  const paint=new T.Color()
  let m,base
  function part(x,z,y,w,d,h,tint,pattern=0,taper=1){
    paint.set(tint).multiplyScalar(255)
    const bottom=base+y
    const ring=(s,v)=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([u,t])=>{
      const a=x+u*w*.5*s,b=z+t*d*.5*s
      return [m[12]+a*m[0]+b*m[8],m[13]+m[5]*v,m[14]+a*m[2]+b*m[10]]
    })
    const low=ring(1,bottom),high=ring(taper,bottom+h)
    function face(a,b,c,d,tile,shade){
      const first=position.length/3
      position.push(...a,...b,...c,...d)
      // Two texels of padding per edge, packed as normalized ushort UVs.
      const du=65535/128,dv=65535/192
      const u=((tile%2)*64+2)*du,v=((tile>>1)*64+2)*dv
      uv.push(u,v,u+60*du,v,u+60*du,v+60*dv,u,v+60*dv)
      for(const k of [shade,shade,1,1])color.push(Math.round(paint.r*k),Math.round(paint.g*k),Math.round(paint.b*k))
      indices.push(first,first+1,first+2,first,first+2,first+3)
    }
    for(let j=0;j<4;j++){
      const k=(j+1)%4
      face(low[j],low[k],high[k],high[j],pattern===4&&j!==0?5:pattern,.47)
    }
    face(...high,0,.9)
  }
  const zinc=0x6e7b7c,iron=0x383d46
  for(const {index,items,downtown,shop,wharf,corner,roof} of sets){
    if(wharf||corner)continue
    const style=downtown&&skyline[index],kind=style?.roof
    if(kind==='deco')continue
    const house=!shop&&!downtown&&houses[index]
    base=house?1.12+3*house.rise+.351:roof+.425
    for(const matrix of items){
      m=matrix.elements
      let key=Math.imul(Math.round(m[12]*10),73856093)^Math.imul(Math.round(m[14]*10),19349663)
      key=Math.imul(key^(key>>>16),0x45d9f3b)>>>0
      const lot=(key&255)/255,side=key&256?1:-1
      const brick=[0xa35842,0x825443,0x95503b,0xc0966a][(key>>9)&3]
      const cap=key&2048?0xb6ada0:zinc
      if(lot<.13)continue
      if(kind==='tile'||kind==='mansard'||house&&index===5){
        // A second, capped party-wall stack emerges through the pitch.
        const height=(kind==='mansard'?3.64:2.25)+.81*lot
        part(3.53,1.54,0,.88,1.13,height,brick,1)
        part(3.53,1.54,height,1.04,1.27,.24,cap)
        part(3.53,1.54,height+.24,.51,.65,.42,iron)
        continue
      }
      // Work around the established front gables, rear flues and lift
      // overruns. On the two terrace profiles use their upper sun deck.
      const flat=house&&!house.gables.length
      let x=house?(flat?side*1.47:-2.58):.47,z=house?1:-1.81,y=0
      if(kind==='loggia'){x=-2.1;z=.64;y=3.13}
      if(kind==='terrace'){x=.64+side*1.44;z=.44;y=2.71}
      if(kind==='tower'){x=-2.54;z=2.11}
      if(kind==='mill'||kind==='stacks'){x=2.4;z=1.28}
      const w=flat?4.28:2.73,d=2.42+lot
      if(lot>.67){
        // Set-back stair enclosure with a rolled cap and flue.
        const h=1.89+.74*lot
        part(x,z,y,w,d,h,house?house.trim:brick,house?4:1)
        part(x,z,y+h,w+.26,d+.26,.22,cap)
        part(x+.61,z-.53,y+h+.22,.58,.58,.79,iron,2)
      }else if(lot>.38){
        // Clerestory on a battered curb with a low hipped metal roof.
        part(x,z,y,w,d,.38,iron)
        part(x,z,y+.38,w-.18,d-.18,1.27,0x94acb3,3)
        part(x,z,y+1.65,w+.13,d+.13,.87,cap,0,.48)
      }else{
        part(x,z,y,w,d,.29,iron)
        part(x,z,y+.29,w-.19,d-.19,1.27,0xc1beb0,2)
        for(const s of [-1,1])part(x+.63*s,z,y+1.56,.89,.89,.18,zinc,2,.85)
      }
      if(flat){
        // Stepped parapets above the bay windows of flat-roofed homes.
        part(0,4.6,0,8.97,.48,.59,house.trim)
        part(.56*side,4.6,.59,4.17,.45,.73,house.wall,0,.71)
        part(.56*side,4.6,1.32,3.19,.59,.19,house.accent)
      }
    }
  }
  if(!indices.length)return
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('color',new T.Uint8BufferAttribute(color,3,true))
  g.setAttribute('uv',new T.Uint16BufferAttribute(uv,2,true))
  g.setIndex(indices)
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial({map:finishes(),vertexColors:true}))
  mesh.name='Rooftops'
  mesh.receiveShadow=true
  return mesh
}
