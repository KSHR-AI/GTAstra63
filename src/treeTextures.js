// Give transparent texels some leaf colour so minified edges don't go black.
function underpaint(c,tint,width,height) {
  c.globalCompositeOperation='destination-over'
  c.fillStyle=tint
  c.fillRect(0,0,width,height)
  c.globalCompositeOperation='source-over'
}

// Small forks overlap in the core. Light comes through the gaps between
// the last twigs, where the leaves turn in different directions.
export function broadleaf(paint,random) {
  return paint(512,512,c=>{
    c.lineCap='round'
    function twig(x,y,u,v,w) {
      c.lineWidth=w
      c.strokeStyle=w>3?'#3a2d24':'#53482d'
      c.beginPath()
      c.moveTo(x,y)
      c.quadraticCurveTo(x+(u-x)*.29,y+(v-y)*.81,u,v)
      c.stroke()
    }
    // Three stems split into fans of twigs. Keep the shoots in loose
    // groups with clear air between them and deeper shade near the forks.
    for(let i=0;i<9;i++){
      const a=i*2.4+.35*Math.sin(i*18),d=79+random()*80
      const x=256+Math.cos(a)*d,y=235+Math.sin(a)*d
      const bx=203+(i%3)*55,by=325+27*Math.cos(i%3)
      if(i<3)twig(256,433,bx,by,8)
      twig(bx,by,x,y,3+random()*2)
      for(let j=0;j<5;j++){
        const side=a+(j-2)*.89
        const r=24+random()*51
        const u=x+r*Math.cos(side),v=y+r*Math.sin(side)
        const exposure=.5+.5*Math.cos(i*62+j*18.3)
        const spread=32+16*exposure
        twig(x,y,u,v,2)
        // Leave the crotches open. Fan the outer leaves along short shoots
        // of different lengths so they're still attached in silhouette.
        for(let k=-1;k<=1;k++){
          const a=side+k*1.47,reach=spread*(k===0?.88:.7)
          twig(u,v,u+reach*Math.cos(a),v+reach*Math.sin(a),1.3)
        }
        for(let k=0;k<73;k++) {
          const spin=side+(k%3-1)*1.47+.83*Math.sin(k*1.91)
          const dist=spread*random()**.72
          const lx=u+Math.cos(spin)*dist,ly=v+Math.sin(spin)*dist
          const angle=spin+random()*2.1-.88
          const dx=Math.cos(angle),dy=Math.sin(angle)
          const width=1.7+random()*3,len=4.5+random()*5.2
          const light=10+17*(1-ly/512)+8*exposure+random()**6*43+.16*dist
          const hue=91+random()*29-13*exposure
          // Cull after sampling so changing the density does not move the
          // other street fixtures that share this seeded sequence.
          if(lx<12||ly<12||lx>500||ly>500||k>29+26*exposure)continue
          // Each lamina has a cooler underside and a reflective midrib.
          for(const s of [-1,1]){
            c.fillStyle='hsl('+(hue-s*8)+' 27% '+(light+5*s)+'%)'
            c.beginPath()
            c.moveTo(lx-dx*len,ly-dy*len)
            c.quadraticCurveTo(lx+dy*width*2*s,ly-dx*width*2*s,lx+dx*len,ly+dy*len)
            c.fill()
          }
          if(k%3===0&&light>27){
            c.strokeStyle='#fff2bac8'
            c.lineWidth=2.1
            c.beginPath()
            c.moveTo(lx,ly)
            c.lineTo(lx+dx*len,ly+dy*len)
            c.stroke()
          }
        }
      }
    }
    underpaint(c,'#35463408',512,512)
  })
}

