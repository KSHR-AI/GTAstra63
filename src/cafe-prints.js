import * as T from 'three'
import {lightPaper} from './cafe-light.js'

// Signwriter's capitals. The cap height is fixed while the side bearings
// vary, so the four different names can share the same line length.
const caps={
  A:'M0 68L19 2H22L41 68M8 46H33',
  B:'M5 72V0M5 5H21A15 15 0 0 1 21 35H5M21 35A16 16 0 0 1 21 67H5',
  C:'M37 23V20A16 16 0 0 0 5 20V51A16 16 0 0 0 37 51V48',
  D:'M5 67V5H18Q38 5 38 26V46Q38 67 18 67Z',
  E:'M36 5H5V67H36M5 35H31',
  G:'M37 22V20A16 16 0 0 0 5 20V51A16 16 0 0 0 37 51V38H21',
  H:'M5 0V72M37 0V72M5 35H37',I:'M5 0V72',L:'M5 0V67H35',
  M:'M5 72V5H7L24 47L41 5H43V72',N:'M5 72V5H6L36 67H37V0',
  O:'M5 21A16 16 0 0 1 37 21V51A16 16 0 0 1 5 51Z',
  R:'M5 72V5H20A17 17 0 0 1 20 39H5M21 39L39 71',
  S:'M36 21C36 -2 5 0 5 19C5 37 37 34 37 52C37 73 4 72 4 50',
  T:'M0 5H40M20 5V72',W:'M3 1L14 67H16L28 22L40 67H42L53 1',
  Y:'M2 2L20 36L38 2M20 36V72'
}

