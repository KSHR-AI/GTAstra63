import {BufferGeometry,Color,Float32BufferAttribute,Uint16BufferAttribute,Vector3} from 'three'
import {pumpHouse,southBlock} from './south-ridge.js'
import {height} from './street-surface.js'

const V=Vector3,up=new V(0,1,0)
function stream(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

// Two sprays, each rooted at the lower centre of a 384 x 512 cell.
// Paint the forks first, then the folded leaves, with small gaps between
// shoots. Brightness doubles as coverage at the tips of the smaller mips.
function spray(ctx,narrow,random){
  function twig(x,y,u,v,width){
    ctx.lineWidth=width
    ctx.strokeStyle='#393939'
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.quadraticCurveTo(.75*x+.25*u,.35*y+.65*v,u,v)
    ctx.stroke()
  }
  const shoots=[]
  for(let i=0;i<9;i++){
    const a=2.4*i,r=Math.sqrt(i/9)
    const x=192+113*r*Math.cos(a),y=235+159*r*Math.sin(a)
    const fork=192+(i%3-1)*39
    if(i<3)twig(192,506,fork,390,8)
    twig(fork,390,x,y,4)
    for(let j=0;j<6;j++){
      const angle=a+j*1.05,reach=24+random()*32
      const u=x+reach*Math.cos(angle),v=y+reach*Math.sin(angle)
      twig(x,y,u,v,2)
      shoots.push({u,v,angle})
    }
  }
  for(const {u,v,angle} of shoots){
    const light=44+59*(1-v/512)+random()*72
    for(let i=0;i<(narrow?32:24);i++){
      const spin=angle+(i%3-1)*1.72+random()*1.7-.85,reach=49*random()**.82
      const x=u+Math.cos(spin)*reach,y=v+Math.sin(spin)*reach
      if(x<29||y<30||x>355||y>456)continue
      const dir=spin+random()*1.8-.9
      const dx=Math.cos(dir),dy=Math.sin(dir)
      const length=(narrow?7:5)+random()*4.8,width=(narrow?1.5:2.6)+random()*2.3
      const value=light+random()**4*82+reach*.81
      for(const s of [-1,1]){
        const gray=value+s*24
        ctx.fillStyle='rgb('+gray+','+gray+','+gray+')'
        ctx.beginPath()
        ctx.moveTo(x-dx*length,y-dy*length)
        ctx.quadraticCurveTo(x+s*dy*width*2,y-s*dx*width*2,x+dx*length,y+dy*length)
        ctx.fill()
      }
      if(i%4===0){
        ctx.lineWidth=1.1
        ctx.strokeStyle='#fff9'
        ctx.beginPath()
        ctx.moveTo(x,y)
        ctx.lineTo(x+dx*length,y+dy*length)
        ctx.stroke()
      }
    }
  }
}

// Keep the facade RGB bytes intact. Writing through a canvas with a new
// alpha would premultiply them and lose all colour in the clear regions.
export function treeMask(c){
  const random=stream(4310)
  c.resetTransform()
  c.fillStyle='#000'
  c.fillRect(0,0,1024,512)
  for(const narrow of [false,true]){
    spray(c,narrow,random)
    c.translate(384,0)
  }
  c.fillStyle='#888'
  c.fillRect(0,0,256,512)
  for(let i=0;i<1600;i++){
    const x=random()*256,y=random()*300-48
    c.strokeStyle=['#222b','#444a','#fff7','#bbb9'][i%4]
    c.lineWidth=.6+random()*4
    c.beginPath()
    c.moveTo(x,y)
    c.quadraticCurveTo(x+12*random()-6,y+14,x+15*random()-8,y+18+random()*32)
    c.stroke()
  }
  // Mulch, fallen leaves and a contact gradient under the root flare.
  for(let i=0;i<2800;i++){
    c.fillStyle=['#555','#aaa','#333','#eee'][i%4]
    c.fillRect(random()*256,256+random()*256,random()*12,random()*4)
  }
  const shade=c.createRadialGradient(128,384,38,128,384,144)
  shade.addColorStop(0,'#000e')
  shade.addColorStop(.52,'#0001')
  shade.addColorStop(1,'#000a')
  c.fillStyle=shade
  c.fillRect(0,256,256,256)
  return c.getImageData(0,0,1024,512).data
}

// Build in tree-local metres around the very same lean, spread and two
// heights used by the shadow proxy. Keep each tree inside its plot batch.
export function juniperTree(x,y,z,scale,narrow,spread,lean){
  const random=stream(Math.round(x*1000)+z*7919)
  const position=[],normal=[],color=[],uv=[],index=[]
  function vertex(p,n,tint,value,u,v){
    position.push(x+p.x*scale,y+p.y*scale,z+p.z*scale)
    normal.push(n.x,n.y,n.z)
    color.push(tint.r*value,tint.g*value,tint.b*value)
    // The atlas leaves an 8px margin before the first facade UV. Use
    // codes 1..511 there for the mask row and the full V for its column.
    if(u===undefined)uv.push(0,0)
    else uv.push(v,Math.round(u*64))
  }
  function quad(a,b,c,d){
    index.push(a,b,c,a,c,d)
  }

  // A sloped cast surround with a light-catching bevel above the slabs.
  const corners=[[-1,1],[1,1],[1,-1],[-1,-1]]
  const stone=new Color(0xa69a85),soil=new Color(0x76573b)
  for(const [r,h,tone] of [[.71,-.035,.36],[.68,.044,.97],[.59,.044,1],[.56,.016,.5]]){
    const start=position.length/3
    for(const [i,[a,b]] of corners.entries()){
      const u=r*a,v=r*b
      const p=new V(u,height(x+u,z+v)+.15-y+h,v).divideScalar(scale)
      vertex(p,up,stone,tone)
      if(start)quad(start-4+i,start-4+(i+1)%4,start+(i+1)%4,start+i)
    }
  }
  const bed=position.length/3
  for(const [a,b] of corners){
    const u=.56*a,v=.56*b
    vertex(new V(u,height(x+u,z+v)+.166-y,v).divideScalar(scale),up,soil,1,896+120*a,384+120*b)
  }
  quad(bed,bed+1,bed+2,bed+3)

  const bark=new Color(narrow?0x817466:0x716154)
  // Share rings through each bend. Transport the seam around the limb
  // so the grain does not twist or split at a fork.
  function limb(path,radii,sides){
    const side=new V(1,0,0)
    for(const [i,centre] of path.entries()){
      const axis=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize()
      side.addScaledVector(axis,-side.dot(axis)).normalize()
      const across=new V().crossVectors(side,axis)
      const start=position.length/3
      for(let j=0;j<=sides;j++){
        const a=j*2*Math.PI/sides
        const n=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(across,Math.sin(a))
        const ridge=Math.cos(a*4+x)
        const flare=centre.y<.25
        const r=radii[i]*(1+ridge*(flare?.24:.065))
        vertex(centre.clone().addScaledVector(n,r),n,bark,
          (flare?.58:.92)+.15*ridge,776+240*j/sides,i%2?8:248)
        const k=start+j
        if(i&&j)quad(k-sides-2,k-1,k,k-sides-1)
      }
    }
  }

  const width=spread+(narrow?.94:1.45),depth=spread+1.18
  const high=narrow?4.96:4.29
  const phase=random()*6.28
  const fork=new V(.09*Math.cos(phase),2.03+random()*.23,.09*Math.sin(phase))
  const top=new V(lean,high-.22,.12*Math.sin(phase*2))
  const leader=t=>fork.clone().lerp(top,t)
  limb([new V(0,-.1,0),new V(0,.13,0),new V(.035,.48,-.03),
    new V(-.048,1.41,.03),fork,leader(.5),top],[.34,.259,.212,.176,.157,.112,.04],9)

  // Buttress roots taper into the mulch inside the surround.
  for(let i=0;i<4;i++){
    const a=(i*2*Math.PI-x)/4
    const out=new V(Math.cos(a),0,Math.sin(a))
    const side=new V(-out.z,0,out.x)
    const k=position.length/3
    for(const s of [-1,1]){
      const n=up.clone().addScaledVector(side,s).normalize()
      vertex(out.clone().multiplyScalar(.18).addScaledVector(up,.37),n,bark,.72,800,8)
      vertex(out.clone().multiplyScalar(.31).addScaledVector(side,.085*s).addScaledVector(up,-.05),n,bark,.4,912,162)
      vertex(out.clone().multiplyScalar(.48).addScaledVector(up,(height(x+out.x*.48*scale,z+out.z*.48*scale)+.12-y)/scale),n,bark,.42,838,232)
    }
    index.push(k,k+2,k+1,k+3,k+4,k+5)
  }

  const lot=southBlock(x,z)
  const inward=lot===pumpHouse?0:Math.sign(lot.left+lot.right-2*x)
  const tint=new Color(narrow?0x6e8655:lean>0?0x819353:0x657d41)
  // Fold each spray along its main vein. Both windings share outward
  // crown normals, so crossing a fold doesn't flip a whole patch dark.
  function fan(root,a,pitch,size){
    const start=position.length/3
    const out=new V(Math.cos(a),0,Math.sin(a))
    const side=new V(-out.z,0,out.x)
    const direction=up.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(out,Math.sin(pitch))
    const bend=out.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(up,-Math.sin(pitch))
    const roll=2.3*random()-1.15
    side.applyAxisAngle(direction,roll)
    bend.applyAxisAngle(direction,roll)
    const reach=size*(.87+.25*random()),span=size*(narrow?.57:.63)
    const twist=random()*.72-.36
    const glow=.68+.64*random()
    for(let i=0;i<=1;i++)for(let j=-1;j<=1;j++){
      const edge=Math.abs(j)
      const p=root.clone().addScaledVector(direction,reach*(i+edge*(.09-.21*i)))
        .addScaledVector(side,j*span).addScaledVector(bend,span*edge*(-.54+j*twist))
      // Shorten the outer growth to follow the two shadow lobes. Prune
      // the side facing the windows and keep the sidewalk clear below.
      p.x=root.x+(p.x-root.x)*width/(narrow?2.02:2.41)
      p.z=root.z+(p.z-root.z)*depth/2.25
      p.y=Math.max(2.12,p.y)
      if(p.x*inward>.85)p.x=inward*(.85+.44*Math.tanh((p.x*inward-.85)/.44))
      const n=new V(p.x-lean*.5,p.y-3.1,p.z).addScaledVector(out,.68).addScaledVector(side,j*.69).normalize()
      vertex(p,n,tint,glow*(i?1.14:.58),(narrow?576:192)+184*j,i?10:506)
    }
    for(const k of [start,start+1]){
      quad(k,k+1,k+4,k+3)
      quad(k,k+3,k+4,k+1)
    }
  }
  for(let i=0;i<5;i++){
    const a=phase+i*2.4+random()*.36
    const dx=width*Math.cos(a),dz=depth*Math.sin(a)
    const start=leader(i*.104)
    const end=new V(dx*.41+lean*.31,2.92+i*(narrow?.25:.14)+random()*.28,dz*.41)
    const elbow=start.clone().lerp(end,.57).add(new V(.09*dz,-.12,-.09*dx))
    const spur=elbow.clone().add(new V(dx*.06-dz*.17,.24,dx*.17+dz*.06))
    const tip=spur.clone().add(new V(dx*.15-dz*.075,.28,dz*.15+dx*.075))
    limb([start,elbow,end],[.107,.071,.026],5)
    limb([elbow,spur,tip],[.053,.034,.013],4)
    const size=narrow?1.8:1.94
    fan(end,a+.19,1.79+.18*random(),size*.85)
    fan(end,a+.91,.94,size)
    fan(end,a-.74,.56,size)
    fan(tip,a+1.66,1.35,size*.94)
    fan(tip,a-.89,.81,size*.98)
  }
  for(let i=0;i<5;i++)fan(top,phase+2.4*i,.21+i*(narrow?.18:.26),narrow?1.82:1.5)

  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(position,3))
  g.setAttribute('normal',new Float32BufferAttribute(normal,3))
  g.setAttribute('color',new Float32BufferAttribute(color,3))
  g.setAttribute('uv',new Uint16BufferAttribute(uv,2,true))
  g.setIndex(index)
  return g
}
