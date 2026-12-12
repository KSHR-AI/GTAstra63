import * as T from 'three'

function random(seed) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

// The planks have their own UVs. Each atlas row supplies one board, with
// grain warping around knots, worn caulking and paired countersunk bolts.
export function plankMap(surface) {
  const rand=random(416)
  return surface(1024,1024,c=>{
    const data=c.createImageData(1024,1024),pixels=data.data
    for(let k=0;k<32;k++) {
      const age=rand()
      const hue=rand()*21
      const x0=130+rand()*755,y0=7+rand()*17
      const split=rand()>.45
      const phase=rand()*18
      for(let y=0;y<32;y++) for(let x=0;x<1024;x++) {
        const dx=(x-x0)/37,dy=(y-y0)/4
        const d=dx*dx+dy*dy
        const curve=1.3*Math.sin(phase+x*.008)+.43*Math.sin(x*.027)
        const v=y+curve+dy*8/(1+d)
        const ring=d<7?Math.sin(d*5)*6-59/(1+d*d):0
        const cut=split && Math.abs(v-8)<.65 && x<190+curve*20 ? 43:0
        const stain=8*Math.sin(.022*x+v*.42+phase)+13*Math.cos(.0041*x+phase)
        const grain=9*Math.sin(v*1.8)+7*Math.sin(v*4.21)+6*Math.sin(v*.47)
        const edge=y<2||y>29||x<5||x>1019?-43:0
        // Salt dries first along end grain. Oxide seeps out of the old
        // fasteners where the damp wood hasn't yet turned silvery grey.
        const end=Math.min(x,1023-x)
        const oxide=Math.max(0,1-Math.abs(end-14)/47)*Math.max(0,1-Math.abs(Math.abs(y-16)-8)/4)
        const salt=Math.max(0,1-end/139)*(.5+.5*Math.sin(.049*x+phase+v*.18))
        const grainWear=7*Math.sin(v*5.3+Math.sin(x*.16))+.85*grain
        const shade=115+47*age+grainWear+ring+stain+edge-cut+38*(rand()-.5)
        const i=4*((32*k+y)*1024+x)
        pixels[i]=shade+13+hue-14*oxide+14*salt
        pixels[i+1]=shade-3-33*oxide+23*salt
        pixels[i+2]=shade-11-hue*.66-46*oxide+34*salt
        pixels[i+3]=255
      }
    }
    c.putImageData(data,0,0)
    function spot(x,y,r,w,color) {
      c.fillStyle=color
      c.beginPath()
      c.ellipse(x,y,r,w,0,0,Math.PI*2)
      c.fill()
    }
    for(let y=0;y<1024;y+=32) {
      for(let n=0;n<94;n++) {
        c.fillStyle=n%2 ? '#f5ecd235' : '#27171437'
        c.fillRect(rand()*1024,y+rand()*32,rand()*84,rand()*1.7)
      }
      // Fine splits run with the fibres, from one end of the board.
      if(rand()<.71) {
        const start=rand()<.5?0:1024, side=start?-1:1
        let v=y+3+rand()*26
        c.beginPath()
        c.moveTo(start,v)
        for(let j=0;j<17;j++){
          v=Math.max(y+1,Math.min(y+31,v+rand()*1.4-.7))
          c.lineTo(start+side*(j*9+rand()*6),v)
        }
        c.strokeStyle='#452a1c9c'
        c.lineWidth=.8+rand()*.8
        c.stroke()
      }
      for(const x of [14,1010]) for(const v of [8,24]) {
        spot(x,y+v,13,5,'#3b201535')
        spot(x,y+v,4.9,3.5,'#3c2e26')
        spot(x,y+v+1,3.4,2.2,'#978977')
        spot(x,y+v,2.9,2.1,'#51504d')
        spot(x-1,y+v-.85,1.91,.56,'#e3ccad')
      }
    }
  })
}

