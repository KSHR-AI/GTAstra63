import * as T from 'three'
import {night} from './daylight.js'

// Letterforms for the condensed, round-shouldered capitals on the transoms.
const caps={
  A:'M0 40L11 0H13L24 40M5 26H19',
  B:'M0 40V0H11C25 0 25 19 11 19H0M11 19C26 19 26 40 11 40H0',
  C:'M22 12C22 -5 0 -5 0 12V28C0 45 22 45 22 28',
  D:'M0 40V0H9Q22 0 22 14V26Q22 40 9 40Z',
  E:'M21 0H0V40H21M0 19H17',
  F:'M21 0H0V40M0 19H17',
  G:'M22 12C22 -5 0 -5 0 12V28C0 45 22 45 22 28V22H12',
  H:'M0 0V40M22 0V40M0 19H22', I:'M0 0V40',L:'M0 0V40H20',
  J:'M21 0V29C21 44 0 44 0 29',
  K:'M0 0V40M22 0L0 25M8 16L23 40',
  M:'M0 40V0L14 28L28 0V40',N:'M0 40V0L22 40V0',
  O:'M0 12C0 -4 22 -4 22 12V28C22 44 0 44 0 28Z',
  P:'M0 40V0H10C26 0 26 22 10 22H0',
  R:'M0 40V0H10C26 0 26 21 10 21H0M11 21L23 40',
  S:'M22 11C22 -4 0 -3 0 9C0 21 22 19 22 30C22 44 0 44 0 28',
  T:'M0 0H24M12 0V40',U:'M0 0V29C0 44 22 44 22 29V0',
  W:'M0 0L7 40L17 12L27 40L34 0',Y:'M0 0L12 22V40M12 22L24 0'
}
const serif='"Kaiti TC","STKaiti","Noto Serif CJK TC","PMingLiU",serif'
const sans='"PingFang TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif'
const ink='#151624',gold='#f1bc5f',cream='#fff2ba'
const css=hex=>'#'+hex.toString(16).padStart(6,'0')
const tubes=[
  ['#ffae24','#fff8a3'],['#ff1952','#ffabb9'],['#0edfc1','#a4fff3'],
  ['#ff481f','#ffbe77'],['#0edfc1','#a4fff3'],['#ff386b','#ffb7b4']
]
const front=id=>[6,6+120*id,1012,108]
const blade=id=>[1030+170*(id%6),6+800*Math.floor(id/6),158,788]
const plaque=[8,1450,1008,306]
const metal=[1440,1680,20,20]

