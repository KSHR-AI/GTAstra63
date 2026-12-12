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
          const light=9+10*(1-ly/512)+7*exposure+random()**7*43+.14*dist
          const hue=96+random()*34-18*exposure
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
      const y=985-t*907+random()*4+2.7*tuft
      const reach=Math.min(1,Math.sqrt(t*14),Math.sqrt((1-t)*10))
      const span=(114+random()*30+10*tuft)*(fold<-.85 ? .67 : 1)*reach
      const x=160+side*span
      const tip=y-Math.min(y*.92,18+(48+random()*26+40*t+15*tuft)*reach)
      const bend=y-14-29*t-random()*20+8*tuft
      const w=7+random()*6+1.8*fold
      const brightness=20+random()**1.8*16+8*t+3.5*tuft+2*fold
      const hue=86+random()*24-7*tuft
      const mid=160+side*span*.58
      c.fillStyle='hsl('+hue+' 26% '+brightness+'%)'
      c.beginPath()
      c.moveTo(160,y)
      c.quadraticCurveTo(mid,bend,x,tip)
      c.quadraticCurveTo(mid,bend+w,160,y+8)
      c.fill()
      // Narrow glints along a vein come and go with the turn of the blade.
      c.strokeStyle=fold>.3?'#ffeca950':'#9ab99442'
      c.lineWidth=fold>.3?1.9:1.25
      c.beginPath()
      c.moveTo(160,y+2)
      c.quadraticCurveTo(mid,bend+2,x,tip)
      c.stroke()
      if(fold>.58){
        c.strokeStyle=i%7===0?'#877e52':'#405b3c'
        c.lineWidth=2.3
        c.beginPath()
        c.moveTo(160,y+9)
        c.quadraticCurveTo(mid,bend+15,x+side*2,tip+16+14*tuft)
        c.stroke()
      }
    }
    // Taper the midrib over the overlapping blade bases.
    c.fillStyle='#c4a45fcc'
    c.beginPath()
    c.moveTo(154,1024)
    c.lineTo(160,46)
    c.lineTo(163,1024)
    c.fill()
    const shadow=c.createLinearGradient(0,1024,0,558)
    shadow.addColorStop(0,'#41290fb8')
    shadow.addColorStop(1,'#232b2000')
    c.globalCompositeOperation='source-atop'
    c.fillStyle=shadow
    c.fillRect(0,0,320,1024)
    underpaint(c,'#514d2f08',320,1024)
  })
}

// Older scars have faded into fibre on the lower trunk. The freshly cut
// bases under the crown project beyond the surface and cast deeper shade.
export function palmBark(paint,random) {
  return paint(256,1024,c=>{
    c.fillStyle='#53483b'
    c.fillRect(0,0,256,1024)
    for(let j=41;j>=-1;j--)for(let i=-1;i<9;i++){
      const x=(i+(j&1)*.5)*32+3*Math.sin(j*.86)
      const y=25*j+random()*11-3+3*Math.sin(i*.785+j*.23)
      const h=21+random()*15,u=x+8+random()*14
      const older=Math.min(1,Math.max(0,(j-3)/21))
      const light=25+7*older+random()*(20-8*older)
      c.fillStyle='hsl('+(21+random()*14)+' '+(24-older*14)+'% '+light+'%)'
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(x+random()*4,y+15)
      c.quadraticCurveTo(x+6,y+22,u,y+h)
      c.quadraticCurveTo(u+9,y+h-5,x+30,y+15)
      c.lineTo(x+32,y)
      c.fill()
      c.strokeStyle=j<12?'#291d19ce':'#291d194e'
      c.lineWidth=2
      c.stroke()
      c.beginPath()
      c.moveTo(x+5,y+13)
      c.lineTo(u,y+h-4)
      c.lineTo(x+27,y+13)
      c.strokeStyle=j<12?'#eac89188':'#e2cab74b'
      c.lineWidth=j<12?2.4:1.5
      c.stroke()
      // Broken fibres radiate away from each cut in the skirt.
      if(j<10)for(let k=0;k<6;k++){
        const curl=Math.sin(51*k+i*16-j*25)
        c.strokeStyle=k%3===0?'#ecd29c87':'#1e130ec2'
        c.lineWidth=1+Math.abs(curl)
        c.beginPath()
        c.moveTo(x+5+4*k,y+9)
        c.quadraticCurveTo(u+10*curl,y+h*.8,u+4*curl,y+h+11*curl)
        c.stroke()
      }
      for(let k=0;k<26;k++){
        c.fillStyle=k%2?'#281c1679':'#eee1cd65'
        const px=x+random()*31,py=y+random()*22
        c.fillRect(px,py,1+random()*2,random()*(12+12*older))
      }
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
