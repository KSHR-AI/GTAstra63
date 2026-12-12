// Small forks overlap in the core. Light comes through the gaps between
// the last twigs, where the leaves turn in different directions.
export function broadleaf(paint,random) {
  return paint(512,512,c=>{
    c.lineCap='round'
    function twig(x,y,u,v,w) {
      c.lineWidth=w
      c.strokeStyle=w>3?'#47382a':'#574931'
      c.beginPath()
      c.moveTo(x,y)
      c.quadraticCurveTo(x+(u-x)*.29,y+(v-y)*.81,u,v)
      c.stroke()
    }
    for(let i=0;i<9;i++){
      const a=i*2.4+.15*Math.sin(i*18),d=65+random()*82
      const x=256+Math.cos(a)*d,y=246+Math.sin(a)*d
      twig(256,509,x,y,3+random()*2)
      for(let j=0;j<5;j++){
        const side=a+(j-2)*.97
        const r=38+random()*34
        const u=x+r*Math.cos(side),v=y+r*Math.sin(side)
        twig(x,y,u,v,1.5)
        for(let k=0;k<73;k++) {
          const spin=k*2.4
          const dist=55*Math.sqrt(random())
          const lx=u+Math.cos(spin)*dist,ly=v+Math.sin(spin)*dist
          const angle=spin+random()-.5
          const dx=Math.cos(angle),dy=Math.sin(angle)
          const width=2.2+random()*3.4,len=6.7+random()*6
          const light=12+16*(1-ly/512)+random()**4*45+.18*dist
          const hue=64+random()*33
          if(lx<11||ly<12||lx>501||ly>500)continue
          // Each lamina has a cooler underside and a reflective midrib.
          for(const s of [-1,1]){
            c.fillStyle='hsl('+(hue-s*3)+' 32% '+(light+5*s)+'%)'
            c.beginPath()
            c.moveTo(lx-dx*len,ly-dy*len)
            c.quadraticCurveTo(lx+dy*width*2*s,ly-dx*width*2*s,lx+dx*len,ly+dy*len)
            c.fill()
          }
          if(k%5===0){
            c.strokeStyle='#fff5b4c4'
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
    c.fillStyle='#c6a968'
    c.beginPath()
    c.moveTo(151,1024)
    c.lineTo(160,1)
    c.lineTo(169,1024)
    c.fill()
    for(const side of [-1,1])for(let i=0;i<97;i++){
      if(random()<.035)continue
      const t=i/97
      const y=976-t*935+random()*7
      const reach=Math.min(1,Math.sqrt(t*12),Math.sqrt((1-t)*9))
      const x=160+side*(98+random()*61)*reach
      const tip=y-Math.min(y*.92,(68+random()*75)*reach)
      const bend=y-12-random()*42
      const w=5+random()*7
      const brightness=18+random()*32+13*t
      const hue=60+random()*23
      c.fillStyle='hsl('+hue+' 40% '+brightness+'%)'
      c.beginPath()
      c.moveTo(160,y)
      c.quadraticCurveTo((160+x)/2,bend,x,tip)
      c.quadraticCurveTo((160+x)/2,bend+w,160,y+9)
      c.fill()
      c.strokeStyle=i%3===1?'#ffde78cf':'#f8e79171'
      c.lineWidth=i%4===0?2.3:1.25
      c.beginPath()
      c.moveTo(160,y+2)
      c.quadraticCurveTo((160+x)/2,bend+1.5,x,tip)
      c.stroke()
      if(i%3!==1){
        c.strokeStyle=i%5===0?'#bdb861':'#566735'
        c.lineWidth=2.4
        c.beginPath()
        c.moveTo(160,y+9)
        c.quadraticCurveTo((160+x)/2,bend+15,x+side*5,tip+28)
        c.stroke()
      }
    }
    const shadow=c.createLinearGradient(0,1024,0,487)
    shadow.addColorStop(0,'#341e11aa')
    shadow.addColorStop(1,'#4b310900')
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
      c.fillStyle='hsl('+(21+random()*14)+' '+(25-older*10)+'% '+(30+random()*23)+'%)'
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
      c.strokeStyle='#f5d5a388'
      c.lineWidth=2
      c.stroke()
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