// A narrow, bevelled shoulder drops into each seam. The walking datum stays
// at 15 cm. Butt joints land on joists instead of repeating at the center.
export function deckGeometry() {
  const rand=random(83861)
  const positions=[],tints=[],uv=[],indices=[]
  function shade(x,z) {
    const side=Math.sign(x)
    const edge=Math.abs(x)
    const wear=.98+.092*Math.sin(z*1.7+x*.93)+.064*Math.cos(z*.83-x*.54)
    if(edge<4.8) return wear-.087*Math.exp(-((edge-2.1)**2)*.68)
    const bay=Math.round((-300-z)/4.95)
    const dz=z+300+bay*4.95
    const furniture=bay%3===2?Math.max(0,Math.abs(dz)-.75):dz
    const post=.55*Math.exp(-((edge-7)**2*2+furniture**2*3))
    const shop=side>0?.42*Math.exp(-((edge-6.89)**2+Math.max(0,Math.abs(z+317.34)-1.4)**2*3)):0
    const mooring=bay===1||bay===6||bay===8||bay===12
      ? .48*Math.exp(-((edge-6.86)**2*3+(dz+2.263)**2*1.8)) : 0
    return Math.max(.22,wear-.13*(edge-5)-post-shop-mooring)
  }
  let y=0
  while(y<70) {
    let span=.19+rand()*.064
    if(y+span>69.83)span=70-y
    let left=-8
    while(left<7.99) {
      const remaining=8-left
      const width=remaining<5.55?remaining:(3+Math.floor(rand()*3))
      const right=Math.min(left+width,8)
      const row=Math.floor(rand()*32)
      const facing=rand()<.5
      const bleached=.82+rand()*.28
      const repair=y>24.74 && y<25.53 && left<1 && right>-1
      const cuts=[left+.001,left+.014,...[-7,-6,-5,5,6,7].filter(x=>x>left&&x<right),right-.014,right-.001]
      // Vertices shared along the length, duplicated across bevels for flat
      // normals. Slightly varied ends and board widths break repeating rows.
      for(const [a,b,depthA,depthB,valueA,valueB] of [
        [0,.012,-.009,0,.31,.94],[.012,span-.012,0,0,1,1],[span-.012,span,0,-.009,.96,.24]
      ]) {
        for(let i=0;i<cuts.length;i++) {
          const x=cuts[i],f=(x-left)/(right-left),value=bleached*shade(x,-300-y)
          const u=.003+.994*(facing?f:1-f)
          const n=positions.length/3
          const end=i===0||i===cuts.length-1
          const depth=end?-.005:0
          positions.push(x,.15+Math.min(depthA,depth),-300-y-a,x,.15+Math.min(depthB,depth),-300-y-b)
          uv.push(u,1-(row*32+1+a*30/span)/1024,u,1-(row*32+1+b*30/span)/1024)
          for(const v of [valueA,valueB]){
            const light=value*v*(end ? .52 : 1)
            if(repair)tints.push(light*1.14,light*.94,light*.78)
            else tints.push(light,light,light)
          }
          if(i)indices.push(n-2,n,n+1,n-2,n+1,n-1)
        }
      }
      left=right
    }
    y+=span
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  g.name='Pier decking'
  return g
}

// Salt blooms along the upper lip of a fitting, followed by dark drips
// through the coating. Share this tile across painted steel and timber.
export function saltPatina(surface) {
  return surface(256,256,c=>{
    const rand=random(1418)
    const image=c.createImageData(256,256)
    for(let x=0;x<256;x++) {
      const stain=rand()**7*115
      const streak=rand()**4
      for(let y=0;y<256;y++) {
        const v=232+rand()*29-40*streak*Math.max(0,1-y*.006)
          -Math.max(0,stain-y)*.68-42*(y/256)**5
        const i=(x+y*256)*4
        image.data[i]=v+3
        image.data[i+1]=v
        image.data[i+2]=v-4
        image.data[i+3]=255
      }
    }
    c.putImageData(image,0,0)
    for(let i=0;i<170;i++) {
      const x=rand()*256,y=rand()**3*256
      c.fillStyle=i%3?'#64402e55':'#ffffff88'
      c.fillRect(x,y,rand()*11,rand()*5)
      c.fillRect(x,y,2,rand()*16)
    }
  })
}