// Pinnae turn in loose groups. A few overlap or fold away from the sun,
// leaving longer splits in the feather instead of a regular sawtooth edge.
export function leaflets(paint,random) {
  return paint(320,1024,c=>{
    c.fillStyle='#756d44'
    c.beginPath()
    c.moveTo(153,1024)
    c.lineTo(160,1)
    c.lineTo(167,1024)
    c.fill()
    for(const side of [-1,1])for(let i=0;i<97;i++){
      if(random()<.035)continue
      const t=i/97
      const tuft=Math.sin(i*.34+side*2.4)+.46*Math.cos(i*.71+side)
      const fold=Math.cos(i*1.31+side*1.96)
      const y=988-t*924+random()*6+4*tuft+side*4*Math.sin(t*12)
      const reach=Math.min(1,Math.sqrt(t*13),Math.sqrt((1-t)*6.5))
      const length=116+random()*27+15*tuft
      const span=Math.min(154,length)*(.79+.18*fold+.035*tuft)*reach
      const x=160+side*span
      const tip=Math.max(3,y-12-(37+random()*42+43*t+19*tuft)*reach)
      const bend=y-8-26*t-random()*21+8*tuft
      const w=12+random()*8+3*fold
      const brightness=19+random()**2*12+10*t+2.65*tuft+3*fold
      const hue=91+random()*22-8*tuft
      const mid=160+side*span*.56
      // Short groups fold back into the crown and leave irregular windows
      // in the outline. Keep the original random stream for later fixtures.
      if(t>.1&&tuft<-.83&&i%4===1)continue
      // The sharp fold alternates between glancing light and a cooler
      // underside. Spread these faces enough to survive mip filtering.
      const ridge=bend+w*.52
      c.fillStyle='hsl('+(hue+6)+' 27% '+(brightness-3)+'%)'
      c.beginPath()
      c.moveTo(160,y)
      c.quadraticCurveTo(mid,bend,x,tip)
      c.quadraticCurveTo(mid,bend+w,160,y+9)
      c.fill()
      c.fillStyle='hsl('+(hue-7)+' 32% '+(brightness+2.2+3.1*fold)+'%)'
      c.beginPath()
      c.moveTo(160,y)
      c.quadraticCurveTo(mid,bend,x,tip)
      c.quadraticCurveTo(mid,ridge,160,y+5)
      c.fill()
      // Wind tears the outer halves into loose trailing fibres. Some
      // hang below the adjacent blade while others curl towards the sky.
      if(fold>.59 && i%3===0){
        const split=Math.sin(i*27.2+side)*16
        c.strokeStyle=i%7===0?'#a27946':fold>.7?'#748746':'#455e34'
        c.lineWidth=2.6+1.1*fold
        c.beginPath()
        c.moveTo(160+side*.39*span,(y+bend)*.5+6)
        c.quadraticCurveTo(mid+side*23,bend+split+16,x+side*4,
          Math.max(2,tip+12+18*tuft+split))
        c.stroke()
      }
      if(fold>.83&&i%3===1){
        c.strokeStyle='#e3e1ab69'
        c.lineWidth=2.5
        c.beginPath()
        c.moveTo(160,y+2)
        c.quadraticCurveTo(mid,ridge,x,tip)
        c.stroke()
      }
    }
    // Split the tips into fine points that overlap at their bases so
    // the silhouette holds up in the smaller mips.
    for(let k=-3;k<=3;k++){
      c.fillStyle=k%2?'#6a803c':'#475e2a'
      c.beginPath()
      c.moveTo(157,78)
      c.quadraticCurveTo(160+k*13,49,163+k*19,2+k*k*2)
      c.quadraticCurveTo(160+k*11,51,163,78)
      c.fill()
    }
    // Taper the midrib over the overlapping blade bases.
    c.fillStyle='#ad9c6395'
    c.beginPath()
    c.moveTo(154,1024)
    c.lineTo(160,84)
    c.lineTo(163,1024)
    c.fill()
    const shadow=c.createLinearGradient(0,1024,0,558)
    shadow.addColorStop(0,'#41290fb8')
    shadow.addColorStop(1,'#232b2000')
    c.globalCompositeOperation='source-atop'
    c.fillStyle=shadow
    c.fillRect(0,0,320,1024)
    underpaint(c,'#44532d0e',320,1024)
  })
}

