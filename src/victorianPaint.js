import * as T from 'three'
import {night} from './daylight.js'
import {roomClock,roomHours} from './room-hours.js'

// All six houses use one atlas. Rectangles are in canvas pixels, top left first.
// Inset each swatch a few pixels so the nearest mip levels have a gutter.
export const stone = [6, 520, 490, 490]
export const spray = i => [518 + (i%2)*256, 518 + Math.floor(i/2)*256, 244, 244]
export const shingles = [1030, 520, 500, 490]
export const scallops = [1542, 520, 500, 490]
export const carving = [1544, 1544, 496, 151]
export const panel = [1544, 1710, 496, 193]
export const boards = [1544, 1920, 496, 120]
export const room = i => [i * 256 + 6, 1030, 244, 500]
export const entry = i => [i * 256 + 6, 1542, 244, 500]

export function houseMaterial(styles, streetEnv, elevations = new T.Uniform(null)) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d',{willReadFrequently:true})
  let seed = 321841
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function rect(x,y,w,h,col) {
    c.fillStyle = col
    c.fillRect(x,y,w,h)
  }
  function wash(x,y,w,h,start,end,across = false) {
    const g = c.createLinearGradient(x,y,x+(across?w:0),y+(across?0:h))
    g.addColorStop(0,start)
    g.addColorStop(1,end)
    rect(x,y,w,h,g)
  }
  function oval(x,y,w,h,col,angle = 0) {
    c.fillStyle = col
    c.beginPath()
    c.ellipse(x,y,w,h,angle,0,Math.PI*2)
    c.fill()
  }
  function frame(x,y,w,h,d) {
    rect(x,y,w,h,'#16141c8a')
    rect(x+d,y+d,w-d,h-d,'#fff4da9c')
    rect(x+d,y+d,w-d*2,h-d*2,'#5147439b')
    wash(x+d*2,y+d*2,w-4*d,h-4*d,'#aca499','#f5eee3')
  }
  // Keep touch-ups independent of the atlas layout and planting sequence.
  let brush=84173
  const dab=()=> (brush=(Math.imul(brush,1664525)+1013904223)>>>0)/4294967296

  // Lap siding, just under 18 cm exposed per course. Occasional replaced
  // boards, nail heads, split edges and runoff under the joints.
  for (let y=0;y<512;y+=25) {
    for (let x=-rand()*800;x<2048;) {
      const w = 530+rand()*350
      wash(x,y,w,25,rand()<.08?'#c8c4bf':'#e6e5df','#fffefb')
      wash(x,y,w,7,'#31212599','#50403400')
      rect(x,y,w,1.6,'#44333168')
      rect(x,y+22,w,3,'#fffdf8e4')
      // A long pass of the brush leaves different coverage on each run.
      wash(x,y+2,w,21,'rgba(139,111,85,'+dab()*.14+')','#ebdcc100',true)
      rect(x,y,1.5,25,'#574a418c')
      for (const dx of [7,w-6]) {
        oval(x+dx,y+17,1,1,'#594e466e')
        wash(x+dx-2,y+17,4,8,'#594e4630','#594e4600')
      }
      x+=w
    }
  }
  for (let i=0;i<760;i++) {
    const x=rand()*2048, y=Math.floor(rand()*20)*25
    wash(x,y,rand()*18,18+rand()*86,'#4e3a260d','#4e3a2600')
    rect(x,y+23,rand()*40,rand()*1.7,'#56484246')
    if(i%5===0) {
      for(let n=0;n<5;n++) {
        const px=x+rand()*64,py=y+rand()*4
        oval(px,py,rand()*9,rand()*2,'#73553c77')
        rect(px,py+1.7,4,.8,'#fff9d9a6')
      }
    }
  }
  // Broader weathering remains visible across the street. Mineral runs
  // form just under a seam. Paint lifted at the lip exposes an older coat.
  for(let i=0;i<78;i++) {
    const x=rand()*2048,y=Math.floor(rand()*15)*25,w=17+rand()*71
    const stain=c.createRadialGradient(x,y,1,x,y,w)
    stain.addColorStop(0,'#85573911')
    stain.addColorStop(1,'#ab836300')
    rect(x-w,y-w*.42,2*w,w*1.4,stain)
    for(let j=0;j<16;j++) {
      const u=x+rand()*w
      wash(u,y+2,rand()*6,20+rand()*88,'#73593d15','#73593d00')
      rect(u,y+rand()*5,2+rand()*27,.5+rand()*2,'#b29b7c53')
    }
  }
  // Sun-bleached wood grain follows individual planks. Keep most of the
  // grain close to a split edge, with darker fibres exposed in the cut.
  for(let i=0;i<320;i++) {
    const x=rand()*2048,y=22+25*Math.floor(rand()*20),w=14+rand()*99
    for(let j=0;j<7;j++) {
      const b=y-rand()**2*18
      rect(x+rand()*20,b,w*(.3+rand()),.4+rand(),j%2?'#f9efda5c':'#77523924')
    }
  }
  wash(0,0,2048,52,'#30242a89','#33253100')
  wash(0,463,2048,49,'#33253100','#42312a3a')
  // Chipped sandstone, slate courses and ornamental shingle siding.
  rect(0,512,2048,512,'#68635f')
  for (let y=512;y<1024;y+=40) {
    for (let x=-rand()*60;x<512;) {
      const w = 42+rand()*36
      const tint = 180+Math.floor(rand()*40)
      rect(x,y,w-1.7,38,`rgb(${tint},${tint-5},${tint-11})`)
      rect(x,y,w-2,2,'#fcfceb88')
      rect(x,y,2,38,'#fff6d136')
      wash(x,y+14,w-2,24,'#47392e00','#35282249')
      for (let j=0;j<8;j++) oval(x+rand()*w,y+rand()*38,rand()*8,rand()*2,'#554b3d22')
      for(let j=0;j<5;j++){
        const u=x+rand()*(w-8)
        rect(u,y,rand()*9,rand()*4,'#4f453931')
        wash(u,y+1,2+rand()*9,rand()*26,'#57483534','#50433600')
      }
      x+=w
    }
  }
  wash(0,512,1024,40,'#29202e90','#30222c00')
  for (let y=512;y<1024;y+=26) {
    for (let x=1024-(y%52)*.7;x<1536;x+=48) {
      wash(x,y,46,24,rand()<.4?'#767675':'#686868','#aaa9a8')
      rect(x,y+23,46,1,'#d8d8d8')
    }
  }
  c.save()
  c.beginPath()
  c.rect(1536,512,512,512)
  c.clip()
  for (let y=1024;y>491;y-=26) for (let x=1536+(y%52)-36;x<2080;x+=52) {
    oval(x,y,26,26,'#847e77')
    oval(x,y-3,25,25,rand()<.5?'#e9e4df':'#f7f5f1')
  }
  c.restore()
  // Four separate cutouts fill the spare half of the stone tile. A dark,
  // self-shaded core sits behind each crown. The outermost leaves project
  // beyond the rim, so overlapping sprays can form a continuous planted box.
  for(let tile=0;tile<4;tile++) {
    c.save()
    c.translate(512+256*(tile%2),512+256*Math.floor(tile/2))
    c.clearRect(0,0,256,256)
    const trailing=tile===3
    for(let i=0;i<510;i++) {
      const angle=rand()*Math.PI*2,r=Math.sqrt(rand())
      const x=128+Math.cos(angle)*103*r
      const y=trailing ? 36+rand()*(139+42*Math.sin(x*.17)+32*Math.sin(x*.054))
                       : 137+Math.sin(angle)*93*r
      const rotation=angle+.9*(rand()-.5)
      const light=12+(1-y/256)*19+r*7+rand()*13
      const leaf='hsl('+(71+rand()*42)+' 41% '+light+'%)'
      oval(x,y+3,11,7,'#17231a')
      oval(x,y,12,6,leaf,rotation)
      oval(x,y-2,8,1.2,'#e7ec9042',rotation)
    }
    if(tile===1||tile===2) {
      for(let i=0;i<25;i++) {
        const angle=i*2.4,r=rand()**.38
        const x=128+Math.sin(angle)*93*r,y=100+Math.cos(angle)*63*r
        const size=4+rand()*5
        oval(x,y+6,size*1.8,size*1.5,'#59222b')
        const tint=tile===1?['#f39c63','#f6d4a1','#fff6dd']:['#bc194f','#eb3f69','#ff80a4']
        for(let j=0;j<6;j++) {
          const a=j*Math.PI/3
          oval(x+size*Math.cos(a),y+size*Math.sin(a),size*.89,size*.68,tint[j%3],a)
        }
        oval(x,y,3,3,'#fada7c')
      }
    }
    c.restore()
  }

  // Interiors only. Rails stay in front of the moving parallax layer.
  for (let i=0;i<6;i++) {
    c.save()
    c.translate(i*256,1024)
    c.beginPath()
    c.rect(0,0,256,512)
    c.clip()
    wash(0,0,256,512,'#1b2127','#43545f')
    if (i===1) {
      for(let y=209;y<462;y+=74) {
        rect(9,y,196,7,'#302423')
        for(let x=16;x<195;x+=12) {
          const h=29+rand()*34
          rect(x,y-h,11,h,['#465d63','#834936','#5f493d','#978166'][Math.floor(rand()*4)])
          rect(x+1,y-h+5,9,2,'#efd1a999')
        }
      }
    } else if(i===0 || i===3) {
      rect(16,98,137,162,'#1d16194d')
      rect(24,106,121,146,'#45505a')
      rect(27,110,115,138,'#2b343a')
      rect(87,392,164,117,'#221712a8')
    }
    if(i===1){
      // The shade is painted behind the sheers. Its lit footprint follows
      // this same patch as the parallax layer moves behind the meeting rail.
      rect(115,0,3,151,'#231b18')
      oval(116,152,38,14,'#91674d')
      oval(116,160,36,9,'#edce95')
      rect(81,152,70,6,'#b98860')
    }
    if(i===0 || i===3 || i===4){
      rect(181,275,4,118,'#443731')
      oval(183,390,27,4,'#251b1c')
      wash(155,271,56,51,'#998369','#644d3e')
      rect(155,320,56,3,'#c2ab82')
      for(let x=158;x<210;x+=6)rect(x,271,2,49,'#45322a46')
    }
    if (i===0 || i===3 || i===4) {
      // Silhouette of a potted plant.
      rect(78,444,58,57,'#322926')
      for (let j=0;j<16;j++) {
        const a=(rand()-.5)*2.7
        oval(105+Math.sin(a)*53,443-Math.cos(a)*56,7,24+rand()*41,'#172224b9',a)
      }
    }
    if(i===0) {
      // Narrow ochre portières on either side of the study. The broad
      // uncovered centre lets the plant silhouette read from the street.
      for(const side of [1,-1]) {
        const x=side>0?0:256
        for(let j=0;j<3;j++) {
          const edge=x+side*(j*15+4)
          wash(edge,0,side*16,509,'#55443b','#c6b79e',true)
          rect(edge+side*10,0,2,509,'#fae5bb75')
        }
        rect(x+side*45,0,side*5,509,'#ebc58f')
        for(let y=48;y<500;y+=12)oval(x+side*48,y,1.7,3,'#926641')
      }
    }
    if(i===2) {
      // Café-height cotton on a tension rod. The upper sash stays clear.
      // Soft folds and a darker lower hem read from across the street.
      rect(0,263,256,3,'#514941')
      for(let x=0;x<256;x+=16){
        const hem=492+3*Math.sin(x*.18)
        wash(x,270,16,hem-270,'#ada694','#e7dfc7',true)
        wash(x,270,16,hem-270,'#fffae62a','#514c423f')
        rect(x,hem-9,16,3,'#f2ecd276')
        oval(x+4,267,2.5,5,'#c9be9d')
      }
    }
    if (i===1 || i===3) {
      // A row of voile scallops with uneven hems and hand-pulled pleats.
      // Full drapes fall straight. The parted ones cinch at the tieback.
      const width=i===3?113:66
      const tie=i===3
      // Let light through between the panels. The fine woven hem finishes
      // above the sill, so the potted plants and dark room show beneath it.
      const drop=495
      const fabric=i===1?'215,182,148':'246,232,202'
      for(const side of [1,-1]) {
        for(let j=0;j<width;j+=2) {
          const phase=j*(i===3?.19:.25)+side*Math.sin(j*.068)+.51*Math.sin(j*.11)
          const crest=Math.sin(phase)
          const v=.52+.167*crest+.043*Math.sin(j*.63)
          const x=side>0?j:256-j
          const top=16+Math.sin(j*.13)*5
          const hem=drop+5*crest+3*Math.cos(j*.52)
          const end=tie?x-side*j*.085:x-j*(.022+.036*side)
          const fold=tie?x-side*j*.48:x-3*side
          c.strokeStyle='rgba('+fabric+','+v+')'
          c.lineWidth=2.8
          c.beginPath()
          c.moveTo(x,top)
          c.bezierCurveTo(x+side*(6+crest*2),186,fold,274,fold,333)
          c.quadraticCurveTo(fold,366,end,hem)
          c.stroke()
          // A light thread on the raised edge of the fold.
          if(crest>.9 || j>=width-4) {
            c.strokeStyle='#fffcde62'
            c.lineWidth=1.2
            c.stroke()
          }
          for(let y=0;y<5;y++)oval(end,hem-4-y*5,1,2,'#fff6d760')
        }
        if(tie) {
          const knot=side>0?width*.5:256-width*.5
          wash(side>0?0:knot,326,width*.5,13,'#f1cf95','#826046')
          oval(knot,332,7,8,'#d3ac77')
          rect(knot-1,335,3,26,'#ab8e60')
          oval(knot,366,5,12,'#b6996f')
          oval(knot-2,362,1.5,8,'#ecd9b5')
        }
      }
      if(i===3)for(let x=0;x<=256;x+=23) {
        oval(x,32,15,19,'#f4e6c879')
        oval(x,28,15,18,'#fff7e05c')
      }
      wash(0,0,256,29,'#2f262330','#fff0d19b')
    }
    if (i===4) {
      // Half-raised Roman shade. Backlit panels overlap in short rolls.
      wash(0,0,256,132,'#9f8870','#eee2c6')
      for(let x=0;x<256;x+=4)rect(x,0,.7,173,'#8f77522e')
      for(let y=112;y<161;y+=14) {
        wash(0,y,256,14,'#746956','#e6d5b1')
        rect(0,y+12,256,2,'#f4eddb')
      }
      for(const x of [18,230])rect(x,0,7,168,'#7966588c')
      rect(239,0,1.6,236,'#f5d698')
      oval(240,240,4,7,'#a58550')
    }
    if(i===5) {
      const stop=354
      for(let y=0;y<stop;y+=12) {
        wash(0,y,256,10,'#84796a','#dcd5c4')
        rect(0,y+9,256,1.8,'#fff3dc')
      }
      rect(202,5,2,stop+63,'#ffeec9bb')
      for(const x of [42,201])rect(x,0,4,stop,'#e9dfc6ae')
      wash(0,stop-6,256,11,'#f0eadc','#8b7969')
    }
    for (const [x,w] of [[0,32],[256,-30]]) wash(x,0,w,512,'#101421c4','#16142000',true)
    wash(0,0,256,118,'#14151ed2','#13141d00')
    wash(0,440,256,72,'#281e1300','#1b140e8a')
    c.restore()
  }
  // The two rightmost room cells carry an inlaid fanlight above a sill
  // still life. The glass is fixed to the sash. Pottery sits just inside,
  // with the room itself well behind it. The layers share the house map.
  for(const tile of [6,7]){
    c.save()
    c.translate(tile*256,1024)
    c.beginPath()
    c.rect(0,0,256,512)
    c.clip()
    const lead='#19272a',brass='#e4b574',leaf=tile===6?'#508e82':'#598aab'
    rect(0,0,256,164,lead)
    for(let j=0;j<8;j++){
      const x=7+j*30
      for(const y of [5,137])wash(x,y,27,20,j%2?leaf:'#b05036',j%2?'#a3dac6':brass)
    }
    wash(6,29,244,104,'#879897','#ffe1a6')
    for(const x of [12,213]){
      rect(x,32,31,98,lead)
      wash(x+3,35,25,92,leaf,'#cedca9',true)
      oval(x+16,81,12,23,lead)
      oval(x+16,81,9,19,brass)
    }
    if(tile===7){
      // Ruby lozenges alternate with a cool light on the side windows.
      for(const x of [71,128,185]){
        for(const [r,col] of [[50,lead],[43,x===128?'#af4536':leaf],[26,lead],[19,brass]]){
          c.fillStyle=col
          c.beginPath()
          c.moveTo(x,80-r)
          for(const side of [1,-1]){
            c.quadraticCurveTo(x+side*r*.14,80-side*r*.27,x+side*r*.57,80)
            c.quadraticCurveTo(x+side*r*.14,80+side*r*.27,x,80+side*r)
          }
          c.fill()
        }
      }
    }else{
      // Segment the sunburst with dark came and a narrow light on its edge.
      const point=(r,a)=>[128+r*Math.cos(a),132+r*Math.sin(a)]
      for(let j=0;j<9;j++){
        const a=Math.PI*(1+j/9),b=a+Math.PI/9
        c.beginPath()
        c.moveTo(128,132)
        c.quadraticCurveTo(...point(42,a),...point(81,a))
        c.quadraticCurveTo(...point(83,(a+b)/2),...point(81,b))
        c.quadraticCurveTo(...point(42,b),128,132)
        c.fillStyle=[leaf,'#f5c274','#ae5838','#f1df9e'][j%4]
        c.fill()
        c.strokeStyle=lead
        c.lineWidth=4
        c.stroke()
      }
      oval(128,128,31,31,lead)
      oval(128,128,26,26,'#f0a54b')
    }
    rect(48,129,160,6,lead)
    rect(48,135,160,29,lead)
    for(const y of [27,133])rect(7,y,242,2,brass)
    c.clearRect(0,164,256,348)
    if(tile===6){
      // Glazed terracotta and a tall, irregular spray of leaves.
      for(let j=0;j<17;j++){
        const a=2.42*Math.sin(j*2.4)*.5,h=68+119*dab()
        const x=117+h*.59*Math.sin(a),y=426-h*Math.cos(a)
        c.strokeStyle='#465530'
        c.lineWidth=3
        c.beginPath()
        c.moveTo(117,425)
        c.quadraticCurveTo(112,y+9,x,y)
        c.stroke()
        oval(x,y,12,25+17*dab(),['#364931','#789144','#b3b35b'][j%3],a)
        oval(x-2,y,1.4,27,'#e2d58989',a)
      }
      wash(76,423,84,83,'#753123','#eca563',true)
      wash(68,413,100,16,'#b45232','#f6d596',true)
      rect(76,429,84,8,'#4925158c')
      rect(78,466,81,4,'#ffd073')
    }else{
      for(let j=0;j<4;j++){
        const x=65+15*Math.sin(j*4),y=489-j*19
        rect(x,y,124,18,['#b8773d','#396769','#d8af79','#923b30'][j])
        rect(x+3,y+3,118,10,'#fee5b8')
      }
      wash(93,367,58,63,'#3a6163','#9ad6bd',true)
      oval(122,368,29,7,lead)
      for(let j=0;j<6;j++){
        const x=76+21*j,y=292+34*Math.sin(j*4)
        c.strokeStyle='#56713c'
        c.lineWidth=4
        c.beginPath()
        c.moveTo(122,370)
        c.quadraticCurveTo(119,y+23,x,y)
        c.stroke()
        for(let k=0;k<5;k++)oval(x+10*Math.cos(1.257*k),y+10*Math.sin(1.257*k),8,9,j%2?'#f6b748':'#fff0c1')
        oval(x,y,7,6,'#813521')
      }
    }
    c.restore()
  }
  styles.forEach(({doorColor,number},i)=>{
    c.save()
    c.translate(i*256,1536)
    rect(0,0,256,512,'#302b2b')
    wash(17,9,222,75,'#15171a','#364145')
    rect(22,77,212,3,'#9d7753')
    for(const x of [30,226])oval(x,46,4,4,'#d3aa6e')
    c.font='bold 51px Georgia, serif'
    c.textAlign='center'
    c.fillStyle='#0c1011'
    c.fillText(number,129,66)
    c.fillStyle='#ffe7ae'
    c.fillText(number,128,63)
    for (const x of [11,130]) {
      rect(x,95,115,415,doorColor)
      frame(x+12,113,90,233,5)
      wash(x+22,124,70,212,'#172328','#799099')
      // Reeded glass with a pale border and a cut lozenge.
      for(let u=0;u<70;u+=6)wash(x+22+u,124,5,212,'#d6e7ed44','#10233239',true)
      for(const u of [30,82])rect(x+u,133,2,194,'#f5e5c8b3')
      for(const v of [133,325])rect(x+30,v,54,2,'#f5e5c8b3')
      for(const s of [-1,1]) {
        c.lineWidth=2
        c.strokeStyle='#f0e5c8ca'
        c.beginPath()
        c.moveTo(x+57,172)
        c.quadraticCurveTo(x+57,207,x+57+s*21,230)
        c.quadraticCurveTo(x+57,253,x+57,288)
        c.stroke()
      }
      oval(x+57,230,5,12,'#ffc37ebf')
      frame(x+12,365,90,123,5)
      rect(x+22,375,70,103,doorColor)
      rect(x+17,370,80,113,'#160e18aa')
      rect(x+21,375,70,103,doorColor)
    }
    wash(0,0,256,190,'#0c0e1741','#1a111d00')
    wash(0,0,61,512,'#12132199','#15142800',true)
    c.restore()
  })
  rect(1536,1536,512,512,'#e6e2d8')
  frame(1546,1711,491,190,9)
  frame(1546,1544,491,151,8)
  // Quarter-round mouldings on the aprons. Use successive deep and light
  // contours so recessed plaster survives a reduction to a 30-pixel panel.
  for(const y of [1723,1868]) {
    wash(1560,y,464,22,'#3c2e21a6','#fffbed')
    rect(1560,y+23,464,3,'#49332493')
  }
  wash(1570,1747,444,119,'#ae9e8e','#fffbed')
  wash(1570,1747,444,29,'#483c3357','#51433500')
  // Sunk fields and fine rails flank the raised central cartouche.
  for(const x of [1625,1842]){
    frame(x,1760,133,92,4)
    wash(x+8,1768,117,76,'#cfc7bb','#fcf8eb')
    for(const u of [x+22,x+110]){
      oval(u,1807,8,24,'#9f8e7d')
      oval(u,1804,7,22,'#fffbef')
    }
  }
  for(const side of [-1,1]) {
    const x=1792+side*187
    wash(x-11,1737,22,142,'#725e52','#fff7db',true)
    for(const y of [1765,1849]) {
      oval(x,y,10,10,'#4f403c')
      oval(x-1,y-2,7,7,'#e8d9c3')
    }
  }
  // Carved scrolls and rosettes between belt courses.
  wash(1560,1560,464,112,'#a79785','#eee8da')
  for (let n=0;n<3;n++) {
    const y=1626-n*5
    const ink=['#665545','#c3b6a4','#fffdf4'][n]
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6
      oval(1792+Math.cos(a)*23,y+Math.sin(a)*23,21,7,ink,a)
    }
    oval(1792,y,14,14,ink)
    for (const sign of [-1,1]) {
      c.lineWidth=14-2*n
      c.strokeStyle=ink
      c.beginPath()
      c.moveTo(1792+sign*34,y)
      c.bezierCurveTo(1792+sign*88,y-84,1792+sign*139,y+68,1792+sign*189,y+21)
      c.bezierCurveTo(1792+sign*229,y-26,1792+sign*158,y-53,1792+sign*169,y-6)
      c.stroke()
      for(let i=0;i<4;i++) {
        oval(1792+sign*(59+25*i),y+21,18,8,ink,-sign*.69)
        oval(1792+sign*(66+25*i),y-16,21,7,ink,sign*.75)
      }
      oval(1792+sign*171,y-7,10,10,ink)
    }
  }
  // The moulding tile runs along the long axis of each board. Darker edge
  // channels and a highlighted bead make the narrowest trim read from a car.
  wash(1536,1910,512,138,'#fcfaf3','#ece9df')
  for(let i=0;i<165;i++) {
    const y=1910+rand()*136
    rect(1536+rand()*512,y,rand()*182,rand()*2,rand()<.5?'#ffffff5b':'#6345382d')
  }
  for(const y of [1921,1939,2010,2028]) {
    wash(1536,y,512,10,'#473f389c','#554e4500')
    rect(1536,y+10,512,7,'#fffef9')
  }
  wash(1536,1956,512,54,'#d8d3cc','#fffef7')
  for(let i=0;i<142;i++) {
    const y=(rand()<.5?1922:2036)+rand()*6
    oval(1536+rand()*512,y,rand()*12,rand()*2,'#62483160')
  }
  // Wick marks beneath projecting edges and flaked paint along the grain.
  // Keep the worn areas in clusters so there are also long clean stretches.
  for(const [y,h] of [[1544,151],[1710,193],[1920,120]]) {
    wash(1544,y,496,h*.27,'#49363538','#60453700')
    for(let j=0;j<24;j++) {
      const x=1561+454*dab()
      const length=9+h*(.05+.41*dab())
      wash(x,y+3,5,length,'#673e252f','#52372a00')
      wash(x+6,y+3,12,length*.72,'#80523818','#57362600')
      const lip=y+h-12+Math.sin(j*8.3)*6
      oval(x,lip,10,3,'#fffaf09a')
      oval(x,lip-2,10,2.4,'#80583d91')
      oval(x+12,lip-3,3,2,'#594633a5')
    }
  }
  // Where the newer colour lifts away, the pale undercoat shows through.
  // Mask the chips in one pass, keeping alpha at or above .72 on wood.
  // The only geometry cutouts in this atlas are the flower sprays.
  c.save()
  c.globalCompositeOperation='destination-out'
  c.fillStyle='rgba(0,0,0,.28)'
  c.beginPath()
  for(let i=0;i<212;i++) {
    const trim=i>=178
    const x=trim?1559+dab()*430:8+dab()*1994
    const y=trim?[1562,1684,1726,1892,1931,2026][i%6]:21+25*Math.floor(dab()*20)
    for(let flake=0;flake<9;flake++){
      const u=x+dab()*37,v=y-5*dab(),w=2+dab()*8
      c.moveTo(u+w,v)
      c.ellipse(u,v,w,.4+dab()*2.1,0,0,Math.PI*2)
    }
  }
  c.fill()
  c.restore()
  const data=c.getImageData(0,0,2048,2048)
  for(let i=0;i<data.data.length;i+=4) {
    const v=(rand()-.5)*(i>=512*8192&&i<1024*8192?44:21)
    for (let k=i;k<i+3;k++) data.data[k]+=v
  }
  c.putImageData(data,0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const material=new T.MeshLambertMaterial({map,vertexColors:true,alphaTest:.36})
  material.userData.nightReflection=true

  if(streetEnv) material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{windowNight:night,...roomClock})
    shader.uniforms.streetReflection={value:streetEnv}
    shader.uniforms.streetFaces=elevations
    shader.vertexShader='attribute float houseRoom;\nvarying vec4 vHouse;\nvarying float vExposure,vRoomKey,vFanlight;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      vExposure = .42+.58*smoothstep(.6,10.,position.y);
      #ifdef USE_INSTANCING
        vec3 lot = instanceMatrix[3].xyz;
        vHouse = vec4((instanceMatrix * vec4(position,1.)).xyz,
                      fract(dot(lot.xz,vec2(.1527,.3281))));
      #else
        vHouse = vec4(position,0.);
      #endif
      // Alternate plank ends on neighbouring houses and angled bays.
      if(uv.y>.75 && fract(vHouse.w+dot(normal.xz,vec2(.379,.691)))>.5)
        vMapUv.x=1.-vMapUv.x;
      // A bay’s lights share a room key on both sides of its corners.
      vFanlight=max(0.,floor(houseRoom/32.)-3.);
      float key=vFanlight>0. ? mod(houseRoom,32.) : houseRoom;
      vRoomKey=fract(vHouse.w*4.719+key*.381966);`)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+glassHeader)
      .replace('#include <normal_fragment_maps>',paintRelief)
      .replace('#include <opaque_fragment>',windowFinish)
  }
  return material
}

// Local reflections use a ray from the actual pane into the street. Stepping
// past both street edges finds the first block in the reflected direction.
// Elsewhere use the same sky and tree panorama as the other reflective surfaces.
const glassHeader=`
  uniform sampler2D streetReflection;
  uniform sampler2D streetFaces;
  uniform float windowNight;
  ${roomHours}
  varying vec4 vHouse;
  varying float vExposure,vRoomKey,vFanlight;
  vec3 streetLightInGlass(vec3 ray) {
    // The panorama was captured at walking height between walls 15 m
    // away. From the attic, see the sky above those same rooflines.
    vec3 horizon = ray;
    horizon.y += max(0.,vExposure-.46)*abs(ray.x);
    vec3 sky = textureLod(streetReflection,equirectUv(normalize(horizon)),.75).rgb;
    vec3 p = vHouse.xyz - vec3(0.,36.,60.);
    float blend = 1. - smoothstep(38.,58.,max(abs(p.x),abs(p.z)));
    if(blend>0.) {
      vec2 t = (vec2(15.) - p.xz*sign(ray.xz)) / max(abs(ray.xz),vec2(.001));
      float travel = max(t.x,t.y);
      vec3 hit = p + travel*ray;
      float along = t.x>t.y ? hit.z : hit.x;
      float row = t.x>t.y ? (ray.x>0. ? 0. : 1.) : (ray.z>0. ? 2. : 3.);
      if(travel>2. && abs(along)<60. && hit.y>0. && hit.y<32.) {
        vec2 at = vec2(.5+along/120.,.25*(row+hit.y/32.));
        vec4 front = textureLod(streetFaces,at,.55);
        blend *= 1.-smoothstep(49.,60.,abs(along));
        sky = sky * (1. - blend*front.a) + front.rgb*blend;
      }
    }
    // These two source panoramas retain their daylight exposure. They
    // bypass the environment intensity applied to ordinary materials.
    return sky*mix(vec3(1.),vec3(.031,.061,.109),windowNight);
  }
