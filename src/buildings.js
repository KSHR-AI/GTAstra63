import * as THREE from 'three'
import {staticView,tileIndices} from './visibility.js'
import {houseMaterial} from './victorianPaint.js'
import {houses,victorian,contactShadows} from './victorians.js'
import {streetElevations} from './victorianReflections.js'
import {wharfShop,wharfMaterial,marketShed} from './wharf-shops.js'
import {cornerAddress,cornerMatrix,cornerShop} from './shopfronts.js'
import {shopMaterial} from './shop-paint.js'
import {paintRooms,paintDisplay,cityMaterial} from './city-windows.js'
import {skyline,masonry,crown} from './skyline.js'
import {cafeAddress} from './cafe-layout.js'
import {jadeAddress} from './jade-layout.js'
import {roofline} from './roofline.js'

const colors = [
  ['#719d9a', '#f6ead6', '#254e55'], ['#c87f67', '#f6e8d4', '#733e42'],
  ['#d5ac6d', '#fff5d6', '#446658'], ['#7e96ac', '#fff2de', '#30435e'],
  ['#b58e8b', '#f8e4c6', '#624352'], ['#d2cbb4', '#fff7df', '#567f7b'],
  ['#c77656', '#ffdcac', '#654438'], ['#ccc6b2', '#eee7d8', '#445765']
]
const stores = ['PACIFIC BOOKS', 'HILLTOP WINES', 'BAY MARKET', 'LUCKY NOODLES', 'FERRY RECORDS', 'TIDE & CO.']
const awnings = ['#224a4b', '#523445', '#286751', '#a53528', '#244265', '#313541']

// Repaint the upper storeys by address without another atlas or instance
// stream. Preserve the original door, sign and lamp colours at street level.
function weatheredPaint(material){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+' upper storeys'
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer)
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      #ifdef USE_INSTANCING
        vec2 lotPaint=fract(mat2(.1573,-.1937,.0449,.1363)*instanceMatrix[3].xz);
        vec3 finish=mix(vec3(1.14,1.04,.81),vec3(.73,.95,1.15),lotPaint.x);
        float aboveShop=clamp((position.y-4.56)*.31,0.,1.);
        vColor.rgb*=mix(vec3(1.),finish*(.79+.34*lotPaint.y),aboveShop);
      #endif`)
  }
  return material
}

