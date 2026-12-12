// Artwork and timing for the Paloma's 36-second short.
// Paint the cut-outs once. All motion is a function of the projection
// clock so entering the theatre mid-reel needs no simulation or catch-up.
export function lastFerry(){
  if(typeof document==='undefined'||typeof Path2D==='undefined')return {canvas:null,draw(){}}
  const width=1056,height=480,ink='#102039',ivory='#fff2c5',gold='#ffc66f'
  const {sin,cos,PI}=Math
  const clamp=t=>Math.min(1,Math.max(0,t))
  const ease=t=>clamp(t)**2*(3-2*clamp(t))
  let seed=1937
  const random=()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
  function sheet(w,h){
    const canvas=document.createElement('canvas')
    canvas.width=w
    canvas.height=h
    return canvas
  }
  const canvas=sheet(width,height)
  let c=canvas.getContext('2d',{alpha:false})
  function layer(w,h,paint){
    const parent=c,art=sheet(w,h)
    c=art.getContext('2d')
    paint()
    c=parent
    return art
  }
  function box(fill,x,y,w,h){
    c.fillStyle=fill
    c.fillRect(x,y,w,h)
  }
  function disc(fill,x,y,r,h=r){
    c.beginPath()
    c.ellipse(x,y,r,h,0,0,2*PI)
    c.fillStyle=fill
    c.fill()
  }
  function wash(y,h,...colors){
    const g=c.createLinearGradient(0,y,0,y+h)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function glow(color,x,y,r){
    const gradient=c.createRadialGradient(x,y,0,x,y,r)
    gradient.addColorStop(0,color)
    gradient.addColorStop(1,color.slice(0,7)+'00')
    box(gradient,x-r,y-r,2*r,2*r)
  }
  function path(color,shape,weight=0){
    const p=new Path2D(shape)
    if(weight){
      c.strokeStyle=color
      c.lineWidth=weight
      c.stroke(p)
    }else{
      c.fillStyle=color
      c.fill(p,'evenodd')
    }
  }
  function line(color,weight,x,y,u,v){
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(u,v)
    c.lineWidth=weight
    c.strokeStyle=color
    c.stroke()
  }
  function at(x,y,k,draw){
    c.save()
    c.translate(x,y)
    c.scale(k,k)
    draw()
    c.restore()
  }
  function type(label,size,tracking,y,color){
    c.font='bold '+size+'px sans-serif'
    c.textAlign='center'
    c.fillStyle=color
    for(let i=0;i<label.length;i++)c.fillText(label[i],(i-label.length/2+.5)*tracking,y)
  }
  // Hand-cut lettering with a stepped drop shadow.
  const title=layer(620,260,()=>{
    const caps={
      L:'M0 0H15V92H40V100H0Z',
      A:'M0 100L18 0H30L49 100H33L30 79H11L8 100ZM12 71H28L20 21Z',
      S:'M43 26H29V17C29 1 8 5 11 21C14 39 44 55 44 77C44 112 -2 109 0 77V71H14V83C14 99 36 95 32 77C28 58 0 44 0 22C0 -9 44 -9 43 20Z',
      T:'M0 0H44V8H29V100H14V8H0Z',
      F:'M0 0H38V8H15V55H34V63H15V100H0Z',
      E:'M0 0H38V8H15V55H34V63H15V92H38V100H0Z',
      R:'M0 0H20Q43 0 43 26V35Q43 53 31 59L47 100H30L17 62H15V100H0ZM15 7V55H18Q28 55 28 37V25Q28 7 18 7Z',
      Y:'M0 0H16L28 46L40 0H48L31 60V100H16V60Z'
    }
    const letters='LAST FERRY',steps=[46,56,52,49,22,46,47,54,53,48]
    for(let i=5;i>=0;i--)at(52+i,85+1.5*i,1.07,()=>{
      c.scale(1,1.04)
      const fill=i?'#272036':wash(0,100,'#ffffdf','#ffebb4')
      for(let j=0;j<letters.length;j++){
        if(caps[letters[j]])path(fill,caps[letters[j]])
        c.translate(steps[j],0)
      }
    })
    at(305,-6,1,()=>{
      type('PALOMA PICTURES',17,20,59,ivory)
      type('A BAY NOCTURNE',14,19,244,ink)
      for(const side of [-1,1]){
        c.scale(side,1)
        path(gold,'M162 52L182 49L252 52L182 55Z')
        path(ink,'M148 239L160 236L220 239L160 242Z')
        c.scale(side,1)
      }
    })
  })
  const ferry=layer(1300,560,()=>{
    c.scale(2,2)
    c.translate(325,254)
    const shadow='#522c3e',red='#cf4227',lit='#fff5bd'
    // Rigging, signal halyards, funnel and whistle.
    path(ink,'M-280 -53L-211 -184L168 -238L291 -63M-211 -176Q-70 -121 168 -224M-213 -177L-47 -188L161 -102',1.6)
    for(const [x,y] of [[-211,-190],[168,-246]]){
      box(ink,x-2,y,4,-y-70)
      box(gold,x+1,y,1,-y-70)
      disc(ivory,x,y,3)
      box(ink,x-29,y+42,57,3)
      path(ink,'M'+(x-29)+' '+(y+42)+'l29 12 28 -12',1.5)
    }
    path(ink,'M-82 -114L-99 -195H-46L-28 -114Z')
    path(red,'M-95 -176H-42L-34 -143H-88Z')
    path('#f69345','M-55 -176H-43L-36 -143H-48Z')
    path(ivory,'M-91 -163H-39L-38 -157H-90Z')
    box(ink,-102,-199,58,6)
    box(ink,-23,-176,5,53)
    box(gold,-25,-175,8,13)
    // Saloons, pilot house, wraparound promenades and balustrades.
    function cabin(x,y,w,h){
      const roof=y-h
      box('#d77842',x,roof,w,h)
      box(lit,x+w-47,roof,47,h)
      box(ink,x,roof,w,4)
      box(ink,x-10,roof-5,w+20,5)
      box(gold,x-11,roof-7,w+22,2)
      for(let i=x+6;i<x+w-12;i+=16){
        box(shadow,i,roof+5,12,h-11)
        box(random()>.27?lit:'#ef8d44',i+2,roof+8,8,h-15)
      }
    }
    cabin(102,-131,98,37)
    cabin(-148,-90,345,37)
    cabin(-243,-44,490,39)
    for(const [a,b,y] of [[-269,267,-43],[-234,244,-86],[-158,207,-130]]){
      box(ink,a,y,b-a,6)
      box(lit,a,y-3,b-a,3)
      box(shadow,a,y-17,b-a,2)
      for(let x=a;x<b;x+=10)box(shadow,x,y-17,1,15)
      if(y>-130)for(let x=a+42;x<b-34;x+=32)box(ink,x,y-41,3,41)
    }
    for(const x of [-163,-59,45])at(x,-103,1,()=>{
      path(ink,'M-8 -9L0 -39H64L77 -9',3)
      path(ink,'M-14 -13H88Q82 4 68 6H2Z')
      path('#ffc673','M-12 -12H87L82 -6H-7Z')
    })
    // Deckhands silhouetted against the cabin lights.
    for(const x of [-223,-209,-200,188,198,216,221,249])at(x,-45,1,()=>{
      disc(ink,0,-23,3.4)
      path(ink,'M-6 0L-4 -18Q0 -23 4 -18L6 0Z')
    })
    path(ink,'M-309 -59Q103 -22 312 -69L281 -13L245 1H-248Q-291 -6 -309 -59Z')
    path('#30435b','M-294 -51Q78 -19 251 -52L211 -12H-240Z')
    path(red,'M-275 -13H281L250 2H-247Z')
    path(gold,'M-309 -58Q68 -22 312 -68',3)
    for(let i=-243;i<217;i+=21)disc(lit,i,-23-i*i*.00018,3.2)
    at(264,-36,1,()=>type('PALOMA',10,9,0,ivory))
    disc(ink,240,-104,8)
    disc(lit,244,-104,5)
    glow('#ffbf4880',244,-104,28)
  })
  const bridge=layer(1750,354,()=>{
    const rust='#813239',light='#ef663c'
    const deck=x=>311-.069*x
    for(const offset of [-18,18]){
      const cable=x=>{
        const t=(x-offset-624)/353
        if(t<0)return 135-480*t
        if(t>1)return 27+480*(t-1)-210*(t-1)**2
        return 135-108*t+548*t*(1-t)
      }
      for(let x=423;x<1280;x+=5){
        const y=cable(x)
        if(y>=deck(x))continue
        line(rust,4,x,y,x+5,cable(x+5))
        if(x%15===3)line(rust,1.3,x,y,x,deck(x))
      }
    }
    for(const [x,k] of [[624,.61],[977,1]]){
      at(x,deck(x),k,()=>{
        box(ink,-68,82,136,54)
        box(rust,-53,39,106,47)
        for(let i=-202;i<60;i+=47){
          box(rust,-35,i,70,10)
          box(light,-35,i,70,3)
        }
        for(const u of [-35,19]){
          box(rust,u,-222,16,301)
          box(light,u,-222,6,301)
          box(ink,u+13,-222,3,301)
          box(rust,u-2,-221,19,6)
          disc(ivory,u+8,-225,2.5)
        }
      })
    }
    for(let x=403;x<1377;x+=15){
      line(rust,2,x,deck(x),x+8,deck(x)+12)
      line(rust,2,x+8,deck(x)+12,x+15,deck(x+15))
      if(x%30===13)disc(ivory,x,deck(x)-4,1.8)
    }
    for(const dy of [0,13])line(rust,6,403,deck(403)+dy,1377,deck(1377)+dy)
    path('#58384b','M0 351V277L122 262L288 295L379 263L427 249L491 271L519 307L544 311L578 351ZM1065 351L1149 256L1274 216L1433 119L1750 185V354Z')
  })
  const skyline=layer(1660,354,()=>{
    for(let row=0;row<3;row++){
      const color=['#704465','#412f52',ink][row]
      for(let x=-10;x<1660;){
        const w=18+Math.floor(random()*41)
        const top=339-(2-row)*random()*91-27-24*sin(x*.015)
        box(color,x,top,w,355-top)
        box(color,x+5,top-9,w/2,10)
        if(row===0)box(color,x+w/2,top-37,2,38)
        for(let y=top+6;y<350;y+=11){
          for(let u=x+4;u<x+w-5;u+=9){
            if(random()<.42)box(random()<.4?gold:'#e68656',u,y,4,5)
          }
        }
        x+=w-1
      }
    }
    at(1270,350,1,()=>{
      path(ink,'M-39 0L-29 -194L-21 -209V-239L-13 -245L0 -307L13 -245L21 -239V-209L29 -194L39 0Z')
      for(let i=-1;i<=1;i++){
        disc(gold,12*i,-222,3)
        box(gold,12*i-3,-222,6,15)
      }
      box(ink,-28,-240,56,4)
      box(ink,-27,-206,54,4)
      path('#d46948','M18 -201L27 -188L39 0H23Z')
      for(const y of [-188,-246,-124])box('#dd7843',-33,y,66,6)
      for(let i=-3;i<=3;i++)box(gold,i*7-1,-110,3,73)
      glow('#ffd48485',0,-157,82)
      disc(ink,0,-157,24)
      disc(ivory,0,-157,21)
      for(let i=0;i<12;i++)disc(ink,17*sin(i*PI/6),-157+17*cos(i*PI/6),1.4)
      path(ink,'M-10 -164L0 -157V-172',3)
      disc(ivory,0,-306,3)
      box(ink,-225,-46,450,46)
      box('#d16b47',-228,-47,456,3)
      path(ink,'M-208 -47L-173 -60H173L208 -47Z')
      path(ink,'M-62 -40L0 -72L62 -40Z')
      path('#d16b47','M-62 -45L0 -72L62 -45',3)
      for(let x=-210;x<209;x+=28){
        disc(gold,x,-21,9)
        box(gold,x-9,-21,18,21)
        box(ink,x-9,-19,18,2)
        box(ink,x-1,-27,2,27)
        glow('#ffb24655',x,-17,32)
      }
    })
  })
  const skies=[
    ['#233653','#b75457','#ff9161','#ffde93'],
    ['#38365b','#e66157','#ffb257','#ffe4a7'],
    ['#132342','#503759','#be5661','#ffb768'],
    ['#071631','#0e3250','#2b7483','#8baca5']
  ].map((colors,i)=>layer(width,350,()=>{
    box(wash(0,350,...colors),0,0,width,350)
    const x=[797,771,268,728][i],y=[190,254,172,120][i]
    if(i<2)at(x,y,1,()=>{
      for(let r=0;r<28;r++){
        c.rotate(PI/14)
        path('#ffea9e0c','M0 0L930 -77V57Z')
      }
    })
    glow(i===3?'#fcf6c85d':'#ffa339bb',x,y,325)
    disc(ivory,x,y,[107,149,65,58][i])
    if(i>=2)for(let j=0;j<120;j++)disc('#ffffdaae',random()*width,random()*189,random()*1.2)
    for(let j=0;j<22;j++){
      const u=random()*1250-120,v=95+random()*193
      at(u,v,.3+random(),()=>path(i===3?'#45859a3a':'#ffcb872c','M-156 0L38 -8L2 -5L88 -4L180 0L17 4L70 7L-64 5L-8 1Z'))
    }
    for(let j=0;j<2;j++){
      c.fillStyle=i===3?'#14314c':j?'#6c455c':'#ae5961'
      c.beginPath()
      c.moveTo(-1,350)
      for(let u=-1;u<1120;u+=28){
        c.lineTo(u,282+j*39+24*sin(u*.013+j*1.4)+12*random()+10*cos(u*.038))
      }
      c.lineTo(1120,350)
      c.fill()
    }
  }))
  // The red bell buoy crosses the camera as the ferry reaches the quay.
  const buoy=layer(158,194,()=>{
    c.translate(79,182)
    path('#8d2f30','M-61 -24H61L50 -2H-50Z')
    box(ink,-63,-26,126,7)
    box('#ef6a40',-48,-17,30,12)
    path(ink,'M-32 -24L-12 -125H12L32 -24H24L7 -118H-7L-24 -24Z')
    path(ink,'M-23 -26L17 -77H-17L23 -26M0 -125V-151',4)
    path('#ec7842','M-14 -82V-90L-8 -94V-109Q0 -124 8 -109V-94L14 -90V-82Z')
    box(ink,-24,-125,48,8)
    disc(gold,0,-141,8)
  })
  const vignette=layer(width,height,()=>{
    c.scale(1,.53)
    const tint=c.createRadialGradient(528,455,320,528,455,702)
    tint.addColorStop(0,'#100b2600')
    tint.addColorStop(.75,'#100b2620')
    tint.addColorStop(1,'#100b2664')
    box(tint,0,0,width,910)
  })
  const puff=layer(96,96,()=>glow('#603450',48,48,48))
  const flecks=Array.from({length:612},()=>[random(),random(),random()])
  function sea(t,scene){
    const light=[792,771,268,728][scene]
    box(wash(350,130,['#c36752','#e27a58','#75506b','#245073'][scene],'#25425c','#0b1b32'),0,350,width,130)
    for(const [u,v,q] of flecks){
      const d=v*v
      const x=u*1190-65+sin(t*2+q*86)*(3+18*d)
      const y=350+d*130
      const lit=Math.abs(x-light)<(scene===0?96:45)*q+55*d
      box(lit?(scene===3?'#ffebbb92':ivory):q>.4?'#ffc99147':'#1418365e',x,y,3+(q+.2)*d*74+14*q,1+3*d)
    }
    if(scene===2)for(let i=0;i<68;i++){
      const x=1270-65*t+13*sin(i+t*3)+33*cos(i*115)
      box('#ffbe79a5',x,350+i*1.6,14,1.6)
      box('#ff975880',x+180*cos(i),350+i,24,1.8)
    }
  }
  function birds(t,x,y,k){
    for(let i=0;i<5;i++)at(x-i*49*k,y+sin(i*4)*26*k+19*sin(t*1.5+i),k*(1-i*.13),()=>{
      const h=9*sin(t*4+i*1.1)
      c.beginPath()
      c.moveTo(-24,h)
      c.quadraticCurveTo(-9,h-11,0,0)
      c.quadraticCurveTo(10,h-11,24,h)
      c.quadraticCurveTo(9,h-6,0,6)
      c.quadraticCurveTo(-10,h-6,-24,h)
      c.fillStyle=ink
      c.fill()
    })
  }
  function crossing(t,x,y,k,scene){
    at(x,y,k,()=>{
      for(let i=0;i<70;i++){
        const phase=(2+t*.8+i*.37)%1
        box('#fff0ca78',254-phase*720,cos(i*92)*5+phase*19,8+phase*27,1.4)
      }
      for(let i=0;i<10;i++){
        c.globalAlpha=.24-i*.022
        c.drawImage(ferry,0,480-i*26,1300,26,-325+8*sin(t*5+i),i*6,650,6)
      }
      c.globalAlpha=1
      c.translate(0,2*sin(t*3))
      c.rotate(.012*sin(t*2.3))
      for(let i=0;i<24;i++){
        const p=(1+i/24+t*.32)%1
        const r=23+p*71
        const rise=(scene===0?48:85)*(1-Math.exp(-p*4))
        c.globalAlpha=.82*(1-p)
        c.drawImage(puff,-74-p*456-r,-200-rise+10*sin(27*p+t*2)-r,r*2,r*2)
      }
      if(scene===1&&t<2.6)for(let i=0;i<24;i++){
        const p=(t-i*.045)*.7
        if(p>0&&p<1){
          c.globalAlpha=.67*(1-p)
          disc(ivory,-21-202*p*p,-177-p*94+6*sin(i*.5),4+p*24)
        }
      }
      c.globalAlpha=1
      c.drawImage(ferry,-325,-254,650,280)
      const bob=6*sin(9*t)
      line('#da382b',10,167,-234,124,-227+bob)
      line(ivory,4,167,-230,124,-223+bob)
      for(let i=0;i<29;i++){
        const p=(3+t*1.5+i/29)%1
        disc(ivory,295-p*186,-1-5*sin(PI*p*2.2)+sin(i*7+t*15)*3,11-p*8,2.5)
        if(i%2===0)disc(ivory,288-p*56,-3-12*sin(PI*p)+3*cos(i*8),2.1-p)
      }
    })
  }
  function point(t){
    at(202,352,1,()=>{
      const beam=c.createLinearGradient(0,0,952,0)
      beam.addColorStop(0,'#ffdc87bc')
      beam.addColorStop(1,'#ffea9b00')
      c.save()
      c.translate(0,-235)
      c.rotate(.26*sin(t*1.12)-.11)
      path(beam,'M0 0L1000 -117V117Z')
      path('#ffffda16','M0 0L1000 -65V41Z')
      c.restore()
      path(ink,'M-46 -82L-25 -219H25L46 -82Z')
      path('#e2b079','M1 -218H25L46 -82H10Z')
      for(let i=0;i<3;i++)box(gold,-11,-190+i*35,6,16)
      path('#12223b','M-213 35V-56L-159 -65L-120 -95L-89 -90L-55 -104L52 -95L74 -79L89 -80L142 -28L164 -28L225 17L192 23L203 33Z')
      path('#264461','M-54 -104L52 -95L74 -79L89 -80L142 -28L164 -28L212 6L146 -10L103 -40L83 -49L94 -29L25 -88Z')
      path('#264461','M-212 -38L-128 -69L-156 -44L-210 -14ZM-41 -66L31 -58L0 -61L94 -11L-72 -44Z')
      path(ink,'M-157 -60V-115H-164L-122 -153L-81 -115H-88V-60Z')
      box(ink,-105,-151,9,34)
      for(let i=-143;i<-95;i+=19)box(gold,i,-110,11,15)
      for(let i=-36;i<=37;i+=9)box(ink,i,-233,2,21)
      box(ink,-36,-234,74,2)
      box(ink,-2,-298,4,25)
      path(ink,'M-36 -212H36V-222H24V-252H38L0 -281L-38 -252H-24V-222H-36Z')
      box(ivory,-16,-248,32,25)
      box(ink,-10,-248,2,25)
      box(ink,8,-248,2,25)
      disc(ivory,0,-298,3)
      glow('#ffd888bb',0,-235,65+24*cos(t*2))
    })
  }
  function draw(seconds){
    // The iris closes on the lighthouse, then opens on the sun. Continue
    // the opening movement through zero without resetting the animation.
    const time=seconds<0?(seconds%36+36)%36:seconds%36
    const scene=time<12||time>=34?0:time<20?1:time<28?2:3
    const t=time>=34?time-36:time-[0,12,20,28][scene]
    c.drawImage(skies[scene],0,0)
    if(scene===0)c.drawImage(bridge,-174*ease((t-4)/10),0)
    if(scene===1)c.drawImage(bridge,-470-t*90,-263,3150,637)
    if(scene===2)c.drawImage(skyline,-65*t,0)
    sea(t,scene)
    if(scene===0){
      crossing(t,267+20*t+462*ease((t-3)/10),418,.715,scene)
      birds(t,817+50*t,86,.79)
      if(t<5){
        c.globalAlpha=1-ease(t-4)
        c.drawImage(title,0,-13)
        c.globalAlpha=1
      }
    }else if(scene===1){
      crossing(t,734-46*t,433,1.58,scene)
      birds(t,10+173*t,77,1.75)
    }else if(scene===2){
      crossing(t,96+53*t,412,.72-.023*t,scene)
      at(1300-204*t,466+6*cos(2.9*t),1,()=>{
        c.rotate(.095*sin(t*3.1))
        c.drawImage(buoy,-79,-182)
        glow('#ff992ccc',0,-142,40+24*sin(t*4))
      })
    }else{
      crossing(t,496+t*65,382,.36,scene)
      point(t)
      c.globalAlpha=ease((t-1)/1.3)
      at(539,221,1,()=>{
        type('FIN',52,49,0,ivory)
        path(gold,'M-94 -20L-114 -23L-188 -20L-114 -17ZM94 -20L114 -23L188 -20L114 -17Z')
      })
      c.globalAlpha=1
    }
    c.drawImage(vignette,0,0)
    if(time>=32){
      const radius=940*ease(Math.abs(time-34)*.5)
      c.beginPath()
      c.rect(0,0,width,height)
      c.arc(time<34?202:797,time<34?117:190,radius,0,2*PI)
      c.fillStyle='#08132a'
      c.fill('evenodd')
    }
  }
  draw(0)
  return {canvas,draw}
}
