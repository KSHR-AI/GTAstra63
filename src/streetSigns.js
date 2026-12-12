import * as T from 'three'
import {enamelMaterial} from './street-lamps.js'

const north = ['Van Ness','Polk','Larkin','Leavenworth','Hyde','Jones','Taylor','Mason','Powell']
const east = ['Bay','North Point','Beach','Francisco','Chestnut','Lombard','Greenwich','Filbert','Union']

// One atlas for the painted enamel, LED lenses and crossing indicators.
// Signal changes only rewrite the UVs of the affected faces.
export function streetSigns(scene,paint) {
  const frames=[]
  const atlas=paint(1024,2048,c=>{
    function panel(x,y,w,h) {
      frames.push([(x+1)/1024,1-(y+h-1)/2048,(x+w-1)/1024,1-(y+1)/2048])
      c.setTransform(1,0,0,1,x,y)
    }
    c.textAlign='center'
    const disc=(x,y,r,color)=>{
      c.fillStyle=color
      c.beginPath()
      c.arc(x,y,r,0,Math.PI*2)
      c.fill()
    }
    function rivet(x,y){
      disc(x,y+1,6,'#0d100fc0')
      disc(x,y,4.8,'#9b9076')
      disc(x-1,y-1,2.7,'#e5d9bb')
    }
    ;[...north,...east].forEach((name,i)=>{
      panel(i%2*512,Math.floor(i/2)*116,512,116)
      c.fillStyle='#cfc6a9'
      c.fillRect(0,0,512,116)
      const green=c.createLinearGradient(48,0,105,116)
      green.addColorStop(0,'#234b43')
      green.addColorStop(.46,'#133e37')
      green.addColorStop(1,'#0b302c')
      c.fillStyle=green
      c.fillRect(5,5,502,106)
      c.fillStyle='#e1d9bf'
      c.font='bold 88px Arial'
      c.fillText(name,211,88,353)
      c.font='bold 49px Arial'
      c.fillText(i===0?'Av':'St',454,60)
      for(const x of [18,494])for(const y of [18,98])rivet(x,y)
      // Salt pits and nicks, concentrated on the exposed rolled rim.
      for(let j=1;j<=480;j++){
        const x=512*((j*.618034+i*.178)%1),y=116*((j*.414214+i*.311)%1)
        const edge=Math.min(x,512-x,y,116-y)<8
        c.fillStyle=j%3?'#140e0942':'#fff1ce3d'
        c.fillRect(x,y,edge?4:1.7,edge?2:1)
      }
    })
    for(let active=0;active<3;active++){
      panel(active*168,1088,168,480)
      c.fillStyle='#171819'
      c.fillRect(0,0,168,480)
      for(let i=0;i<3;i++){
        const y=80+i*160
        const rim=c.createLinearGradient(45,y-75,82,y+75)
        rim.addColorStop(0,'#74675a')
        rim.addColorStop(.23,'#393634')
        rim.addColorStop(1,'#131315')
        disc(84,y,75,rim)
        disc(84,y,70,'#090909')
        const glass=c.createRadialGradient(72,y+22,4,84,y,63)
        glass.addColorStop(0,i===active?['#ff401a','#ffbe28','#11d6ac'][i]:
          ['#331d1c','#352b21','#16272a'][i])
        glass.addColorStop(1,i===active?['#bb1305','#b25f0d','#008570'][i]:'#0b0c0d')
        disc(84,y,59,glass)
        for(const x of [11,157])rivet(x,y-65)
        c.fillStyle='#080808'
        c.fillRect(0,y+78,168,2)
        if(i===active){
          for(let j=-7;j<=7;j++)for(let k=-7;k<=7;k++){
            const x=9*k+(j%2)*4.5,v=8*j
            if(x*x+v*v<55*55)
              disc(84+x,y+v,3,['#ff8867','#fff6ab','#86ffdf'][i])
          }
        }
      }
    }
    for(const walk of [true,false]){
      panel(walk?540:760,1088,192,192)
      c.fillStyle='#18191c'
      c.fillRect(0,0,192,192)
      for(const x of [11,181])for(const y of [11,181])rivet(x,y)
      c.strokeStyle=c.fillStyle=walk?'#f3e8d0':'#f4582f'
      c.lineCap='round'
      c.lineJoin='round'
      c.lineWidth=14
      if(walk) {
        c.beginPath()
        c.arc(99,40,13,0,Math.PI*2)
        c.fill()
        c.beginPath()
        c.moveTo(55,99)
        c.lineTo(77,70)
        c.lineTo(95,66)
        c.lineTo(112,89)
        c.lineTo(136,98)
        c.moveTo(95,66)
        c.lineTo(88,103)
        c.lineTo(112,126)
        c.lineTo(121,159)
        c.moveTo(88,103)
        c.lineTo(57,157)
        c.stroke()
      } else {
        c.fillRect(56,81,80,63)
        c.fillRect(69,132,58,20)
        c.beginPath()
        for(let i=0;i<4;i++){
          c.moveTo(63+i*22,93)
          c.lineTo(63+i*22,33+Math.abs(1-i)*9)
        }
        c.moveTo(115,128)
        c.lineTo(155,85)
        c.stroke()
      }
      c.fillStyle='#08080c45'
      for(let j=0;j<192;j+=7)c.fillRect(0,j,192,1.5)
    }
    panel(540,1320,288,384)
    c.fillStyle='#e4e0d4'
    c.fillRect(0,0,288,384)
    c.strokeStyle=c.fillStyle='#205c49'
    c.lineWidth=8
    c.strokeRect(12,12,264,360)
    c.font='bold 102px Arial'
    c.fillText('2',69,134)
    c.font='bold 54px Arial'
    c.fillText('HOUR',187,94,146)
    c.font='bold 55px Arial'
    c.fillText('PARKING',144,197,237)
    c.font='bold 43px Arial'
    c.fillText('8 AM – 6 PM',144,260,230)
    c.font='bold 33px Arial'
    c.fillText('MON – SAT',144,323)
  })
  const positions=[],indices=[],uv=[],signals=[],indicators=[]
  function frame(start,id) {
    const [l,b,r,t]=frames[id]
    uv[start]=l; uv[start+1]=b
    uv[start+2]=r; uv[start+3]=b
    uv[start+4]=l; uv[start+5]=t
    uv[start+6]=r; uv[start+7]=t
  }
  function face(x,y,z,w,h,angle,id) {
    const start=uv.length, i=positions.length/3
    for(const v of [-.5,.5])for(const u of [-.5,.5]){
      positions.push(x+Math.cos(angle)*w*u,y+h*v,z-Math.sin(angle)*w*u)
      indicators.push(id>=18&&id<=22)
    }
    indices.push(i,i+1,i+2,i+2,i+1,i+3)
    frame(start,id)
    return start
  }
  function traffic(x,y,z,a,alongX,cx,cz){
    const lamps=face(x,y,z,.436,1.22,a,18)
    const walk=face(x,y-1.09,z,.431,.431,a,22)
    signals.push({lamps,walk,alongX,cx,cz,state:-1})
  }
  function install(signalPhase) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2).setUsage(T.DynamicDrawUsage))
    g.setIndex(indices)
    const signs=new T.Mesh(g,enamelMaterial(g,atlas,indicators))
    scene.add(signs)
    return time=>{
      let changed=false
      for(const s of signals) {
        const phase=signalPhase(time,s.cx,s.cz)
        const dir=s.alongX?'east':'north'
        const state=phase===dir?2:phase===dir+'-yellow'?1:0
        if(s.state===state)continue
        s.state=state
        frame(s.lamps,18+state)
        frame(s.walk,state===2?21:22)
        changed=true
      }
      if(changed) {
        g.attributes.uv.array.set(uv)
        g.attributes.uv.needsUpdate=true
      }
    }
  }
  return {face,traffic,install}
}