// A building shares one atlas across every floor, including the angled bay panels.
function facade(index, shop, downtown, random) {
  const style=downtown?skyline[index]:null
  const [wall,trim,accent]=style?[style.wall,style.trim,style.accent]:colors[index]
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const ctx = canvas.getContext('2d',{willReadFrequently:true})
  function rect(x, y, w, h, c) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  function fade(x, y, w, h, top, bottom) {
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, top)
    g.addColorStop(1, bottom)
    rect(x, y, w, h, g)
  }
  function windowPane(x, y, w, h) {
    fade(x-5,y+h+2,w+10,13,'#261a1b89','#231a1600')
    rect(x-2,y-1,w+6,h+4,'#17273465')
    rect(x, y, w, h, trim)
    rect(x + 3, y + 3, w - 6, h - 6, accent)
    const lit = random() < .13
    fade(x + 5, y + 5, w - 10, h - 10,
      lit ? '#88563a' : '#132433', lit ? '#ffe0a1' : '#92b6cf')
    // A mottled, broken reflection of sky and neighboring rooftops.
    if (!lit) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(x + 5, y + 5, w - 10, h - 10)
      ctx.clip()
      ctx.translate(x + w * .4, y)
      ctx.rotate(.41)
      rect(0, 0, w*.29, h*1.2, '#d2eef620')
      rect(w*.38, 0, 3, h*1.2, '#d2eef619')
      ctx.restore()
    }
    for (let i = 0; i < w - 12; i += 9) {
      rect(x + 5 + i, y + h - 5, Math.min(9, w - 10 - i), -h * (.1 + random() * .3), '#1625374d')
    }
    if (random() < .5) {
      const blind = Math.floor(random() * 29 + 4)
      rect(x + 5, y + 5, w - 10, blind, '#dbd3bd99')
      for (let i = 0; i < blind; i += 3) rect(x + 5, y + 5 + i, w - 10, 1, '#221b2438')
    }
    fade(x+4,y+4,w-8,14,'#13172099','#13172000')
    rect(x + 4, y + h * .38, w - 8, 2, trim)
    rect(x + w / 2 - 1, y + 4, 2, h - 8, trim)
    rect(x - 4, y - 6, w + 8, 5, trim)
    rect(x - 3, y - 1, w + 6, 2, accent)
    rect(x - 3, y + h, w + 6, 4, trim)
  }
  for (let type = 0; type < 5; type++) {
    ctx.save()
    ctx.translate(0, type * 200)
    rect(0, 0, 512, 200, wall)
    const ashlar=style && ['deco','terrace','loggia','stacks'].includes(style.roof)
    const course=ashlar?25:8,block=ashlar?51:21
    for (let y = 0; y < 200; y += course) {
      rect(0, y, 512, 1, '#231c2123')
      rect(0, y + 1, 512, 1, '#ffffff31')
      if(downtown)for(let x=-block+(y/course%2)*block/2;x<512;x+=block){
        rect(x,y,1,course,'#39291d46')
        const tone=(x*7+y*5+index*13)%27
        if(tone<11)rect(x+1,y+1,block-1,course-1,tone<5?'#341b141d':'#ffe6c61c')
      }
    }
    // Silt below exposed coping, patch repairs and individual board seams.
    for(let j=0;j<72;j++){
      const x=(j*191+index*47+type*71)%503,y=8*((j*7+index+type)%23)
      rect(x,y,1+j%6,9+(x%31),'#493b2c12')
      if(!downtown)rect(x+2,y+6,8+x%54,1,'#5e4f3d26')
    }
    if(downtown && type===1)masonry(style,rect,fade)
    if (type === 0 && shop) {
      rect(0, 0, 512, 200, awnings[index])
      for (let x = 12; x < 500; x += 100) {
        paintDisplay(ctx,rect,fade,index,x)
      }
      rect(0, 5, 512, 2, '#edd59c')
      rect(0, 43, 512, 2, '#edd59c')
      ctx.font = ['bold 33px Georgia, serif','italic bold 36px Georgia, serif','bold 32px sans-serif'][index%3]
      ctx.textAlign = 'center'
      ctx.fillStyle = '#fff2cd'
      ctx.fillText(stores[index], 256, 36)
      for(const x of [24,413])for(let j=0;j<3;j++)rect(x+j*9,18+j*6,74-j*18,2,'#e6bc81')
    } else if (type === 0) {
      for (const x of [42, 340, 414]) windowPane(x, 46, 56, 98)
      rect(158, 24, 126, 176, trim)
      rect(168, 32, 106, 168, accent)
      rect(175, 38, 92, 27, '#263444')
      for (const x of [178, 224]) {
        rect(x, 75, 40, 111, '#161b2344')
        rect(x + 4, 79, 32, 46, '#64818b')
        rect(x + 4, 131, 32, 48, accent)
      }
      rect(214, 129, 5, 9, '#f4c67d')
      ctx.font = 'bold 12px sans-serif'
      ctx.fillStyle = trim
      ctx.fillText(String(415 + index * 16), 289, 102)
    } else if (type === 1) {
      const n = downtown ? 5 : 4
      for (let i = 0; i < n; i++) windowPane((i + .5) * 512 / n - 32, 30, 64, 120)
    } else if (type === 2) {
      // Use the first 100 pixels for each of the three faces of a bay.
      rect(0, 0, 7, 200, trim)
      rect(93, 0, 7, 200, trim)
      windowPane(14, 26, 72, 113)
      rect(10, 154, 80, 29, trim)
      rect(13, 157, 74, 23, accent)
      rect(16, 160, 68, 17, wall)
    } else if (type === 3) {
      for (const x of [69, 184, 358]) windowPane(x, 40, 46, 86)
    } else {
      rect(0, 0, 512, 200, '#a99c8c')
      for (let y = 0; y < 200; y += 14) {
        rect(0, y, 512, 1.5, '#31283070')
        for (let x=(y%28)*1.5; x<512; x+=43) {
          rect(x,y,1.4,14,'#362a2e55')
          rect(x+1,y+2,41,12,random()<.5 ? '#211b2710' : '#eee1c11b')
        }
      }
      fade(0, 0, 512, 200, '#28252e27', '#211c295e')
    }
    fade(0, 0, 512, 29, '#17182561', '#17182500')
    ctx.restore()
  }
  paintRooms(ctx,rect,fade,index)
  const pixels = ctx.getImageData(0, 0, 512, 1000)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = (random() - .5) * 14
    for (let j = 0; j < 3; j++) pixels.data[i + j] += noise
  }
  ctx.putImageData(pixels, 0, 0)
  rect(0, 1000, 512, 24, '#fff')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// Emit the architecture directly into indexed geometry. A single instanced
