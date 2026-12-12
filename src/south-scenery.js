import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {juniperShadows} from './juniper-shadows.js'
import {height} from './street-surface.js'
import {streetGeometry} from './street-mesh.js'
import {cullStreets,staticView} from './visibility.js'
import {record} from './obstacles.js'
import {pumpHouse,southEnd,southWidth} from './south-ridge.js'

const stone=0xd5c1a0, brick=0x9b634e, copper=0x477e73, glass=0x304651
const colors=[0xb58469,0xceaa87,0x9da49a,0xc7baa3,0xae8884,0x9997a2]

export function southScenery(scene,materials){
  const streets=streetGeometry(new Set(),true)
  cullStreets(scene,streets.values())
  for(const [kind,geometry] of streets){
    const mesh=new T.Mesh(geometry,materials[kind])
    mesh.receiveShadow=true
    mesh.name='Juniper '+kind
    scene.add(mesh)
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.86})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 juniperPosition;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\njuniperPosition = position;')
    shader.fragmentShader='varying vec3 juniperPosition;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
        vec3 p = juniperPosition;
        float grain = fract(sin(dot(floor(p*94.),vec3(12.71,41.17,62.21)))*43758.5);
        float stain = sin(p.x*1.13+p.z*.67)*sin(p.y*.79+p.z*.23);
        float course = abs(fract(p.y/.31)-.5);
        float joint = (1.-smoothstep(.013,.052+fwidth(p.y/.31),course));
        float masonry = 1.-abs(transformNormalByInverseViewMatrix(vNormal,viewMatrix).y);
        diffuseColor.rgb *= 1. + (grain-.5)*.18 + .073*stain - .13*joint*masonry;
      `)
  }
  const plotView=staticView(scene)
  const shadows=juniperShadows(plotView)
  const chunks=[],geometryParts=[]
  let parts=[]
  function shape(geometry,color,x,y,z){
    if(!geometry.hasAttribute('color')){
      const tint=new T.Color(color)
      const data=new Float32Array(geometry.attributes.position.count*3)
      for(let i=0;i<data.length;i+=3)tint.toArray(data,i)
      geometry.setAttribute('color',new T.BufferAttribute(data,3))
    }
    if(!geometry.index)geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i))
    geometry.deleteAttribute('uv')
    parts.push(geometry.translate(x,y,z))
  }
  // Every box uses the same normals and winding. Omit the rear face
  // of trim and panes embedded in a wall, keeping the visible edges.
  const unitBox=new T.BoxGeometry()
  const boxPositions=unitBox.attributes.position.array
  const fullIndex=unitBox.index.array
  const cutIndices=Array.from({length:6},(_,face)=>{
    const index=fullIndex.slice()
    index.copyWithin(face*6,(face+1)*6)
    return new T.BufferAttribute(index.subarray(0,index.length-6),1)
  })
  function box(color,x,y,z,w,h,d,rear){
    const position=new Float32Array(boxPositions.length)
    for(let i=0;i<position.length;i+=3){
      position[i]=boxPositions[i]*w
      position[i+1]=boxPositions[i+1]*h
      position[i+2]=boxPositions[i+2]*d
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(position,3))
    geometry.setAttribute('normal',unitBox.attributes.normal)
    geometry.setIndex(cutIndices[rear]??unitBox.index)
    shape(geometry,color,x,y,z)
  }
  const cylinder=(color,x,y,z,top,bottom,h,n=8)=>shape(new T.CylinderGeometry(top,bottom,h,n),color,x,y,z)
  function queueChunk(near=false){
    chunks.push({near,parts:parts.length})
    geometryParts.push(...parts)
    parts=[]
  }
  function landscape(left,right,front,back,base){
    const nx=Math.ceil((right-left)/12),nz=Math.ceil((back-front)/9)
    const terrain=new T.PlaneGeometry(right-left,back-front,nx,nz).rotateX(-Math.PI/2)
    const positions=terrain.attributes.position,colors=[]
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i)+(left+right)/2,z=positions.getZ(i)+(front+back)/2
      positions.setXYZ(i,x,base(x,z),z)
      const tint=new T.Color(0x847b55).lerp(new T.Color(0x535d43),
        .5+.22*Math.cos(x*.037+z*.03)+.22*Math.sin(z*.13+x*.055))
      colors.push(tint.r,tint.g,tint.b)
    }
    terrain.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    terrain.deleteAttribute('uv')
    terrain.computeVertexNormals()
    parts.push(terrain)
  }
  function hillside(x,z){
    const blend=T.MathUtils.smoothstep(z,southEnd,558)
    const hills=22+14*Math.cos((x-48)*.007)+8*Math.sin(z*.013+x*.009)+4*Math.sin(x*.031)
    return T.MathUtils.lerp(height(x,z)-.07,hills,blend)
  }
  landscape(-southWidth,southWidth,300,492,(x,z)=>height(x,z)-.075)
  landscape(-southWidth,southWidth,492,870,hillside)
  for(const sign of [-1,1]){
    const left=sign<0?-380:southWidth,right=sign<0?-southWidth:380
    landscape(left,right,294,870,(x,z)=>{
      const side=T.MathUtils.smoothstep(Math.abs(x),southWidth,southWidth+38)
      const shoulder=T.MathUtils.smoothstep(z,311,438)
      return hillside(x,z)-side*(1-shoulder)*44-side*(1-shoulder)*2
    })
  }
  queueChunk()

  // Make a real dark reveal in front of the masonry shell. The four
  // splayed sides and glazing use fewer triangles than two closed boxes.
  function opening(x,y,z,angle,width,tall,trim,pane){
    const position=[],color=[],index=[]
    const stoneColor=new T.Color(trim),glassColor=new T.Color(pane)
    const reveal=stoneColor.clone().multiplyScalar(.23)
    const outer=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]
    function point([u,v],scale,depth){
      return [u*width*scale,v*tall*scale,depth]
    }
    function quad(a,b,c,d,tint){
      const start=position.length/3
      position.push(...a,...b,...c,...d)
      for(let i=0;i<4;i++)color.push(tint.r,tint.g,tint.b)
      index.push(start,start+1,start+2,start,start+2,start+3)
    }
    const rim=outer.map(p=>point(p,1,.19))
    const lip=outer.map(p=>point(p,.80,.19))
    const well=outer.map(p=>point(p,.73,.028))
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(rim[i],rim[j],lip[j],lip[i],stoneColor)
      quad(lip[i],lip[j],well[j],well[i],reveal)
    }
    quad(...well,glassColor)
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(color,3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    geometry.rotateY(angle)
    shape(geometry,0,x,y,z)
  }
  function facade(x,z,y,w,d,floors,i){
    const h=floors*3.1
    shadows.building(x,z,y,w,d,h)
    const paint=colors[i%colors.length]
    const trim=[stone,0xdecfb4,0xc1b8a1,0xc9c0ae][i%4]
    const plinth=[0x867566,0x8e8170,0x77776e][i%3]
    // Measure each reveal from its exposed face, including the projecting
    // centre bay. Keep the bay edges between neighbouring window frames.
    const baseFace=w/2+.08,sideFace=w/2+.035,bayFace=w/2+.34
    const hasBay=i%3===1
    box(paint,x,y+(h-3)/2,z,w,h+3,d)
    box(plinth,x,y+.47,z,2*baseFace,1.16,d+.16)
    for(const side of [-1,1]){
      box(stone,x+side*(sideFace-.43/2),y+h/2,z,.43,h,.1+d)
      if(hasBay){
        const bottom=3.1,top=h-.3
        box(paint,x+side*(bayFace-.82/2),y+(top+bottom)/2,z,.82,top-bottom,d*.41)
      }
    }
    box(trim,x,y+h,z,w+.55,.42+.13*(i%3),d+.55)
    box(0x525450,x,y+h+.25,z,w-.28,.24,d-.2)
    box(paint,x+w*(i%2?.26:-.22),y+h+1.05,z-d*.28,w*(.19+.06*(i%3)),1.8,d*.29)
    return ()=>{
      for(const side of [-1,1]){
        for(let floor=0;floor<floors;floor++){
          const level=y+1.73+floor*3.1
          for(const offset of [-1,0,1]){
            const u=x+offset*w*.28,v=z+offset*d*.28
            const pane=floor===0&&offset===0?0x425851:((i+floor+offset)%3?glass:0x3e5966)
            const breadth=1.53+.23*((i+floor)%3)
            const centreBay=offset===0&&hasBay
            const sill=centreBay ? 2.11 : breadth+.16
            opening(u,level,z+side*d/2,side>0?0:Math.PI,breadth,1.92,trim,pane)
            const face=floor===0 ? baseFace : centreBay ? bayFace : sideFace
            opening(x+side*face,level,v,side*Math.PI/2,breadth,1.92,trim,pane)
            const rearZ=side>0?5:4
            box(trim,u,level,z+side*(d/2+.064),.065,1.34,.043,rearZ)
            box(trim,u,level-.89,z+side*(d/2+.15),sill,.14,.29)
            if((floor+i+offset)%4===0)box(0x819093,u,level+.35,
              z+side*(d/2+.061),breadth*.63,.53,.025,rearZ)
          }
        }
        if(i%3===0){
          box(copper,x,y+2.94,z+side*(d/2+.72),w*.81,.18,1.52)
          box(0x4d5d53,x,y+2.72,z+side*(d/2+1.39),w*.81,.34,.18)
        }
      }
    }
  }
  function tree(x,z,scale){
    const y=height(x,z)+.15
    record(x,z,.27,0,y+scale*3.6)
    cylinder(0x6a5343,x,y+scale*1.8,z,.12,.26,scale*3.6,6)
    const spread=.75+.23*Math.sin(x*.43+z*.11)
    const lean=.55*Math.sin(x*.31-z*.17)
    const narrow=Math.cos(x*.42+z*.27)<-.3
    shadows.tree(x,z,y,scale,narrow,spread,lean)
    for(let i=0;i<7;i++){
      const angle=i*2.399963+x*.13,radius=scale*(1.45-.07*i)
      const crown=new T.IcosahedronGeometry(radius,1)
      const p=crown.attributes.position
      for(let j=0;j<p.count;j++){
        const a=p.getX(j),b=p.getY(j),c=p.getZ(j)
        const cut=1+.13*Math.sin(a*4.1+b*5.8+i)*Math.cos(c*5.4-b*2.2)
        p.setXYZ(j,a*cut*(narrow?.71:1.18)+.19*b,b*cut*(narrow?1.24:.82),c*cut)
      }
      shape(crown,[0x465c36,0x577140,0x637747,0x4d6440][i%4],
        x+scale*(Math.cos(angle)*spread+lean*i*.19),
        y+scale*(3.02+i*(narrow?.38:.24)),z+Math.sin(angle)*scale*spread)
    }
  }
  for(const [row,z] of [330,390,450].entries()){
    for(const [lot,x] of [-90,-30,30,90].entries()){
      if(x===30&&z===450)continue
      const trim=[]
      for(const sx of [-1,1])for(const sz of [-1,1]){
        const u=x+sx*8.15,v=z+sz*8.15,n=lot*17+row*27+sx*3+sz*5+16
        trim.push(facade(u,v,height(u,v)+.15,14.4,14.4,2+n%4,n))
      }
      queueChunk()
      trim.forEach(build=>build())
      for(const side of [-1,1])tree(x+side*18.4,z+(lot%2?12:-12)*side,1.04)
      queueChunk(true)
    }
  }

  // The pump hall faces a forecourt on Juniper Street. Its copper tank
  // and banded brick tower are visible across the saddle from Hyde.
  const {left,right,front,back}=pumpHouse
  const x=(left+right)/2,z=(front+back)/2,y=height(x,z)
  box(brick,x,y+2,z,right-left,10,back-front)
  box(stone,x,y+6.8,z,28.2,.66,23.2)
  box(0x685d50,x,y+7.37,z,27,1,22)
  box(stone,x,y+2,front-.12,13,5.7,.28)
  for(const u of [-4,0,4]){
    box(glass,x+u,y+1.7,front-.29,2.6,4.46,.24)
    box(copper,x+u,y+3.92,front-.32,2.62,.53,.29)
  }
  box(brick,x,y+11,z+3,8.3,19,8.3)
  for(const dy of [8.3,13.7,18.9,20.3])box(stone,x,y+dy,z+3,8.66,.47,8.66)
  for(const s of [-1,1]){
    box(glass,x,y+15.82,z+3+s*4.17,2.07,2.15,.12)
    box(glass,x+s*4.17,y+15.82,z+3,.12,2.15,2.07)
  }
  cylinder(copper,x,y+22.5,z+3,4.2,4.55,4.3)
  cylinder(0x679085,x,y+25.9,z+3,.48,4.45,2.55)
  cylinder(stone,x,y+27.36,z+3,.08,.11,1.4)
  // Keep the landmark in its own batch because it casts shadows.
  const landmark=new T.Mesh(mergeGeometries(parts),material)
  landmark.name='Juniper Waterworks'
  landmark.castShadow=landmark.receiveShadow=true
  scene.add(landmark)
  for(const part of parts)part.dispose()
  parts=[]
  const plaque=document.createElement('canvas')
  plaque.width=1024
  plaque.height=128
  const ctx=plaque.getContext('2d')
  ctx.fillStyle='#243a36'
  ctx.fillRect(0,0,1024,128)
  ctx.strokeStyle='#ad986d'
  ctx.lineWidth=5
  ctx.strokeRect(9,9,1006,110)
  ctx.font='600 59px Georgia'
  ctx.fillStyle='#e7d5a9'
  ctx.textAlign='center'
  ctx.fillText('JUNIPER WATERWORKS',512,84)
  const map=new T.CanvasTexture(plaque)
  map.colorSpace=T.SRGBColorSpace
  const sign=new T.Mesh(new T.PlaneGeometry(9.5,1.18),new T.MeshStandardMaterial({map,roughness:.84}))
  sign.position.set(x,y+5.06,front-.31)
  sign.rotation.y=Math.PI
  sign.name='Juniper Waterworks plaque'
  scene.add(sign)
  for(const u of [12,48])for(const v of [435,470])tree(u,v,1.13)
  queueChunk(true)

  // The Waterworks already casts into the near map. Only bake its distant silhouette.
  shadows.wall(x,z,y,right-left,back-front,7.8)
  shadows.wall(x,z+3,y,8.3,8.3,24.65)
  shadows.finish(scene)

  // Low masonry at the loop edge sits against planted slopes. The
  // terminal avenue can turn into any of five northbound streets.
  function coping(x,z,w,d){
    const y=height(x,z)
    box(0x8d7b63,x,y+.27,z,w,.83,d)
    box(stone,x,y+.73,z,w+.08,.14,d+.08)
  }
  for(let z=297;z<492;z+=6)for(const side of [-1,1])coping(side*southWidth,z,.64,6.05)
  for(let x=-129;x<132;x+=6)coping(x,southEnd,6.05,.64)
  queueChunk()

  // Simple roof silhouettes carry the urban grade beyond the drive loop.
  // The massing is chunked and frustum-culled with no facade pass out here.
  for(let row=0;row<6;row++)for(let sector=-1;sector<=1;sector++){
    const z=525+row*49
    for(let i=0;i<6;i++){
      const x=sector*147+(i-2.5)*23
      const h=7+(row*17+i*13+sector*37+40)%(row===0?9:23)
      const y=hillside(x,z)
      box(colors[(row+i+sector+1)%colors.length],x,y+h/2-2,z,17+(i%3),h+4,18)
      box(0x64635b,x,y+h-2,z,18+(i%3),.7,19)
      if((i+row)%3===0)box(0x8a8579,x+1,y+h,z-2,8,5,7)
    }
    queueChunk()
  }
  const geometry=mergeGeometries(geometryParts)
  const index=geometry.index
  const original=index.array.slice()
  const vertex=new T.Vector3()
  let part=0,offset=0
  for(const chunk of chunks){
    chunk.bounds=new T.Box3()
    const start=offset
    for(let end=part+chunk.parts;part<end;part++){
      const source=geometryParts[part]
      const points=source.attributes.position
      for(let i=0;i<points.count;i++)chunk.bounds.expandByPoint(vertex.fromBufferAttribute(points,i))
      offset+=source.index.count
      source.dispose()
    }
    chunk.indices=original.subarray(start,offset)
  }
  index.setUsage(T.DynamicDrawUsage)
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Juniper scenery'
  mesh.receiveShadow=true
  mesh.frustumCulled=false
  scene.add(mesh)

  // Use the same detail distance for every pass. Only upload indices
  // when a chunk crosses a visibility boundary, never rebuild vertices.
  const previous=scene.onBeforeRender
  scene.onBeforeRender=function(renderer,world,camera,...rest){
    previous.call(this,renderer,world,camera,...rest)
    if(!camera.layers.test(mesh.layers))return
    let changed=false
    for(const chunk of chunks){
      const visible=(!chunk.near||chunk.bounds.distanceToPoint(camera.position)<116)
        && plotView.intersectsBox(chunk.bounds)
      if(visible!==chunk.visible){
        chunk.visible=visible
        changed=true
      }
    }
    if(!changed)return
    let count=0
    for(const chunk of chunks){
      if(!chunk.visible)continue
      index.array.set(chunk.indices,count)
      count+=chunk.indices.length
    }
    mesh.visible=count>0
    geometry.setDrawRange(0,count)
    if(count){
      index.clearUpdateRanges()
      index.addUpdateRange(0,count)
      index.needsUpdate=true
    }
  }
}