`

// Shade the lap and bevel in the lighting pass. Fade subpixel relief before it
// can shimmer, retaining the coarse painted lines from the mipmapped atlas.
const paintRelief=`
  #include <normal_fragment_maps>
  float course = (1.-vMapUv.y)*(2048./25.);
  float resolved = 1.-smoothstep(.15,.62,fwidth(course));
  // The deepest cuts in the frieze and stippled paint recess into the wood.
  vec2 cuts=vec2(dFdx(diffuseColor.g),dFdy(diffuseColor.g));
  bool moulding = vMapUv.y<.25 && vMapUv.x>.75;
  if(moulding) {
    normal = normalize(normal - vec3(cuts*resolved*.91,0.));
    // High spots on the plaster and the painted bead retain a chalky
    // sheen. Leave the dark channels and the sides of the cuts recessed.
    diffuseColor.rgb *= .99+.22*sampledDiffuseColor.g;
  }
  if(vMapUv.y>.75) {
    float lip = 1.-smoothstep(.03,.19,fract(course));
    vec3 up = mat3(viewMatrix)*vec3(0.,1.,0.);
    normal = normalize(normal+up*(.106-.58*lip)*resolved);
    diffuseColor.rgb *= mix(vec3(1.02,1.05,1.09),vec3(1.24,1.14,1.05),vHouse.w);
  }
  if(moulding || vMapUv.y>.75) {
    // The exposed primer takes the same light and shadows as the paint.
    // The same swatch wraps iron railings. Only brighten painted wood.
    float worn = saturate((1.-diffuseColor.a)*1.31)*smoothstep(.037,.136,vColor.g);
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.94,.86,.72),worn);
  }