function paint(){
  const canvas=document.createElement('canvas')
  canvas.width=1200
  canvas.height=1536
  const c=canvas.getContext('2d',{willReadFrequently:true})
  const cream='#fbe7bb',blue='#182f42',rust='#be3c27',gold='#eba54f',jade='#164545'
  let seed=1937
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  function rect(ink,x,y,w,h){
    c.fillStyle=ink
    c.fillRect(x,y,w,h)
  }
  function path(ink,d,width=0){
    if(width){
      c.strokeStyle=ink
      c.lineWidth=width
      c.stroke(new Path2D(d))
    }else{
      c.fillStyle=ink
      c.fill(new Path2D(d))
    }
  }
  function disc(ink,x,y,r){
    c.fillStyle=ink
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    c.fill()
  }
  function wash(top,bottom,h){
    const g=c.createLinearGradient(0,0,0,h)
    g.addColorStop(0,top)
    g.addColorStop(1,bottom)
    rect(g,0,0,600,640)
  }
  function at(x,y,k,draw){
    c.save()
    c.translate(x,y)
    c.scale(k,k)
    draw()
    c.restore()
  }
  function ripples(y,h,light,dark){
    for(let i=0;i<122;i++){
      const d=random(),x=random()*600
      rect(i%3?light:dark,x,y+d*h,random()*(12+56*d)+3,1+d*3)
    }
  }
  function gull(x,y,k){
    at(x,y,k,()=>path(blue,'M0 0Q21 -2 30 9Q43 -2 59 1Q38 5 30 17Q19 5 0 0'))
  }
  function title(name,ink){
    const advance=ch=>({I:17,' ':24,M:57,W:64,T:45,Y:45,L:42,E:42}[ch]||50)
    const width=Array.from(name).reduce((n,ch)=>n+advance(ch),-8)
    c.save()
    c.translate(56,630)
    c.scale(488/width,.84)
    for(const ch of name){
      if(ch!==' ')path(ink,caps[ch],10)
      c.translate(advance(ch),0)
    }
    c.restore()
  }

  // From the south headland. Each span follows its own parabola, with
  // shorter suspenders at midspan and a second cable on the far rail.
  function gate(){
    const violet='#6e3540',sea='#23768a'
    wash('#528ba0','#f4bb73',328)
    disc(cream,401,183,95)
    path('#f4d5a1','M600 115L444 128L541 132L384 153H600M0 259L274 229L209 241H359L0 276')
    path('#82718a','M0 326L121 272L204 309L284 286L358 323L487 257L549 266L600 242V431H0')
    path('#425e73','M0 381L108 310L263 346L357 391L481 324L525 336L600 289V437H0')
    rect(sea,0,418,600,222)
    ripples(418,222,'#6ba7a5',blue)
    path(cream,'M366 431H445L398 437H459L354 450L411 452L324 462H430L379 468H444L498 446H471L502 429')
    const deck=x=>438-.102*x
    function tower(x,k){
      at(x,deck(x),k,()=>{
        rect(violet,-64,72,128,25)
        rect('#c37b5d',-64,72,110,8)
        for(const s of [-1,1]){
          const u=s*39
          rect(violet,u-16,-339,34,418)
          rect(rust,u-16,-339,23,418)
          rect('#ff8a4d',u+4,-339,4,416)
          rect(violet,u-12,-320,4,388)
          rect(rust,u-11,-348,22,10)
          rect(gold,u+1,-354,4,10)
        }
        for(const y of [-323,-282,-217,-123,-19,47]){
          rect(violet,-25,y,51,20)
          rect(rust,-30,y,56,13)
          rect('#fb7744',-30,y,56,3)
        }
      })
    }
    tower(477,.33)
    for(const shift of [31,-38]){
      const cable=x=>{
        const t=(x-159)/318
        return 85+185*t+681*t*(1-t)
      }
      for(let i=0;i<=32;i++){
        const x=159+318*i/32,u=x+shift*(1-.67*i/32)
        path(violet,'M'+u+' '+cable(x)+'V'+deck(u),1.6)
      }
      const start=159+shift,end=477+.33*shift
      path(violet,`M-5 360Q65 288 ${start} 85Q${(start+end)/2} 518 ${end} 270Q527 356 610 359`,5)
    }
    path(violet,'M0 434L600 374V385L0 471')
    path('#e6512c','M0 433L600 372V378L0 447')
    tower(159,1)
    path(cream,'M307 422L300 516H254ZM311 445L346 517H310Z')
    path(blue,'M244 521H354L333 533H263Z')
    path('#bb643e','M0 426L77 478L123 512L218 557L256 591L358 640H0')
    path(blue,'M0 437L53 474L93 537L155 541L120 553L234 608L274 607L345 640H0M600 543L551 565L509 596L418 640H600')
    gull(278,81,.69)
    gull(343,57,.45)
  }

  function hyde(){
    const pine='#113b40',wine='#742635'
    wash('#3c8790','#fbcd89',241)
    disc(cream,273,123,65)
    path('#65808a','M0 183L147 137L253 193L404 131L496 145L600 84V250H0')
    rect('#3d9897',0,213,600,139)
    ripples(216,106,'#96b7a1','#217178')
    // Alcatraz, the light and the long cellhouse behind the parade ground.
    at(120,55,.75,()=>{
      path(pine,'M190 249L226 236H243V227H299L329 240L373 249')
      rect(cream,241,219,57,12)
      rect(pine,273,222,25,9)
      rect(cream,225,204,6,32)
      rect(pine,223,201,10,5)
    })
    path('#e7ad61','M0 238L193 307H364L600 231V640H0')
    path('#bf7044','M-5 365L182 319L147 358L376 374L600 483V640H0')
    path(pine,'M0 36L75 74V153L138 174V219L198 246V327L0 469')
    // Steps in the street wall and the long morning shadows of the cornices.
    for(let j=0;j<6;j++){
      const k=1.38**j
      at(331+37*k,310+22*k,k,()=>{
        rect(j%2?'#dc7042':'#f5c584',0,-67,24,71)
        path(jade,'M24 -67L51 -59V9L24 4M0 -18L24 -11V-5L0 -15')
        rect(pine,-2,-68,30,5)
        for(let v=0;v<3;v++)for(const u of [3,13])rect(pine,u,-58+20*v,7,12)
        rect(cream,-1,-37,26,2)
      })
    }
    path(pine,'M600 382L362 357L415 409L521 444L311 443L600 590')
    for(const dx of [-240,-146,-66,42,141,252]){
      const x=287+dx
      path(pine,`M${287+dx*.055} 306L${x} 640H${x+10}`)
      path(cream,`M${287+dx*.055} 306L${x-4} 640H${x}`)
    }
    path(pine,'M600 640L347 484L72 478L42 535L217 640')
    // Near cable car in three-quarter view, with open end, clerestory
    // roof, brass stanchions and the suspended running board.
    path(pine,'M58 228L256 235L344 305V469L257 555L52 534Z')
    path(rust,'M60 390L259 404V522L60 502M264 403L339 376V441L264 512')
    path(wine,'M68 422L248 436V511L68 494M264 416L340 384V426L264 490')
    path(cream,'M62 252L257 264V410L62 394M266 267L336 310V377L266 406')
    for(let i=0;i<4;i++){
      rect(pine,73+46*i,287+i*3,36,95)
      rect('#49777a',73+46*i,298+i*3,32,50)
      path(cream,`M${74+i*46} ${332+i*3}l31 -29v11l-31 29`)
    }
    for(let i=0;i<4;i++)rect(pine,269+i*17,288+i*8,13,102-i*14)
    path(gold,'M46 235L265 244L350 309L337 318L257 262L46 253M49 499L260 520L347 441L347 454L263 533L49 513')
    path(wine,'M34 225L74 209L88 190L222 194L244 212L304 237L360 305L342 309L262 247L34 237')
    path(cream,'M78 208L91 199L219 203L232 215Z')
    rect(pine,91,263,126,19)
    c.fillStyle=cream
    c.font='bold 16px sans-serif'
    c.textAlign='center'
    c.fillText('H Y D E',154,278)
    disc(pine,158,456,25)
    disc(gold,158,456,19)
    disc(cream,158,456,13)
    c.fillText('63',218,485)
    // Motorman's cap, iron guard bars, handrails and the slatted fender.
    path(pine,'M168 351L169 323L177 311L192 314L194 340L203 351')
    path(blue,'M168 325L163 313L183 307L195 311L195 322L186 319L155 329')
    path(gold,'M63 368L255 380M73 423V470M248 435V482M266 425V495',4)
    path(pine,'M44 544L70 509L236 524L248 558')
    for(let x=67;x<230;x+=14)path('#6c7e74',`M${x} ${511+x*.086}l-7 27`,3)
    path(pine,'M32 542L248 560L258 573L31 553')
    path(pine,'M562 60H582L569 465H560M518 94H600V102H518')
    path(pine,'M0 50Q365 220 566 89M0 123Q328 255 471 180Q528 133 569 94',3)
    gull(308,64,.56)
  }

  function coit(){
    const night='#22243c',dusk='#554369',rose='#b85e60'
    wash('#18365b','#de7f68',432)
    disc(cream,140,140,70)
    path('#b28190','M0 177L138 158L97 170L246 168L0 197M600 189L412 207H543L300 232H600')
    for(let i=0;i<32;i++)disc(cream,random()*600,random()*128,random()*1.8)
    path(dusk,'M0 394L71 341L104 348L193 297L289 333L403 312L562 354L600 340V640H0')
    rect('#a56b78',0,390,600,120)
    ripples(391,106,gold,dusk)
    // Pale cast concrete with alternating recessed flutes. The illuminated
    // edges of the west face stop at the deep openings of the lantern.
    path(night,'M305 407L315 177L306 154L305 97L320 80L377 73L411 88L416 150L410 167L449 393')
    path('#f3bc7c','M302 411L315 171L307 155L305 92L343 75L382 73L386 152L379 171L399 398')
    path(cream,'M303 393L317 169L334 165L326 390M305 95L343 79L344 152L308 160')
    path(rose,'M361 388L358 165L374 159L386 383M343 166L350 165L349 385L337 388')
    path(dusk,'M388 170L395 169L420 377L404 386M401 165L405 160L436 391L426 391')
    path(night,'M309 159L350 147L409 145L386 153L351 154')
    for(const [x,y,w] of [[311,113,8],[326,107,9],[345,100,12],[369,97,14],[394,102,10]]){
      rect(x>390?gold:night,x,y,w,34)
      disc(x>390?gold:night,x+w/2,y,w/2)
    }
    path(night,'M0 551L129 436L201 414L285 351L406 321L551 415L600 434V640H0')
    // Cypress silhouettes and stepped, bay-windowed houses.
    for(const [x,y,k] of [[301,334,.48],[403,312,.53],[190,327,.94],[513,285,1.5],[44,366,.75]]){
      at(x,y,k,()=>path(night,'M-3 150L-4 57L-31 26L-76 32L-52 17L-66 16L-20 4L61 0L76 14L42 17L55 21L4 25L-11 43L3 71L22 50L20 42L67 33L88 45L72 44L44 60L29 56L7 78L7 150'))
    }
    for(let row=0;row<3;row++)for(let j=-1;j<7;j++){
      const x=110*j+48*row,y=386+Math.abs(x-342)*.39+row*94
      at(x,y,1,()=>{
        rect(j%2?rose:dusk,0,0,99,159)
        path(night,'M86 0L128 9V152H86M6 31L23 27V100L6 95M45 31L62 27V100L45 95')
        rect('#ed9266',-3,0,90,6)
        rect(night,-4,6,90,9)
        for(const b of [23,62]){
          rect(j%2?'#d87b65':'#786189',b,27,25,72)
          for(let i=0;i<3;i++)rect(random()<.37?gold:night,b+4,32+i*22,16,15)
        }
      })
    }
    path(night,'M0 517L81 548L212 587L267 633L433 548L561 503L600 574V640H0')
  }

  function ferry(){
    const spruce='#193943',sea='#367472',ochre='#d27a39'
    wash('#eda550','#f9dab2',378)
    disc(cream,384,193,121)
    path('#d47849','M0 91L262 119L78 115L198 136L0 117M600 254L369 263L454 274L600 266')
    path('#928378','M0 303L44 262L113 290L150 270L278 310L334 294L380 325L486 271L600 327V469H0')
    for(let i=0;i<25;i++){
      const x=24*i,y=320+random()*55
      rect('#865957',x,y,26,109)
      rect(ochre,x,y,8,99)
    }
    // The clock tower rises behind the long arcade of the Ferry Building.
    rect(spruce,0,369,600,84)
    rect('#e7b576',0,376,600,48)
    for(let x=1;x<600;x+=27){
      disc(spruce,x,400,10)
      rect(spruce,x-10,400,20,29)
    }
    path(spruce,'M85 414H238V357L208 349V179L212 167V137L187 117L170 48L151 117L113 137V166L118 174V346L85 357')
    path('#edbe80','M154 344V172L151 162V141L187 117L211 137V165L203 173V349')
    path(cream,'M158 345H167V177H158M194 345H200V176H194')
    rect('#477677',126,185,5,152)
    rect('#477677',141,185,4,152)
    rect(spruce,167,20,3,43)
    path(rust,'M169 21L207 28L169 34')
    for(const x of [163,179,195]){
      rect(spruce,x-5,140,10,20)
      disc(spruce,x,140,5)
    }
    disc(spruce,179,207,20)
    disc(cream,179,207,17)
    path(spruce,'M168 201L179 207L185 194',3)
    rect(sea,0,441,600,199)
    ripples(445,195,'#86b7a1',spruce)
    path(ochre,'M169 443L233 453L165 460L263 469L123 478L208 487L98 501L170 511L41 532L148 541L0 574V478L135 460L42 451')
    // Steamer coming alongside, light just catching the bow and wake.
    path('#946059','M431 228C399 174 302 204 245 156Q221 148 187 156Q207 136 230 146Q214 125 167 125Q207 113 242 128C275 102 327 155 348 148Q402 142 445 222')
    path(spruce,'M195 464L446 448L625 480V518L291 556Q247 540 195 464')
    path(rust,'M228 498L288 528L600 500V520L287 557L245 532')
    path(cream,'M212 462L295 468L616 449V474L289 484M268 460L286 385L591 365L615 457')
    path(spruce,'M243 410L276 374L613 346V366L287 393M337 364L346 309H568L584 347')
    path(cream,'M341 315L452 300L584 305V319L355 325')
    for(let i=0;i<10;i++){
      rect(spruce,301+31*i,401-i*2,18,36)
      rect(ochre,303+31*i,403-i*2,5,28)
    }
    rect(spruce,423,215,43,91)
    rect(rust,429,239,34,58)
    rect(gold,449,239,13,58)
    path(spruce,'M351 365V194M304 271L387 266M528 361V225',5)
    path(spruce,'M213 453L351 207L524 347L528 229L601 347M346 224L267 410',2)
    path(cream,'M161 511L238 534L276 550L486 541L332 560L542 550L281 574L237 553L175 550L211 541')
    path(blue,'M0 406H54L67 616L600 547V568L0 654M107 569H163V640H107')
    gull(498,81,.94)
    gull(451,115,.56)
  }

  const prints=[
    [gate,'GOLDEN GATE',cream,blue,rust],
    [coit,'COIT TOWER','#22243c',cream,gold],
    [hyde,'HYDE STREET',jade,cream,gold],
    [ferry,'EMBARCADERO',cream,jade,rust]
  ]
  c.lineJoin='bevel'
  for(const [i,[scene,name,ground,ink,accent]] of prints.entries()){
    c.save()
    c.translate(i%2*600,Math.floor(i/2)*768)
    rect('#efd9ae',0,0,600,768)
    rect('#ac8059',22,22,556,724)
    rect(ground,24,24,552,720)
    c.save()
    c.translate(24,24)
    c.scale(.92,.92)
    c.beginPath()
    c.rect(0,0,600,640)
    c.clip()
    scene()
    c.restore()
    title(name,ink)
    c.fillStyle=accent
    c.font='bold 17px Georgia,serif'
    c.textAlign='center'
    c.fillText('S A N   F R A N C I S C O',300,723)
    rect(accent,58,716,105,2)
    rect(accent,437,716,105,2)
    c.restore()
  }
  // Print a translucent screen of paper fibres over all four colour plates.
  // Use a small transient tile instead of reading the whole atlas back.
  if(c.createPattern&&c.createImageData){
    const tile=document.createElement('canvas')
    tile.width=tile.height=192
    const t=tile.getContext('2d',{willReadFrequently:true})
    const image=t.createImageData(192,192),pixels=image.data
    for(let i=0;i<pixels.length;i+=4){
      const light=random()>.5
      pixels[i]=light?251:63
      pixels[i+1]=light?222:33
      pixels[i+2]=light?163:31
      pixels[i+3]=random()**3*42+(random()<.012?68:0)
    }
    t.putImageData(image,0,0)
    rect(c.createPattern(tile,'repeat'),0,0,canvas.width,canvas.height)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  map.name='Four views of San Francisco'
  return map
}

export function cafePrints(kit){
  const positions=[],uv=[],indices=[]
  for(const side of [-1,1])for(const z of [-1.82,-3.43]){
    const y=2.23
    // Walnut backing, raised rail and a narrow brass slip inside the rebate.
    kit.box('wood',0x321a14,side*4.8,y,z,.046,1.32,1.04)
    for(const s of [-1,1]){
      kit.box('wood',0x814425,side*4.771,y,z+s*.498,.036,1.32,.044)
      kit.box('wood',0x814425,side*4.771,y+s*.638,z,.036,.044,.952)
      kit.box('brass',0xd69446,side*4.757,y,z+s*.472,.012,1.232,.01)
      kit.box('brass',0xd69446,side*4.757,y+s*.612,z,.012,.01,.934)
    }
    // Place the paper behind the slip. The winding and lettering reverse
    // together on the opposite wall, giving each print an inward normal.
    const start=positions.length/3
    const col=z<-2?1:0,row=side<0?1:0
    for(const v of [0,1])for(const u of [0,1]){
      positions.push(side*4.77,y+(v-.5)*1.222,z+side*(u-.5)*.942)
      uv.push((col+.012+.976*u)/2,(row+.01+.98*v)/2)
    }
    indices.push(start,start+1,start+3,start,start+3,start+2)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const map=typeof document==='undefined'||typeof Path2D==='undefined'?null:paint()
  const material=new T.MeshStandardMaterial({map,roughness:.91,emissiveMap:map,
    emissive:0xffefd5,emissiveIntensity:.14})
  const prints=new T.Mesh(geometry,material)
  material.onBeforeCompile=lightPaper
  prints.name='Sunset Coffee • travel lithographs'
  prints.receiveShadow=true
  kit.root.add(prints)
}
