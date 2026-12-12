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
      const a=i*2.4+.35*Math.sin(i*18),d=64+random()*92
      const x=256+Math.cos(a)*d,y=235+Math.sin(a)*d
      const bx=203+(i%3)*55,by=325+27*Math.cos(i%3)
      if(i<3)twig(256,453,bx,by,6)
      twig(bx,by,x,y,2+random()*2)
      for(let j=0;j<5;j++){
        const side=a+(j-2)*.89
        const r=21+random()*57
        const u=x+r*Math.cos(side),v=y+r*Math.sin(side)
        const exposure=.5+.5*Math.cos(i*62+j*18.3)
        const spread=30+16*exposure
        twig(x,y,u,v,1.5)
        for(let k=0;k<73;k++) {
          const spin=k*2.4
          const dist=spread*random()**.6
          const lx=u+Math.cos(spin)*dist,ly=v+Math.sin(spin)*dist
          const angle=spin+random()*1.75-.7
          const dx=Math.cos(angle),dy=Math.sin(angle)
          const width=1.9+random()*3.5,len=5.3+random()*5.8
          const light=9+12*(1-ly/512)+6*exposure+random()**6*49+.12*dist
          const hue=90+random()*32-16*exposure
          // Cull after sampling so changing the density does not move the
          // other street fixtures that share this seeded sequence.
          if(lx<12||ly<12||lx>500||ly>500||k>31+26*exposure)continue
          // Each lamina has a cooler underside and a reflective midrib.
          for(const s of [-1,1]){
            c.fillStyle='hsl('+(hue-s*6)+' 29% '+(light+4*s)+'%)'
            c.beginPath()
            c.moveTo(lx-dx*len,ly-dy*len)
            c.quadraticCurveTo(lx+dy*width*2*s,ly-dx*width*2*s,lx+dx*len,ly+dy*len)
            c.fill()
          }
          if(k%5===0&&light>29){
            c.strokeStyle='#ffefb9b8'
            c.lineWidth=1.6
            c.beginPath()
            c.moveTo(lx,ly)
            c.lineTo(lx+dx*len,ly+dy*len)
            c.stroke()
          }
        }
      }
    }
  })
}

// Pinnae on the sunward side catch a narrow strip of gold. Split tips and
// occasional short, turned leaves keep slivers of sky between the ranks.
export function leaflets(paint,random) {
  return paint(320,1024,c=>{
    c.fillStyle='#827047'
    c.beginPath()
    c.moveTo(153,1024)
    c.lineTo(160,1)
    c.lineTo(167,1024)
    c.fill()
    for(const side of [-1,1])for(let i=0;i<97;i++){
      if(random()<.035)continue
      const t=i/97
      const y=972-t*923+random()*7
      const reach=Math.min(1,Math.sqrt(t*12),Math.sqrt((1-t)*9))
      const fan=Math.cos(i*1.09+side*13.91)
      const x=160+side*(103+random()*45+10*fan)*reach
      const tip=y-Math.min(y*.92,(42+random()*48+55*t+16*fan)*reach)
      const bend=y-5-29*t-random()*24
      const w=4.2+random()*6.6+1.5*fan
      const brightness=12+random()**1.6*31+9*t+3*fan
      const hue=76+random()*32+5*fan
      c.fillStyle='hsl('+hue+' 31% '+brightness+'%)'
      c.beginPath()
      c.moveTo(160,y)
      c.quadraticCurveTo((160+x)/2,bend,x,tip)
      c.quadraticCurveTo((160+x)/2,bend+w,160,y+6)
      c.fill()
      c.strokeStyle=brightness>42?'#ffe497be':'#c6ca8455'
      c.lineWidth=brightness>42?2.3:1.15
      c.beginPath()
      c.moveTo(160,y+2)
      c.quadraticCurveTo((160+x)/2,bend+1.5,x,tip)
      c.stroke()
      if(fan>.23){
        c.strokeStyle=i%5===0?'#93874d':'#3a492c'
        c.lineWidth=2
        c.beginPath()
        c.moveTo(160,y+9)
        c.quadraticCurveTo((160+x)/2,bend+15,x+side*2,tip+20+13*fan)
        c.stroke()
      }
    }
    const shadow=c.createLinearGradient(0,1024,0,515)
    shadow.addColorStop(0,'#2a180ec9')
    shadow.addColorStop(1,'#31281600')
    c.globalCompositeOperation='source-atop'
    c.fillStyle=shadow
    c.fillRect(0,0,320,1024)
  })
}

// Older scars have faded into fibre on the lower trunk. The freshly cut
// bases under the crown project beyond the surface and cast deeper shade.
export function palmBark(paint,random) {
  return paint(256,1024,c=>{
    c.fillStyle='#403329'
    c.fillRect(0,0,256,1024)
    for(let j=41;j>=-1;j--)for(let i=-1;i<9;i++){
      const x=(i+(j&1)*.5)*32+3*Math.sin(j*.86)
      const y=25*j+random()*11-3
      const h=21+random()*15,u=x+8+random()*14
      const older=Math.min(1,Math.max(0,j/21))
      c.fillStyle='hsl('+(20+random()*16)+' '+(25-older*12)+'% '+(25+random()*23)+'%)'
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(x+random()*4,y+15)
      c.lineTo(u,y+h)
      c.lineTo(x+30,y+15)
      c.lineTo(x+32,y)
      c.fill()
      c.strokeStyle=j<12?'#291d19ce':'#291d1977'
      c.lineWidth=2
      c.stroke()
      c.beginPath()
      c.moveTo(x+5,y+13)
      c.lineTo(u,y+h-4)
      c.lineTo(x+27,y+13)
      c.strokeStyle=j<12?'#eac89188':'#e2cab777'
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
        c.fillStyle=k%2?'#281c16a3':'#e9cdaa71'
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