// draw covers a whole family of houses, including trim, windows and roof.
function model(index, shop, downtown, random,weather) {
  const style=downtown?skyline[index]:null
  const trim=style?.trim??colors[index][1],accent=style?.accent??colors[index][2]
  let vertices = [], indices = [], uvs = [], rgb = []
  const color = new THREE.Color()
  function face(a, b, c, d, paint, tile = -1, end = 510) {
    const start = vertices.length / 3
    vertices.push(...a, ...b, ...c, ...d)
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
    color.set(paint)
    const under=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])<0
    if(under)color.multiplyScalar(.48)
    for (let i = 0; i < 4; i++){
      // A little grime and shade beneath the upper cornices.
      if(i===2 && tile>0 && tile<4)color.multiplyScalar(.86)
      rgb.push(color.r,color.g,color.b)
    }
    const top = tile < 0 ? 12 / 1024 : 1 - (tile * 200 + 2) / 1024
    const bottom = tile < 0 ? top : top - 196 / 1024
    if (tile < 0) uvs.push(.5,top,.5,top,.5,top,.5,top)
    else uvs.push(2/512, bottom, end/512, bottom, end/512, top, 2/512, top)
  }
  function wall(x, z, x2, z2, y, h, paint, tile, end) {
    face([x,y,z],[x2,y,z2],[x2,y+h,z2],[x,y+h,z],paint,tile,end)
  }
  function box(x, y, z, w, h, d, paint, underside = true) {
    const l = x - w/2, r = x + w/2, f = z + d/2, b = z - d/2
    wall(l,f,r,f,y,h,paint)
    wall(r,f,r,b,y,h,paint)
    wall(r,b,l,b,y,h,paint)
    wall(l,b,l,f,y,h,paint)
    face([l,y+h,f],[r,y+h,f],[r,y+h,b],[l,y+h,b],paint)
    if (underside) face([l,y,b],[r,y,b],[r,y,f],[l,y,f],paint)
  }
  // Thin details only need an outward face and a shaded underside.
  function ledge(x, y, z, w, h, d, paint) {
    const l = x-w/2, r = x+w/2
    wall(l,z,r,z,y,h,paint)
    face([l,y,z-d],[r,y,z-d],[r,y,z],[l,y,z],paint)
  }
  const stories = style?.stories ?? (3 + (index % 3 === 2 ? 1 : 0))
  const rise = style?.rise ?? 3.55
  const plinth = shop ? .12 : .58
  const roof = stories * rise + plinth
  const front = 4.45, back = -5.3, w = 4.91
  const white = '#ffffff'
  const iron = '#353743'
  const bays = !downtown && index !== 4
  const escape = downtown || index === 4
  for (let level = -1; level < stories; level++) {
    const y = level < 0 ? -5 : plinth + level * rise
    const h = level < 0 ? 5 + plinth : rise
    const side = level < 0 ? 4 : downtown ? 1 : 3
    const tile = level < 0 ? 4 : level === 0 ? 0 : bays ? 3 : 1
    // Cooler reflected light in the lower courtyard and at the party
    // walls. The district light still resolves directional sun and shade.
    const flank=downtown?(level<2?'#c1c9ce':'#e7ebed'):white
    const rear=downtown?(level<2?'#b4bec7':'#d2dae0'):white
    wall(-w,front,w,front,y,h,white,tile)
    wall(w,front,w,back,y,h,flank,side)
    wall(w,back,-w,back,y,h,rear,side)
    wall(-w,back,-w,front,y,h,flank,side)
    if (level <= 0) continue
    ledge(0, y - .14, front+.19, 9.93, .19, .22, trim)
    // Narrow masonry string courses continue over the returns. Keep them
    // inside the old cornice to preserve the shell bounds.
    if(level===1 || (downtown && (level+index)%3===0)){
      for(const s of [-1,1]){
        const l=s>0?front:back,r=s>0?back:front
        const x=s*(w+.077)
        wall(x,l,x,r,y-.138,.176,trim)
        face([x,y-.138,r],[x,y-.138,l],[s*w,y-.138,l],[s*w,y-.138,r],accent)
      }
    }
    if (bays) {
      for (const mid of [-2.42, 2.42]) {
        wall(mid-1.88,front,mid-.88,5.29,y,rise,white,2,98)
        wall(mid-.88,5.29,mid+.88,5.29,y,rise,white,2,98)
        wall(mid+.88,5.29,mid+1.88,front,y,rise,white,2,98)
        box(mid,y-.18,4.95,3.7,.22,.99,trim)
        ledge(mid,y+.04,5.4,3.55,.09,.9,accent)
        ledge(mid,y+rise-.35,5.4,3.5,.13,.9,accent)
      }
    }
    if (escape) {
      const x = 1.6
      box(x,y-.09,4.94,3.66,.12,.95,iron)
      ledge(x,y+.93,5.44,3.64,.06,.07,iron)
      for (let i = 0; i <= 10; i++) {
        const left = x-1.8+i*.36
        wall(left,5.4,left+.045,5.4,y,.93,iron)
      }
      if (level > 1) {
        // Join the treads to the stringer and the diagonal handrail.
        for(const lift of [-.09,.76]){
          const a=y-rise+lift
          face([x-1.71,a,5.308],[x+1.65,a+rise,5.308],
            [x+1.65,a+rise+.084,5.308],[x-1.71,a+.084,5.308],iron)
        }
        for (let i = 0; i < 12; i++) {
          ledge(x-1.56+i*.27,y-rise+(i+1)*rise/12,5.28,.3,.07,.67,iron)
        }
      }
    }
  }
  for (const x of [-4.8,4.8]) box(x,plinth,front+.08,.2,stories*rise,.21,trim)
  if (shop) {
    const stripeCount=[16,22,12,16,20,18][index]
    for (let i = 0; i < stripeCount; i++) {
      const l = -4.8+i*9.6/stripeCount, r = l + 9.6/stripeCount
      const paint = index%3===2 || i%2===0 ? awnings[index] : '#ead9b9'
      const y = plinth + rise * .76
      face([l,y-.41,5.5],[r,y-.41,5.5],[r,y,front],[l,y,front],paint)
      wall(l,5.5,r,5.5,y-.6,.19,paint)
    }
    const top=plinth+rise*.76
    face([-4.8,top,front],[4.8,top,front],[4.8,top-.41,5.5],[-4.8,top-.41,5.5],awnings[index])
    wall(-4.8,5.5,4.8,5.5,top-.638,.038,'#efd1a0')
    box(0,plinth-1.4,4.83,9.75,1.4,.8,'#b9aca1',false)
  } else {
    for (let i=0; i<4; i++) box(-.68,plinth-1.55,4.58+i*.24,2.56,1.55-i*.14,.25,'#b6a898',false)
    for (const x of [-2.01,.65]) box(x,plinth-1.55,4.92,.15,1.99,.96,accent,false)
  }
  box(0,roof-.24,-.01,9.99,.35,10.91,trim)
  box(0,roof+.11,-.01,9.94,.14,10.87,accent)
  box(0,roof+.25,-.01,9.98,.14,10.9,trim)
  box(0,roof+.39,-.01,9.37,.035,10.3,'#655e5c',false)
  if (!downtown) {
    for (let i=0; i<15; i++) ledge(-4.67+i*.667,roof-.49,5.43,.17,.31,.38,trim)
    box(-3.87,roof+.39,-2.45,.78,1.63,.91,'#984f3f',false)
    box(-3.87,roof+2,-2.45,.96,.17,1.07,'#baa893')
  } else {
    crown(style,roof+.425,{box,face,wall})
  }
  // A silhouette that stays legible even across the street. Each gable
  // has a recessed panel, two rake boards and a shaded return.
  const paint = colors[index][0]
  function gable(cx, half, peak) {
    const base = roof+.39
    const top = base+peak
    const left = cx-half, right = cx+half
    const slate = '#4e5764'
    face([cx,base,5.19],[right,base,5.19],[cx,top,5.19],[left,base,5.19],paint)
    face([left,base,5.23],[cx,top,5.23],[cx,top,1.4],[left,base,1.4],slate)
    face([cx,top,5.23],[right,base,5.23],[right,base,1.4],[cx,top,1.4],slate)
    for (const [x,y,x2,y2] of [[left,base,cx,top],[cx,top,right,base]]) {
      face([x,y,5.35],[x2,y2,5.35],[x2,y2+.18,5.35],[x,y+.18,5.35],trim)
      face([x,y-.14,5.24],[x2,y2-.14,5.24],[x2,y2,5.24],[x,y,5.24],accent)
    }
    box(cx,base,5.38,half*2,.09,.14,accent)
    box(cx,top,5.29,.1,.65,.12,trim)
    box(cx,top+.48,5.29,.18,.18,.17,accent)
    const cy = base + peak*.42
    for (const [r,z,tint] of [[.42,5.22,trim],[.32,5.24,accent],[.23,5.26,'#3a4956']]) {
      const point = a => [cx+Math.cos(a)*r,cy+Math.sin(a)*r,z]
      for (let i=0;i<6;i++) {
        const a = i*Math.PI/3
        face([cx,cy,z], point(a),point(a+Math.PI/6),point(a+Math.PI/3),tint)
      }
    }
    wall(cx-.035,5.27,cx+.035,5.27,cy-.27,.54,trim)
    wall(cx-.27,5.27,cx+.27,5.27,cy-.035,.07,trim)
  }
  if (bays) {
    if (index === 0 || index === 5) gable(0,4.81,2.86)
    else if (index === 1) gable(2.42,2.37,2.21)
    else if (index === 3) {
      gable(-2.42,2.38,2.1)
      gable(2.42,2.38,2.1)
    }
  }

  function finishGeometry() {
    const mesh = new THREE.BufferGeometry()
    mesh.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    mesh.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
    mesh.setIndex(indices)
    mesh.computeVertexNormals()
    vertices = []; indices = []; uvs = []; rgb = []
    return mesh
  }
  const mesh = finishGeometry()
  const map = facade(index, shop, downtown, random)
  // Raised stops wrap around the textured glazing, which remains at the
  // back of the reveal. Coordinates below follow the actual wall direction.
  function sash(x,z,x2,z2,y,h) {
    const width = Math.hypot(x2-x,z2-z)
    const ux = (x2-x)/width, uz = (z2-z)/width
    const point = (u,v,d) => [x+ux*u-uz*d,y+v,z+uz*u+ux*d]
    function rail(l,b,r,t,d,c) {
      face(point(l,b,d),point(r,b,d),point(r,t,d),point(l,t,d),c)
      face(point(l,b,0),point(r,b,0),point(r,b,d),point(l,b,d),accent)
      face(point(l,t,d),point(r,t,d),point(r,t,0),point(l,t,0),c)
    }
    function stile(u,sign) {
      const a = u-.054, b = u+.054
      face(point(a,0,.097),point(b,0,.097),point(b,h,.097),point(a,h,.097),trim)
      face(point(a,0,0),point(a,0,.097),point(a,h,.097),point(a,h,0),accent)
      face(point(b,0,.097),point(b,0,0),point(b,h,0),point(b,h,.097),accent)
      const l = u+.075*sign
      face(point(l,0,.103),point(l+.019,0,.103),point(l+.019,h,.103),point(l,h,.103),accent)
    }
    stile(0,-1)
    stile(width,1)
    rail(-.14,-.104,width+.14,.018,.17,trim)
    rail(-.092,h-.015,width+.092,h+.08,.114,trim)
    rail(-.164,h+.08,width+.164,h+.151,.169,accent)
    rail(-.18,h+.15,width+.18,h+.21,.21,trim)
    rail(0,h*.6,width,h*.64,.043,trim)
    const mid = width*.5
    face(point(mid-.017,0,.035),point(mid+.017,0,.035),
      point(mid+.017,h,.035),point(mid-.017,h,.035),trim)
  }
  if (!shop) {
    for (const u of [42,340,414]) {
      const x = -w + 2*w*u/512
      sash(x,front,x+2*w*56/512,front,plinth+rise*.27,rise*.51)
    }
    // Layered timber portico, brass handles and gaslight housings.
    for (const x of [-1.86,.53]) {
      box(x,plinth,4.61,.21,2.99,.31,trim)
      box(x,plinth,4.62,.32,.56,.35,accent)
      box(x,plinth+.56,4.62,.38,.11,.41,trim)
      box(x,plinth+2.78,4.65,.4,.22,.43,trim)
      box(x,plinth+.75,4.78,.077,1.91,.035,accent)
      const lamp = x < 0 ? x-.54 : x+.58
      box(lamp,plinth+1.65,4.58,.13,.48,.27,iron)
      box(lamp,plinth+1.73,4.78,.17,.29,.17,'#ffd49b')
      box(lamp,plinth+2,4.78,.26,.081,.26,iron)
      box(lamp,plinth+1.68,4.78,.24,.05,.24,iron)
      box(x,plinth-.6,5.33,.21,1.33,.2,trim)
      box(x,plinth+.7,5.33,.26,.1,.24,accent)
      box(x,plinth+.8,5.33,.14,.11,.14,trim)
      box(x,plinth+.63,5,.096,.084,.71,accent)
      for (let i=0; i<4; i++) box(x,plinth-.37,4.8+i*.14,.056,1,.06,iron)
    }
    box(-.663,plinth+2.97,4.72,2.99,.17,.63,accent)
    box(-.663,plinth+3.14,4.75,3.23,.115,.74,trim)
    for (const x of [-.78,-.55]) box(x,plinth+.99,4.49,.048,.27,.077,'#eead56')
    for (let step=0;step<4;step++) {
      box(-.68,plinth-.04-step*.14,4.58+.24*step,2.49,.05,.31,'#e0d7c7',false)
    }
  } else {
    const bronze='#c8a070'
    const top=plinth+rise*.76
    // A recessed sign fascia between raised mouldings. The jambs carry
    // the display bases, leaded transoms and projecting fabric shade.
    for(const y of [top+.041,plinth+rise-.24])box(0,y,4.505,9.37,.065,.167,accent)
    for(const y of [top+.053,plinth+rise-.219])ledge(0,y,4.596,9.39,.019,.08,bronze)
    box(0,top-.564,5.447,9.41,.067,.059,iron)
    for (let i=0;i<6;i++) {
      const x = -4.78 + i*1.914
      box(x,plinth,4.51,.105,rise*.73,.18,trim)
      box(x,plinth,4.55,.21,rise*.15,.22,accent)
      box(x,top-.591,4.971,.044,.053,.932,iron)
      box(x,top-.315,4.569,.176,.123,.226,accent)
      if(i<5 && i!==2){
        const mid=x+.957
        box(mid,plinth+rise*.094,4.531,1.838,.103,.21,trim)
        box(mid,plinth+rise*.557,4.51,1.838,.054,.168,accent)
        box(mid,plinth+rise*.12,4.493,.044,rise*.433,.116,bronze)
      }
    }
    // Recessed paneled shop door, pull handle and a projecting sign.
    for (const x of [-.73,.73]) box(x,plinth,4.59,.104,2.31,.14,accent)
    box(0,plinth+2.25,4.592,1.55,.12,.14,accent)
    box(.5,plinth+.87,4.65,.054,.52,.084,'#d5ac79')
    box(-4.44,plinth+3.34,4.97,.08,.07,1.16,iron)
    box(-4.44,plinth+2.47,5.09,.17,.81,.81,accent)
    box(-4.44,plinth+2.55,5.09,.18,.65,.65,trim)
    box(-4.44,plinth+2.66,5.09,.19,.43,.43,awnings[index])
  }
  for (let i=1;i<stories;i++) {
    const y = plinth + i * rise
    if (bays) {
      for (const mid of [-2.42,2.42]) {
        const base = y+rise*.301
        sash(mid-1.76,4.551,mid-1.005,5.185,base,rise*.57)
        sash(mid-.66,5.29,mid+.66,5.29,base,rise*.57)
        sash(mid+1.005,5.185,mid+1.76,4.551,base,rise*.57)
        for (const x of [mid-.885,mid+.885]) {
          box(x,y+.09,5.29,.115,rise-.29,.156,trim)
          box(x,y+.13,5.32,.168,.26,.192,accent)
          box(x,y+rise-.59,5.31,.178,.21,.18,accent)
          box(x,y+rise-.41,5.31,.21,.094,.21,trim)
        }
        box(mid,y+.167,5.33,1.53,.093,.104,trim)
        // Floral medallion and corbels above the angled bays.
        const cy = y+.56
        face([mid,cy-.24,5.336],[mid+.31,cy,5.336],[mid,cy+.24,5.336],[mid-.31,cy,5.336],trim)
        face([mid,cy-.137,5.343],[mid+.19,cy,5.343],[mid,cy+.137,5.343],[mid-.19,cy,5.343],accent)
        for (const x of [mid-.71,mid+.71]) {
          box(x,y-.61,4.99,.21,.47,.69,accent)
          box(x,y-.49,5.04,.28,.24,.75,trim)
        }
      }
    } else {
      const count = downtown ? 5 : 4
      for (let j=0; j<count; j++) {
        const x = -w + (j+.5)*2*w/count
        sash(x-.61,front,x+.61,front,y+rise*.25,rise*.6)
      }
    }
  }
  // Windows wrap around the block corners, which are visible at intersections.
  for (const sign of [-1,1]) {
    for (let i=0;i<stories;i++) {
      const y = plinth + i*rise
      const centers = downtown ? [.1,.3,.5,.7,.9] : [.18,.405,.745]
      for (const u of centers) {
        const z = sign > 0 ? front - (front-back)*u : back + (front-back)*u
        const span = downtown ? .61 : .441
        sash(sign*w,z+span*sign,sign*w,z-span*sign,y+(downtown ? .25 : .37)*rise,(downtown ? .6 : .43)*rise)
      }
    }
  }
  const detail = finishGeometry()
  return {mesh, detail, roof, material:weatheredPaint(cityMaterial(map,shop,downtown,plinth,rise,weather))}
}

