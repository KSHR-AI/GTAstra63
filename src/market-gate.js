import {CircleGeometry, CylinderGeometry, MeshLambertMaterial, SphereGeometry} from 'three'
import {record} from './obstacles.js'

// Screen-printed enamel, with the lettering running around the rim. Work at
// the centre of the plate so that the two faces can share one circular map.
function wharfSeal(c){
  const tau=Math.PI*2, ink='#102f39', parchment='#ffebbd', gold='#daa14c'
  function orient(a=0){
    const x=Math.cos(a),y=Math.sin(a)
    c.setTransform(x,y,-y,x,256,256)
  }
  function disc(x,y,r,tint){
    c.fillStyle=tint
    c.beginPath()
    c.arc(x,y,r,0,tau)
    c.fill()
  }
  function stroke(points,width,tint){
    c.lineJoin=c.lineCap='round'
    c.strokeStyle=tint
    c.lineWidth=width
    c.beginPath()
    c.moveTo(...points[0])
    for(const p of points.slice(1))c.lineTo(...p)
    c.stroke()
  }
  function inscription(text,sign){
    c.textAlign='center'
    c.font='bold 43px Georgia, serif'
    c.fillStyle=parchment
    for(let i=0;i<text.length;i++){
      orient(sign*(i-(text.length-1)/2)*.183)
      c.fillText(text[i],0,sign>0?-189:217,38)
    }
  }
  orient()
  for(const [r,col] of [[265,ink],[245,gold],[237,ink],[179,gold],[174,ink],[165,parchment]])
    disc(0,0,r,col)
  inscription("FISHERMAN'S",1)
  inscription('WHARF',-1)
  orient()
  for(const sign of [-1,1]){
    disc(sign*206,0,12,gold)
    disc(sign*206,0,5,ink)
  }
  // A Dungeness crab above two strands of tide.
  const shell='#ba4229',light='#e57142'
  for(const s of [-1,1]){
    for(let j=0;j<4;j++){
      const leg=[[50*s,j*9-1],[(119-10*j)*s,6+j*15],[(111-14*j)*s,25+j*16]]
      stroke(leg,14,ink)
      stroke(leg,7,shell)
    }
    const claw=[[55*s,0],[108*s,-30],[85*s,-72]]
    stroke(claw,32,ink)
    stroke(claw,22,shell)
    for(const f of [-1,1]){
      const p=[[87*s,-67],[(63+f*10)*s,-80-f*11],[(42+f*11)*s,-85-f*8]]
      stroke(p,19,ink)
      stroke(p,12,light)
    }
    disc(33*s,-38,12,ink)
    disc(31*s,-41,4,parchment)
  }
  for(const [rx,ry,col] of [[86,47,ink],[79,40,shell],[66,29,light]]){
    c.fillStyle=col
    c.beginPath()
    c.ellipse(0,6,rx,ry,0,0,tau)
    c.fill()
  }
  for(let i=0;i<2;i++){
    const wave=[]
    for(let x=-78+i*18;x<=78-i*18;x+=2)wave.push([x,96+i*19+4*Math.sin(x*.132)])
    stroke(wave,8,ink)
  }
  c.font='bold 19px Arial'
  c.fillStyle=ink
  c.fillText('SAN FRANCISCO',0,-122,174)
  // Salt pits and exposed enamel on the high points of the border.
  for(let i=0;i<3900;i++){
    const r=254*Math.sqrt((i*.318309886)%1)
    c.fillStyle=i%3?'#2a1b0e28':'#fff8da55'
    c.fillRect(Math.sin(i*2.4)*r,Math.cos(i*2.4)*r,r>226?4:1,1.5)
  }
}