// Older scars have faded into fibre on the lower trunk. The freshly cut
// bases under the crown project beyond the surface and cast deeper shade.
export function palmBark(paint,random) {
  return paint(256,1024,c=>{
    c.fillStyle='#53483b'
    c.fillRect(0,0,256,1024)
    // Wrap a complete row of ten cuts across the seam. Keep the fibres
    // in local coordinates so the entire edge cut repeats exactly.
    const step=256/10
    const fibres=new Float32Array(26*4)
    for(let j=41;j>=-1;j--)for(let i=0;i<10;i++){
      const x=(i+(j&1)*.5)*step+3*Math.sin(j*.86)
      const y=25*j+random()*8-3+3*Math.sin(i*.628+j*.23)
      const h=25+random()*11,tip=8+random()*10
      const older=Math.min(1,Math.max(0,(j-3)/21))
      const light=26+7*older+random()*(22-8*older)
      const hue=21+random()*14
      const chip=1+random()*4
      for(let k=0;k<fibres.length;k++)fibres[k]=random()
      function cut(x){
        const u=x+tip,r=x+step
        const fresh=j<10
        // A ragged diamond of cut wood sits above the dark slot left
        // by the old petiole. Expose more of that slot under the crown.
        c.fillStyle=fresh?'#291b12':'#3b3028'
        c.beginPath()
        c.moveTo(x,y+9)
        c.lineTo(r,y+10)
        c.lineTo(r+1,y+18)
        c.lineTo(u,y+h+5)
        c.lineTo(x-2,y+17)
        c.fill()
        c.fillStyle='hsl('+hue+' '+(30-older*18)+'% '+light+'%)'
        c.beginPath()
        c.moveTo(x,y+12)
        c.lineTo(u-3,y-5)
        c.lineTo(r,y+11)
        c.lineTo(r-chip,y+21)
        c.lineTo(u+3,y+h-4)
        c.lineTo(u,y+h)
        c.lineTo(x+chip,y+20)
        c.fill()
        // The bevels catch a sliver of light. Bleach and fray the
        // lower edges with age while the old central cut fades to grey.
        c.fillStyle=fresh?'#ffe0a38a':'#ffebcd53'
        c.beginPath()
        c.moveTo(x+chip,y+20)
        c.lineTo(u-1,y+h-7)
        c.lineTo(r-chip,y+21)
        c.lineTo(u+3,y+h-4)
        c.lineTo(u,y+h)
        c.fill()
        c.fillStyle='#160e0a4d'
        c.beginPath()
        c.moveTo(u-3,y-5)
        c.lineTo(r,y+11)
        c.lineTo(r-chip,y+21)
        c.lineTo(u+1,y+h-8)
        c.fill()
        for(let k=0;k<fibres.length;k+=4){
          const t=fibres[k]
          const py=y+fibres[k+1]*17+7
          const w=.5+fibres[k+2]*1.65
          const span=fibres[k+3]*(13+9*older)
          c.fillStyle=k%8?'#261c1582':'#eee1cd75'
          if(k<32){
            c.beginPath()
            c.moveTo(x+t*step,py)
            c.lineTo(x+t*step+w,py)
            c.lineTo(u+(t-.5)*18,py+span+6)
            c.fill()
          }else c.fillRect(x+t*step,py,w,span)
        }
        c.strokeStyle=fresh?'#160d09c9':'#291d198a'
        c.lineWidth=fresh?2.4:1.3
        c.beginPath()
        c.moveTo(x,y+15)
        c.lineTo(x+chip,y+21)
        c.lineTo(u,y+h+1)
        c.lineTo(u+chip,y+h-4)
        c.lineTo(r,y+17)
        c.stroke()
      }
      cut(x)
      if(x<3)cut(x+256)
      if(x+step+3>256)cut(x-256)
    }
    const shade=c.createLinearGradient(0,0,0,1024)
    shade.addColorStop(0,'#271602bf')
    shade.addColorStop(.18,'#200f0800')
    shade.addColorStop(.9,'#26140b00')
    shade.addColorStop(1,'#170f0b99')
    c.fillStyle=shade
    c.fillRect(0,0,256,1024)
  })
}

export function bark(paint,random) {
  return paint(192,512,c=>{
    c.fillStyle='#766758'
    c.fillRect(0,0,192,512)
    for(let i=0;i<1900;i++){
      const x=random()*192,y=random()*600-75
      c.strokeStyle=['#49382986','#291c17a6','#d8b99a82','#9d9483a2'][i%4]
      c.lineWidth=.8+random()*4
      c.beginPath()
      c.moveTo(x,y)
      const bend=x+random()*16-8,tip=x+random()*12-6
      const h=21+random()*42
      c.quadraticCurveTo(bend,y+20,tip,y+h)
      c.stroke()
      if(i%19===0){
        c.strokeStyle='#281f18a1'
        c.lineWidth=1.8
        c.beginPath()
        c.moveTo(tip,y+h)
        c.lineTo(bend+9,y+h+5)
        c.lineTo(bend+10,y+h+17)
        c.stroke()
      }
    }
  })
}