// One compact stream per draw. The light stream can also hold a CPU-only
// suffix for reflections, so track changes within the drawn prefix only.
// A mirror or a probe can prepare a stream before WebGL consumes its edits.
function stream(mesh) {
  const order=[]
  let first=Infinity, last=-1, previous=0
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.count=0
  function append(matrix){
    const i=mesh.count++
    if(order[i]===matrix)return
    order[i]=matrix
    mesh.setMatrixAt(i,matrix)
    if(i<first)first=i
    last=i
  }
  function finish(draw=mesh.count){
    // A former probe-only slot entering the prefix may already contain the
    // right CPU matrix even though that slot hasn't reached the GPU yet.
    if(draw>previous){
      first=Math.min(first,previous)
      last=draw-1
    }
    if(first<draw){
      const attr=mesh.instanceMatrix
      let start=first*16, end=Math.min(last+1,draw)*16
      const pending=attr.updateRanges[0]
      if(pending){
        start=Math.min(start,pending.start)
        end=Math.max(end,pending.start+pending.count)
        attr.clearUpdateRanges()
      }
      attr.addUpdateRange(start,end-start)
      attr.needsUpdate=true
    }
    previous=draw
    first=Infinity
    last=-1
    mesh.visible=mesh.count>0
  }
  return {append,finish}
}