function paint(lots){
  const canvas=document.createElement('canvas')
  canvas.width=2048
  canvas.height=1792
  const c=canvas.getContext('2d',{willReadFrequently:true})
  c.lineJoin=c.lineCap='round'
  c.textAlign='center'
  c.textBaseline='middle'
  function rect(color,x,y,w,h){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function line(color,width,shape){
    c.strokeStyle=color
    c.lineWidth=width
    c.stroke(new Path2D(shape))
  }
  function gilding(y,h){
    const g=c.createLinearGradient(0,y,0,y+h)
    for(const [u,v] of [[0,'#ffca67'],[.37,'#fff6b0'],[.58,'#fbc25e'],[1,'#d48d40']])g.addColorStop(u,v)
    return g
  }
  function name(words,x,y,width,height,color,weight=6,slant=0){
    const text=words.toUpperCase()
    const advance=ch=>({I:0,M:28,W:34,' ':10}[ch]??22)+15
    const span=Array.from(text).reduce((a,ch)=>a+advance(ch),-15)
    c.save()
    c.translate(x-width/2+slant*height/2,y-height/2)
    c.transform(1,0,-slant,1,0,0)
    c.scale(width/span,height/40)
    for(const ch of text){
      if(ch!==' ')line(color,weight,caps[ch])
      c.translate(advance(ch),0)
    }
    c.restore()
  }
  // Hand-cut rail corners and a pair of cloud scrolls flanking the gate.
  function panel(tile,base){
    const [x,y,w,h]=tile
    c.setTransform(1,0,0,1,x,y)
    rect(base,-5,-5,w+10,h+10)
    const shade=c.createLinearGradient(0,0,0,h)
    shade.addColorStop(0,'#1009249d')
    shade.addColorStop(.42,'#fff2c509')
    shade.addColorStop(1,'#17091e69')
    rect(shade,0,0,w,h)
  }
  function carvedBorder(w,h,k){
    for(const sx of [-1,1])for(const sy of [-1,1]){
      c.save()
      c.translate(sx===1?0:w,sy===1?0:h)
      c.scale(sx*k,sy*k)
      line(gold,2.2,`M${w/(2*k)} 5H28V21H13V13H21V29H5V${h/(2*k)}M5 18V5H19`)
      c.restore()
    }
  }
  rect(ink,0,0,2048,1792)
  rect('#ffffff',1050,1610,980,180)
  panel(plaque,'#063e43')
  carvedBorder(1008,306,2.1)
  for(const s of [-1,1]){
    c.save()
    c.translate(s===1?0:1008,0)
    c.scale(s,1)
    line('#da8d45',6,'M41 113H76C75 57 163 56 156 110C151 148 99 143 105 111Q110 93 129 107M155 92C184 75 211 103 199 126H227M48 174H152Q192 174 183 147Q174 131 162 147M76 199H121')
    line(cream,3,'M43 135H89M68 158H142M150 199H206')
    c.restore()
  }
  c.font='bold 178px '+serif
  Array.from('唐人街').forEach((ch,i)=>{
    const x=504+193*(i-1)
    c.fillStyle='#120810'
    c.fillText(ch,x+4,133)
    c.fillStyle='#99401c'
    c.fillText(ch,x+2,128)
    c.fillStyle=gilding(43,161)
    c.fillText(ch,x,123)
  })
  name('CHINATOWN',504,254,514,37,cream,5)
  line(gold,4,'M85 253H204L215 246L226 253L215 260L204 253M923 253H804L793 246L782 253L793 260L804 253')

  for(const {id,english,chinese,sign} of lots){
    const [gas,hot]=tubes[id%6]
    const tea=chinese.endsWith('茶莊'),cake=chinese.endsWith('餅家')
    const goods=tea?'TEA MERCHANTS':cake?'BAKERY':'RESTAURANT'
    const base=css(sign)
    panel(front(id),base)
    if(tea)carvedBorder(1012,108,1)
    else if(cake){
      line(gold,3,'M5 25Q5 5 25 5H987Q1007 5 1007 25V83Q1007 103 987 103H25Q5 103 5 83Z')
      for(const x of [23,989]){
        line(cream,3,`M${x} 39l7 15l-7 15l-7 -15Z`)
      }
    }else{
      line(gold,2,'M5 5H1007V103H5ZM12 92V16H36M1000 92V16H976M12 92H36M1000 92H976')
      for(const x of [23,989])for(const y of [29,49,69])rect(gold,x,y,5,10)
    }
    const reverse=[1,4,6,8,11].includes(id)
    const cx=reverse?768:244,ex=reverse?276:736
    c.font='bold 79px '+(cake?sans:serif)
    Array.from(chinese).forEach((ch,i)=>{
      const x=cx+94*(i-1.5)
      c.fillStyle=ink
      c.fillText(ch,x+2,60)
      c.fillStyle=cake?cream:gilding(19,76)
      c.fillText(ch,x,56)
    })
    // A seal cut with tea leaves, a flower mould or a covered serving dish.
    const seal=reverse?528:484
    c.save()
    c.translate(seal,54)
    c.rotate(-.08)
    rect('#ae2d22',-32,-32,64,64)
    line(cream,2,'M-28 -28H28V28H-28Z')
    if(tea)line(cream,3,'M-13 20Q-5 3 11 -11M-7 8Q-6 -15 19 -20Q16 5 -7 8M-9 11Q-23 5 -20 -12Q-7 -6 -9 11')
    else if(cake)for(let i=0;i<6;i++){
      line(cream,3,'M0 -6C-24 -25 24 -25 0 -6Z')
      c.rotate(Math.PI/3)
    }
    else line(cream,3,'M-21 7H21M-17 2C-17 -14 17 -14 17 2ZM-3 -16H3M-13 14H13')
    c.restore()
    const slant=cake?.18:0
    name(english,ex+2,43,401,40,ink,8,slant)
    name(english,ex,40,401,40,cream,cake?7:6,slant)
    const sub=goods.length*18
    name(goods,ex,83,sub,14,gold,5)
    for(const s of [-1,1])rect(gold,ex+s*201,82,s*(sub/2-183),2)

    // Ruby glass and coloured gas around an incandescent core. Keep the
    // inset rails far enough from the cut corners of the sheet-metal can.
    panel(blade(id),base)
    const border=id%3===0?'M10 73Q10 11 79 11T148 73V715Q148 777 79 777T10 715Z':
      id%3===1?'M10 48L48 10H110L148 48V740L110 778H48L10 740Z':'M10 11H148V777H10Z'
    line(ink,13,border)
    line(gas,8,border)
    line(hot,3,border)
    for(const y of [46,742]){
      line(gold,4,`M55 ${y}H103`)
      line(cream,5,`M68 ${y}l11 -11l11 11l-11 11Z`)
    }
    c.font='121px '+sans
    Array.from(chinese).forEach((ch,i)=>{
      const y=151+163*i
      c.lineWidth=9
      c.strokeStyle=ink
      c.strokeText(ch,79,y+4)
      c.lineWidth=5
      c.strokeStyle=gas
      c.strokeText(ch,79,y)
      c.fillStyle=hot
      c.fillText(ch,79,y)
    })
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

function lettering(lots,weather){
  const map=typeof document==='undefined'||typeof Path2D==='undefined'?new T.Texture():paint(lots)
  const material=new T.MeshLambertMaterial({map,vertexColors:true})
  material.name='Chinatown • enamel and neon'
  material.userData.nightReflection=true
  material.onBeforeCompile=shader=>{
    shader.uniforms.jadeNight=night
    shader.uniforms.jadeWet=weather?.wet??{value:0}
    shader.fragmentShader='uniform float jadeNight,jadeWet;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 enamel=diffuseColor.rgb;
      float grazing=1.-saturate(dot(normalize(vViewPosition),normal));
      outgoingLight+=vec3(.07,.105,.153)*jadeWet*grazing*grazing*(1.-.8*jadeNight);
      if(vMapUv.x<.5){
        // Warm spill along gold leaf, strongest on the gate.
        float lamp=vMapUv.y<.2?1.48:.87;
        outgoingLight+=jadeNight*enamel*vec3(1.,.78,.53)*lamp;
      }else if(vMapUv.y>.105){
        vec3 halo=textureLod(map,vMapUv,3.7).rgb;
        vec3 gas=pow(enamel,vec3(1.45));
        outgoingLight+=enamel*.18+jadeNight*(2.54*gas+.86*halo);
      }else if(vColor.r+vColor.g+vColor.b>1.){
        outgoingLight+=jadeNight*enamel*2.15;
      }
      #include <opaque_fragment>`)
  }
  return material
}

// One batch per address. Draw both enamel faces from the same tile,
// reversing travel along Z on the return face so the type reads correctly.
function signwork(parent,material){
  const vertices=[],colors=[],uv=[],indices=[]
  const tint=new T.Color()
  function face(points,tile=metal,color=0xffffff){
    const [x,y,w,h]=tile
    const start=vertices.length/3
    tint.set(color)
    for(const [a,b,d,u=.5,v=.5] of points){
      vertices.push(a,b,d)
      colors.push(tint.r,tint.g,tint.b)
      uv.push((x+u*w)/2048,1-(y+v*h)/1792)
    }
    for(let i=2;i<points.length;i++)indices.push(start,start+i-1,start+i)
  }
  function panel(tile,s,z,y,w,h){
    const r=s*w/2,t=y+h/2,b=y-h/2
    face([[-r,b,z,0,1],[r,b,z,1,1],[r,t,z,1,0],[-r,t,z,0,0]],tile)
  }
  function box(color,x,y,z,w,h,d){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,k=z-d/2
    const loop=[[l,b,f],[r,b,f],[r,b,k],[l,b,k]]
    const top=loop.map(([x,,z])=>[x,t,z])
    face(top,metal,color)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      face([loop[i],loop[j],top[j],top[i]],metal,color)
    }
    face(loop.reverse(),metal,color)
  }
  function neon({id,side,sign}){
    const x=(id%3===1?side:-side)*3.34
    const low=5.54+[.15,.4,0,.28,.1,.52][id%6]
    const h=[4.83,4.35,5.23,4.68,5.07,4.22][id%6]
    const w=[1.12,.98,1.14][id%3],z=1.78
    const [gas,hot]=tubes[id%6]
    // Clipped corners follow the perimeter of the neon bends.
    const cut=[.28,.24,.016][id%3]
    const loop=[[cut,1],[1-cut,1],[1,1-cut/5],[1,cut/5],[1-cut,0],[cut,0],[0,cut/5],[0,1-cut/5]]
    const edge=(s,u,v)=>[x+s*.126,low+h*(1-v),z+w*(.5-u),s===1?u:1-u,v]
    for(const s of [-1,1]){
      const points=loop.map(([u,v])=>edge(s,u,v))
      face(s===1?points:points.reverse(),blade(id))
    }
    for(let i=0;i<8;i++){
      const a=loop[i],b=loop[(i+1)%8]
      face([edge(1,...b),edge(1,...a),edge(-1,...a),edge(-1,...b)],metal,i===4?0xb6956e:sign)
    }
    // Rolled bronze rims, exposed return tubes and stand-off brackets.
    for(const s of [-1,1]){
      box(0xc3965d,x+s*.112,low+h/2,z+w/2,.032,h*(1-.4*cut),.034)
      box(gas,x+s*.063,low+h/2,z+w/2+.009,.041,h*(1-.4*cut),.03)
    }
    box(hot,x,low+h/2,z+w/2+.01,.023,h*(1-.4*cut),.032)
    for(const y of [low+.52,low+h-.52]){
      box(0x353038,x,y,.07,.28,.41,.18)
      box(0x443a39,x,y,.69,.095,.125,1.33)
      box(0x906e4b,x,y,1.19,.155,.232,.19)
    }
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh=new T.Mesh(g,material)
    mesh.receiveShadow=true
    mesh.userData.nightReflection=true
    parent.add(mesh)
  }
  return {panel,neon,finish}
}

export function jadeType(shops,gate,lots,weather){
  const material=lettering(lots,weather)
  for(const lot of lots){
    const work=signwork(shops[lot.id],material)
    work.panel(front(lot.id),1,.20,4.295,9.04,.97)
    work.neon(lot)
    work.finish()
  }
  const arch=signwork(gate,material)
  for(const s of [-1,1])arch.panel(plaque,s,s*1.009,7.6,4.6,1.4)
  arch.finish()
}
