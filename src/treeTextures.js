// A spray branches twice, with open space between the tips. Lighter leaf
// faces collect at twig ends. Sparse highlights break up the backlit rim.
export function broadleaf(paint,random) {
  return paint(512,512,c=>{
    c.lineCap='round'
    function twig(x,y,u,v,w) {
      c.lineWidth=w
      c.strokeStyle=w>3?'#403829':'#635038'
      c.beginPath()
      c.moveTo(x,y)
      c.quadraticCurveTo(x+(u-x)*.4,y+(v-y)*.7,u,v)
      c.stroke()
    }
    for(let i=0;i<9;i++){
      const a=i*2.4,d=64+random()*68
      const x=256+Math.cos(a)*d,y=225+Math.sin(a)*d
      twig(256,509,x,y,3+random()*2)
      for(let j=0;j<5;j++){
        const side=a+(j-2)*1.04
        const r=43+random()*37
        const u=x+r*Math.cos(side),v=y+r*Math.sin(side)
        twig(x,y,u,v,1.6)
        for(let k=0;k<73;k++) {
          const spin=k*2.4
          const dist=58*Math.sqrt(random())
          const lx=u+Math.cos(spin)*dist,ly=v+Math.sin(spin)*dist
          const angle=spin+random()-.5
          const dx=Math.cos(angle),dy=Math.sin(angle)
          const width=2.1+random()*3.4,len=6+random()*6
          const light=18+16*(1-ly/512)+random()**3*28+.16*dist
          c.fillStyle='hsl('+(62+random()*31)+' 34% '+light+'%)'
          c.beginPath()
          c.moveTo(lx-dx*len,ly-dy*len)
          c.quadraticCurveTo(lx+dy*width*2,ly-dx*width*2,lx+dx*len,ly+dy*len)
          c.quadraticCurveTo(lx-dy*width*2,ly+dx*width*2,lx-dx*len,ly-dy*len)
          c.fill()
          if(k%4===0) {
            c.strokeStyle='#fff4af90'
            c.lineWidth=1.35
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

export function leaflets(paint,random) {
  return paint(320,1024,c=>{
    c.fillStyle='#ae934e'
    c.beginPath()
    c.moveTo(148,1024)
    c.lineTo(160,1)
    c.lineTo(172,1024)
    c.fill()
    for(const side of [-1,1])for(let i=0;i<97;i++){
      if(random()<.035)continue
      const t=i/97
      const y=965-t*916+random()*7
      const reach=Math.min(1,Math.sqrt(t*8),Math.sqrt((1-t)*6))
      const x=160+side*(110+random()*49)*reach
      const tip=y-Math.min(y*.96,(27+random()*76)*reach)
      const bend=y+6-random()*38
      const w=7+random()*8
      const brightness=21+random()*30+11*t
      c.fillStyle='hsl('+(59+random()*21)+' 42% '+brightness+'%)'
      c.beginPath()
      c.moveTo(160,y)
      c.quadraticCurveTo((160+x)/2,bend,x,tip)
      c.quadraticCurveTo((160+x)/2,bend+w,160,y+11)
      c.fill()
      c.strokeStyle=i%3===1?'#ffda7db5':'#fae8a058'
      c.lineWidth=1.6
      c.beginPath()
      c.moveTo(160,y+2)
      c.quadraticCurveTo((160+x)/2,bend+1,x,tip)
      c.stroke()
      if(i%4===1){
        // Narrow, separated pinnae between the thicker ranks of leaves.
        c.strokeStyle='#b6bd6b'
        c.lineWidth=2.6
        c.beginPath()
        c.moveTo(160,y+9)
        c.quadraticCurveTo((160+x)/2,bend+14,x+side*8,tip+17)
        c.stroke()
      }
    }
    const shadow=c.createLinearGradient(0,1024,0,418)
    shadow.addColorStop(0,'#26160dcc')
    shadow.addColorStop(1,'#37261000')
    c.globalCompositeOperation='source-atop'
    c.fillStyle=shadow
    c.fillRect(0,0,320,1024)
  })
}

// Old cut frond bases form offset diamond-shaped scars. Add split fibres,
// rough edges and narrow ridges under the sun-worn face of each scar.
export function palmBark(paint,random) {
  return paint(256,1024,c=>{
    c.fillStyle='#39291e'
    c.fillRect(0,0,256,1024)
    for(let j=41;j>=-1;j--)for(let i=-1;i<9;i++){
      const x=(i+(j&1)*.5)*32,y=25*j+random()*6
      const h=24+random()*11,u=x+11+random()*10
      c.fillStyle='hsl('+(23+random()*12)+' 22% '+(33+random()*19)+'%)'
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(x+random()*4,y+17)
      c.lineTo(u,y+h)
      c.lineTo(x+30,y+18)
      c.lineTo(x+32,y)
      c.fill()
      c.strokeStyle='#291d19ce'
      c.lineWidth=2
      c.stroke()
      c.beginPath()
      c.moveTo(x+5,y+16)
      c.lineTo(u,y+h-4)
      c.lineTo(x+26,y+17)
      c.strokeStyle='#f5d5a371'
      c.lineWidth=2
      c.stroke()
      for(let k=0;k<26;k++){
        c.fillStyle=k%2?'#291c134d':'#f5d5a34d'
        c.fillRect(x+random()*31,y+random()*20,1+random()*2,random()*14)
      }
    }
    const shade=c.createLinearGradient(0,0,0,1024)
    shade.addColorStop(0,'#24130ab0')
    shade.addColorStop(.23,'#23130900')
    shade.addColorStop(.91,'#2c201b00')
    shade.addColorStop(1,'#170f0b97')
    c.fillStyle=shade
    c.fillRect(0,0,256,1024)
  })
}

export function bark(paint,random) {
  return paint(192,512,c=>{
    c.fillStyle='#756254'
    c.fillRect(0,0,192,512)
    for(let i=0;i<1900;i++){
      const x=random()*192,y=random()*600-75
      c.strokeStyle=['#49382969','#301c134d','#d8b99a62','#948475a2'][i%4]
      c.lineWidth=.8+random()*4
      c.beginPath()
      c.moveTo(x,y)
      c.quadraticCurveTo(x+random()*13-7,y+20,x+random()*10-5,y+22+random()*54)
      c.stroke()
    }
  })
}