// Three builds the camera list before rendering shadows and syncs instance
// buffers once per object per frame. Separate buffers let the camera reject
// even nearby occluded plots while the light uses its own conservative list.
function buildingPasses(scene,view,geometry,material,capacity) {
  const source=new THREE.InstancedMesh(geometry,material,capacity)
  const color=new THREE.InstancedMesh(geometry,material,capacity)
  const light=stream(source), eye=stream(color)
  let casters=0, total=0
  // WebGLShadowMap passes the directional light's own frustum. Rejecting
  // the parent in the camera pass still traverses its color child.
  source.intersectsFrustum=frustum=>casters>0 && frustum===view.shadow
  source.onBeforeShadow=()=>{source.count=casters}
  source.onAfterShadow=()=>{source.count=total}
  source.receiveShadow=color.receiveShadow=true
  color.frustumCulled=false
  color.layers=source.layers // shoreline enables the bay layer on wharf shells
  source.add(color)
  scene.add(source)
  function reset(){
    source.count=color.count=0
  }
  function finish(count=source.count){
    casters=count
    total=source.count
    light.finish(count)
    eye.finish()
    source.visible ||= color.visible
  }
  return {source,reset,visible:eye.append,collect:light.append,finish}
}

export function buildings(scene, plots, height) {
  let state = 301
  const random = () => (state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296
  const sets = new Map()
  function nearby(items,x,z,radius){
    return items?.some(({elements:e})=>(x-e[12])**2+(z-e[14])**2<radius**2)
  }
  const hill = {
    40: {[-40]:3,[-30]:2,[-20]:0,20:1,30:5,40:3},
    30: {[-40]:5,[-20]:3,20:4,40:0},
    20: {[-40]:2,[-30]:0,[-20]:1,20:5,30:4,40:0}
  }
  let paint,wharfPaint,cornerPaint
  const reflections = new THREE.Uniform(null)
  for (const plot of plots) {
    const downtown = !!plot.downtown, shop = !!plot.shop
    const {x,z,angle} = plot
    const residential = !shop && !downtown
    const sin = Math.sin(angle), cos = Math.cos(angle)
    let index = hill[Math.round(z)]?.[Math.round(x)]
    if (index === undefined && residential && height && Math.abs(sin)>.9) {
      // On the steep side streets the high end of the frontage can be
      // over two metres above the low end. Give the entrance the high end.
      const rise = (height(x,z-4)-height(x,z+4))*sin
      if (Math.abs(rise)>1.3) {
        const choices = rise>0 ? [1,4,5] : [0,2,3]
        index = choices[Math.floor(random()*choices.length)]
      }
    }
    index ??= downtown && !shop ? 6 + Math.floor(random()*2) : Math.floor(random()*6)
    // Select the regular plot first to preserve the seeded placement of
    // houses elsewhere. Waterfront gables run perpendicular to the shore.
    if(plot.vacant || (shop && cafeAddress(x,z)) || (downtown && jadeAddress(x,z)))continue
    const market = shop && !downtown ? wharfShop(x,z) : undefined
    if (market !== undefined) {
      const key = 40+market
      if (!sets.has(key)) sets.set(key,{index:market,shop:true,wharf:true,items:[]})
      const facing = z < -265 ? Math.PI : 0
      const y = height ? height(x,z+Math.cos(facing)*4.1)+.15 : plot.y
      sets.get(key).items.push(new THREE.Matrix4().makeRotationY(facing).setPosition(x,y,z))
      continue
    }
    const address=cornerAddress(x,z)
    if(address>=0){
      const key=50+address
      if(!sets.has(key))sets.set(key,{index:address,shop:true,corner:true,items:[]})
      sets.get(key).items.push(cornerMatrix(plot,height))
      continue
    }
    // Keep the stepped limestone crown as a local high point. On nearby
    // lots use a mansard or a shorter office instead of repeating it on
    // the same ridge. Preserve the random stream for all other addresses.
    const family=10*Number(shop)+20*Number(downtown)
    if(downtown && shop && index===5 && nearby(sets.get(family+5)?.items,x,z,83))
      index=nearby(sets.get(family+2)?.items,x,z,22)?1:2
    if(downtown && !shop && index===7 && nearby(sets.get(family+7)?.items,x,z,19))index=6
    const authored=plot.authored
    if(authored)index=authored.index
    const key=index+family
    if (!sets.has(key)) sets.set(key, {index, downtown, shop, items:[]})
    // Anchor each level building at the bottom step, not the middle of
    // its footprint. A stone skirt extends down to meet sloped sidewalks.
    const door = shop ? 0 : residential ? houses[index].door : -.68
    const stoop = residential ? 5.55 : 5.38
    const sx = x + sin*stoop + cos*door
    const sz = z + cos*stoop - sin*door
    const y = height ? height(sx,sz)+.16 : plot.y
    const matrix = new THREE.Matrix4().makeRotationY(angle).setPosition(x,y,z)
    // Slightly different floor heights on adjacent lots sharing one mesh.
    // The light, probe and occlusion boxes all use this same transform.
    if(authored){
      matrix.makeRotationY(authored.angle)
      matrix.scale(new THREE.Vector3(authored.scale,1,1))
      matrix.setPosition(authored.x,authored.y,authored.z)
    }
    if(downtown)matrix.elements[5]=1+.054*Math.sin(1.417*x+.517*z)
    sets.get(key).items.push(matrix)
  }
  const shadows = height && contactShadows(sets.values(),height)
  if (shadows) scene.add(shadows)
  const cullContact=shadows && tileIndices(shadows.geometry)
  const view=staticView(scene)
  const batches = []
  for (const {index, downtown, shop, items, wharf, corner} of sets.values()) {
    const {mesh, detail, material, roof} = wharf
      ? marketShed(index,wharfPaint ??= wharfMaterial())
      : corner
      ? cornerShop(index,cornerPaint ??= shopMaterial(scene.userData.streetEnv))
      : shop || downtown
      ? model(index, shop, downtown, random,scene.userData.weather)
      : victorian(index, paint ??= weatheredPaint(houseMaterial(houses,scene.userData.streetEnv,reflections)))
    const shell=buildingPasses(scene,view,mesh,material,items.length)
    const group=shell.source
    group.userData.streetReflection = true
    if(wharf)group.userData.bayReflection=true
    const near=buildingPasses(scene,view,detail,material,items.length)
    mesh.computeBoundingBox()
    detail.computeBoundingBox()
    // Each model has four opaque vertical walls below the eaves. Exclude
    // projections such as awnings, bay windows, trim and gables.
    const [w,back,front,base,top]=wharf ? [4.69,-4.74,3.15,-.9,4.9]
      : corner ? [3.55,-4.95,3.55,-2.9,roof-.1]
      : shop || downtown ? [4.91,-5.3,4.45,-4.9,roof-.1]
      : [4.99,-5.03,3.46,-4.9,1+3*houses[index].rise]
    const wall=new THREE.Box3(new THREE.Vector3(-w,base,back),new THREE.Vector3(w,top,front))
    const instances=items.map(matrix=>{
      // Only cardinal rotations keep the four surfaces on the box planes.
      const e=matrix.elements
      if(Math.abs(e[0]*e[8])<1e-8)view.walls.push(wall.clone().applyMatrix4(matrix))
      return {matrix,box:mesh.boundingBox.clone().applyMatrix4(matrix).expandByScalar(.01),
        trim:detail.boundingBox.clone().applyMatrix4(matrix).expandByScalar(.01)}
    })
    batches.push({shell,near,group,items,instances,index,shop,downtown,wharf,corner,roof})
  }
  const roofs=height&&roofline(batches)
  if(roofs)scene.add(roofs)
  const cullRoofs=roofs&&tileIndices(roofs.geometry)
  if (paint && scene.userData.streetEnv && scene.userData.sunDirection) {
    reflections.value = streetElevations(batches,scene.userData.sunPath?.[0] ?? scene.userData.sunDirection)
  }

  const previous = scene.onBeforeRender
  scene.onBeforeRender = function(renderer, scene, camera, ...rest) {
    previous.call(this, renderer, scene, camera, ...rest)
    const {x,z} = camera.position
    const {name,detailRadius,detailShadows} = scene.userData.graphics
    // The underwater camera uses only the wharf layer. Land walls below
    // grade aren't valid occluders for an eye mirrored across the water.
    const bay=!camera.layers.isEnabled(0)
    if(!bay && cullContact)cullContact(view)
    if(!bay && cullRoofs)cullRoofs(view)
    for (const batch of batches) {
      const {shell,near,group,instances}=batch
      if(bay && !group.layers.test(camera.layers))continue
      shell.reset()
      near.reset()
      for(const plot of instances){
        const {matrix,box,trim}=plot
        const e=matrix.elements
        const distanceSq=(x-e[12])**2+(z-e[14])**2
        const close=distanceSq<=100**2
        const visible=bay || view.intersectsBox(box)
        if(close && view.shadow?.intersectsBox(box)){
          shell.collect(matrix)
          if(visible)shell.visible(matrix)
          plot.pass=0
        }else{
          plot.pass=visible ? 1 : name==='max' && close ? 2 : 0
        }
        if(bay || distanceSq >= detailRadius**2)continue
        if(view.intersectsBox(trim))near.visible(matrix)
        if(detailShadows && view.shadow?.intersectsBox(trim))near.collect(matrix)
      }
      // Preserve the stable caster-first order of both views. Vehicles and
      // wet streets read the whole shell stream, including hidden neighbors.
      const casters=group.count
      for(const plot of instances)if(plot.pass){
        shell.collect(plot.matrix)
        if(plot.pass===1)shell.visible(plot.matrix)
      }
      group.castShadow=casters>0
      near.source.castShadow=detailShadows
      shell.finish(casters)
      near.finish()
    }
  }
}