`

const windowFinish=`
  vec2 texelDx = dFdx(vMapUv);
  vec2 texelDy = dFdy(vMapUv);
  if(vMapUv.y>.25 && vMapUv.y<.5) {
    vec3 eye = normalize(vViewPosition);
    vec3 worldEye = transformDirectionByInverseViewMatrix(eye,viewMatrix);
    vec3 worldNormal = transformNormalByInverseViewMatrix(normal,viewMatrix);
    float facing = saturate(dot(eye,normal));
    vec2 pane = vec2(fract(vMapUv.x*8.),vMapUv.y*4.-1.);
    float room = floor(vMapUv.x*8.);
    // Offset the room independently of the pane and its stationary rails.
    // Side walls become visible as the eye moves past a window.
    vec3 tangent = vec3(worldNormal.z,0.,-worldNormal.x);
    vec2 sight = vec2(dot(worldEye,tangent),worldEye.y)/max(.42,facing);
    float clarity = vColor.g;
    float lift = fract(vRoomKey*5.71);
    bool draped = room==1. || room==2. || room==3.;
    bool blind = room==4. || room==5.;
    // The cloth sits near the sash. Uncovered rooms show the back wall
    // and furnishings further behind it as the player passes.
    vec2 behind = pane - sight * (draped || blind ? vec2(.063,.036) : vec2(.18,.105));
    if(room==1. || room==3.) {
      // Open the panels around a shared centre and leave the rod in place.
      behind.x += (behind.x-.5)*(.52*lift-.13);
      behind.x += .066*(vRoomKey-.5);
    } else if(blind) {
      behind.y -= (1.-behind.y)*saturate(3.*behind.y)*(.6*lift-.24);
    }
    vec2 inside = min(behind,1.-behind);
    float reveal = smoothstep(-.07,.05,min(inside.x,inside.y));
    if(vHouse.w>.54) behind.x = 1.-behind.x;
    vec2 uvRoom = (vec2(room,1.)+clamp(behind,vec2(.025),vec2(.975))) * vec2(.125,.25);
    vec3 interior = textureGrad(map,uvRoom,texelDx,texelDy).rgb;
    if(draped) interior *= mix(vec3(.86,.94,1.04),vec3(1.09,.98,.85),vRoomKey);
    float transmittance = draped || blind ? .60 : .31;
    // Cloth catches some daylight through the glass. Use the shadowed
    // Lambert irradiance so tree branches also shade the lace behind it.
    float sun = saturate(reflectedLight.directDiffuse.g / max(.014,diffuseColor.g));
    transmittance *= .78+.32*lift+.42*sun;
    if(windowNight>0.){
      float bias=fract(vRoomKey*7.413+vHouse.w*.634);
      float lit=1.-smoothstep(.48,.57,vRoomKey);
      lit=roomPower(lit,vRoomKey,vHouse.w,false);
      vec3 kelvin=mix(vec3(1.,.499,.185),vec3(.46,.748,1.),smoothstep(.71,.825,bias));
      float lamps=lit*mix(.58,1.27,fract(vRoomKey*11.7));
      bool pendant=room==1.;
      vec2 centre=pendant?vec2(.456,.687):vec2(.714,.417);
      vec2 r=(behind-centre)*vec2(3.91,7.82);
      float pool=1./(1.+dot(r,r));
      float shade=room==2. || room==5. ? .44 : 1.;
      vec3 light=kelvin*lamps*shade;
      vec3 evening=interior*vec3(.014,.025,.048);
      evening+=light*(.043+.21*pool+interior*(.69+1.54*pool));
      // Narrow opal cores remain brighter than the surrounding cloth.
      evening+=light*pool*smoothstep(.44,.87,interior.g)*1.75;
      interior=mix(interior*transmittance,evening,windowNight);
    }else interior*=transmittance;
    // At an angle the inner face of the pale jamb catches bounced light
    // where it occludes the room. Keep the lining behind the reflection.
    vec3 lining = vec3(.094,.079,.064)*(.46+.54*pane.y)*(1.-.94*windowNight);
    interior = mix(lining,interior,reveal)*vColor.rgb;
    // The lower light looks past a much nearer layer on the sill.
    if(pane.y<.59 && vFanlight>1.5){
      float tile=step(2.5,vFanlight);
      vec2 prop=pane-sight*vec2(.079,.048);
      prop.x+=(lift-.5)*.28;
      vec2 at=(vec2(6.+tile,1.)+clamp(prop,vec2(.016),vec2(.984,.655)))*vec2(.125,.25);
      vec4 plant=textureGrad(map,at,texelDx,texelDy);
      vec3 stillLife=plant.rgb*mix(vec3(.32,.30,.26)*(.78+.89*sun),vec3(.096,.056,.041)+.21*interior,windowNight);
      interior=mix(interior,stillLife,plant.a);
    }
    // Each half of a double-hung sash sits at a subtly different angle.
    // A slight bow in old float glass bends reflected cornices. Top and
    // bottom lights have independent settings in the putty.
    float tilt = (pane.y>.55 ? .012 : -.008) * (.6+.95*clarity);
    vec2 sag = (pane-.5)*vec2(.017,.022);
    sag.x += .005*sin(pane.x*11.+pane.y*3.+vHouse.w*19.+clarity*5.);
    vec3 paneNormal = normalize(worldNormal+tangent*sag.x+vec3(0.,tilt+sag.y,0.));
    vec3 reflected = streetLightInGlass(reflect(-worldEye,paneNormal));
    float fresnel = pow(1.-facing,4.);
    vec2 edge = min(pane,1.-pane);
    float contact = (.27+.73*smoothstep(.024,.105,edge.x)) *
                    (.29+.71*smoothstep(.011,.093,edge.y));
    // A little desaturation keeps the opposing facades legible without
    // overpowering the textiles on the other side of the glass.
    reflected = mix(reflected,vec3(dot(reflected,vec3(.24,.64,.12))),.24);
    vec3 glazing = interior*(1.-.78*fresnel)+reflected*vec3(.114,.14,.165)*
                   ((draped || blind ? .59 : .95)+4.27*fresnel);
    if(vFanlight>.5 && pane.y>.76) {
      vec2 at=vec2(6.+step(.57,fract(vRoomKey+vHouse.w))+pane.x,1.704+(pane.y-.76)*1.18);
      vec3 jewel=textureGrad(map,at*vec2(.125,.25),texelDx,texelDy).rgb;
      vec3 leaded=jewel*(vec3(.41+.35*sun)*(1.-windowNight)+interior*1.6+vec3(.088,.054,.039));
      glazing=mix(leaded,reflected,.061+.39*fresnel);
    }
    float join = 1.-smoothstep(.015,.067,abs(pane.y-.542));
    glazing *= 1.-join*.43;
    float railAA = clamp((abs(texelDx.y)+abs(texelDy.y))*2.,.003,.05);
    float rail = 1.-smoothstep(max(0.,.013-railAA),.013+railAA,abs(pane.y-.55));
    vec3 putty=mix(vec3(.18,.155,.119),vec3(.014,.015,.019)+glazing*.041,windowNight);
    outgoingLight = mix(glazing*contact,putty,rail);
  } else if(vMapUv.y>.5 && vMapUv.y<.75 && vMapUv.x>.25 && vMapUv.x<.5) {
    // Soft transmitted daylight through leaves and flower petals.
    outgoingLight += diffuseColor.rgb * vec3(.20,.16,.17)*(1.-.95*windowNight);
  } else {
    // Street canyon bounce. Upper-storey paint has a wider view of the
    // sky. The wall across the road returns warm light to shaded fronts.
    #if NUM_DIR_LIGHTS > 0
      vec3 up = mat3(viewMatrix)*vec3(0.,1.,0.);
      float shelter = saturate(.59+.64*dot(normal,up));
      float across = max(0.,-dot(normal,directionalLights[0].direction));
      vec3 fill = vec3(.179,.192,.222)*shelter + directionalLights[0].color*(.03*across);
      outgoingLight += diffuseColor.rgb*fill*(.36+.64*vExposure)*(1.-.976*windowNight);
    #endif
    // Match the amber panels of the paired porch lanterns. A second
    // smaller light behind the fanlight picks out the street number.
    if(windowNight>0. && vMapUv.y<.25){
      if(vMapUv.x>.75){
        vec3 opal=abs(vColor.rgb-vec3(1.,.73791,.35153));
        if(max(max(opal.r,opal.g),opal.b)<.001)
          outgoingLight+=windowNight*vec3(2.7,1.29,.37);
      }else{
        vec2 entry=vec2(fract(vMapUv.x*8.),(.25-vMapUv.y)*4.);
        if(entry.y<.165)outgoingLight+=windowNight*diffuseColor.rgb*vec3(1.24,.92,.53);
        float x=abs(fract(entry.x*2.)-.5);
        if(x<.27 && entry.y>.244 && entry.y<.653)
          outgoingLight+=windowNight*vec3(.147,.066,.019)*(.33+.86*entry.y);
      }
    }
  }
  #include <opaque_fragment>
`