// Keep the centre of the promenade open for the pier, and the hill in
// view beneath the lights. The ironwork uses the street instance cells.
export function marketGate({batch,paint,post,cone,wire,fine,box,contact,height}){
  const z=-286.72, edge=10.4
  const steel=0x203535, copper=0x936238, brass=0xd6a157
  const globe=batch(new SphereGeometry(.5,10,7),new MeshLambertMaterial({
    color:0xffead0,emissive:0xe9a35e,emissiveIntensity:.42
  }),false,151)
  const face=batch(new CircleGeometry(.5,56),new MeshLambertMaterial({
    map:paint(512,512,wharfSeal)
  }),false,210)
  const ring=batch(new CylinderGeometry(.5,.5,1,56),undefined,true,210)
  for(const side of [-1,1]){
    const x=edge*side, h=height(x,z)+.15
    record(x,z,.446)
    contact(x,z,2)
    post(x,h+3.37,z,.19,6.84,.19,steel)
    for(const [y,w,r,col] of [[.09,.82,.24,steel],[.26,.69,.13,copper],[.82,.43,1.13,steel],
      [1.42,.54,.11,steel],[1.53,.39,.1,brass],[1.65,.34,.16,steel],[2.82,.28,.09,copper],
      [5.92,.31,.1,copper],[6.48,.29,.16,steel],[6.68,.34,.12,brass]]){
      post(x,h+y,z,w,r,w,col)
    }
    cone(x,h+6.84,z,.44,.23,.44,steel,0,Math.PI)
    globe(x,h+7.19,z,.64,.67,.64,0xffffff)
    post(x,h+7.55,z,.17,.12,.17,copper)
    if(side===1){
      // Cast rim behind the discs. The reverse reads correctly from the pier.
      const y=h+4.35
      for(let i=0;i<2;i++){
        const d=2.82-.11*i
        ring(x,y,z,d,.32+i*.055,d,i?brass:steel,0,Math.PI/2)
      }
      for(const s of [-1,1])face(x,y,z+s*.193,2.65,2.65,1,0xffffff,s>0?0:Math.PI)
    }else{
      for(const s of [-1,1]){
        const tx=x+s*.73,y=h+4.5
        box(x+s*.39,y,z,.84,.09,.11,steel)
        fine(x+s*.335,y-.33,z,.063,.93,.063,steel,0,0,-s*Math.PI/4)
        post(tx,y+.07,z,.26,.14,.26,brass)
        globe(tx,y+.345,z,.46,.49,.46,0xffead7)
      }
    }
  }
  function strand(ax,az,bx,bz,sag,n){
    const dx=bx-ax,dz=bz-az,yaw=Math.atan2(dx,dz),run=Math.hypot(dx,dz)/n
    const top=height(ax,az)+6.65, climb=height(bx,bz)-height(ax,az)
    const level=t=>top+climb*t-4*sag*t*(1-t)
    for(let i=0;i<n;i++){
      const t=(i+.5)/n, y=level(i/n),dy=level((i+1)/n)-y
      wire(ax+t*dx,y+dy/2,az+t*dz,.026,Math.hypot(run,dy)+.012,.026,
        0x423932,yaw,Math.atan2(run,dy))
      const u=(i+1)/n
      if(i+1===n)continue
      fine(ax+u*dx,level(u)-.067,az+u*dz,.058,.133,.058,steel)
      globe(ax+u*dx,level(u)-.175,az+u*dz,.106,.143,.106,0xffe6b2)
    }
  }
  strand(-edge,z,edge,z,1.17,23)
  for(const s of [-1,1]){
    const x=s*12.75, end=-265, h=height(x,end)+.15
    record(x,end,.225)
    contact(x,end,1.25)
    post(x,h+3.29,end,.122,6.63,.122,steel)
    post(x,h+.29,end,.42,.6,.42,steel)
    post(x,h+.62,end,.38,.08,.38,copper)
    post(x,h+6.49,end,.24,.22,.24,copper)
    globe(x,h+6.8,end,.41,.46,.41,0xfff6df)
    strand(edge*s,z,x,end,.91,19)
  }
}
