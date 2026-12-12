import * as T from 'three'
import {driveHalfWidth,isDrive,pathCenter,terraces,windingCenter} from './street-surface.js'
import {record} from './obstacles.js'

const tau=2*Math.PI

// Each hillside has a planting scheme. Coordinates are measured from the
// lawn centre, positive outward from Hyde and uphill. Tall, narrow trees
// frame the bends in pairs, leaving the central view towards the bay open.
const gardens=[
  {x:-30,z:-30,petals:[0xfa83ad,0xfaa6d3,0xcf9de5,0xffe4eb],
    spires:[[10.4,15.9,5.9],[12.2,16.4,4.4],[10.7,.9,4.7],[-12,-15.7,5.1],[-10.4,-16.3,3.7]]},
  {x:-30,z:-90,petals:[0x8f9afa,0xd7adfa,0xfce3fb,0xe281be],
    spires:[[11.4,-16,6.2],[13,-15.8,4.9],[-10.8,15.6,4.2],[-16.1,.9,4.8]]},
  {x:30,z:-30,petals:[0xd39ce7,0xf2d9ff,0x8aaaf3,0xffafbf],
    spires:[[13.2,15.9,5.9],[15,16.3,4.7],[-12.4,-15.9,4.1],[11.8,-1.5,4.6]]},
  {x:30,z:-90,petals:[0xffdfed,0xf897b3,0xe888ac,0xbaa0ec],
    spires:[[12.5,-15.9,4.4],[-11.9,15.7,4.6],[-13.5,16.3,3.7],[13.7,.2,6.3]]}
]

// One sheet holds leaf sprays, two flower stalks and a low fringe of grass.
// The flower heads have separate geometry and a neutral tint for each bed.
function hydrangea(paint,random) {
  return paint(1024,512,c=>{
    function stroke(x,y,u,v,color,w) {
      c.lineWidth=w
      c.strokeStyle=color
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(u,v)
      c.stroke()
    }
    function leaf(x,y,a,len,light) {
      const dx=Math.cos(a)*len,dy=Math.sin(a)*len
      const w=.42+random()*.32
      const hue=81+random()*26
      for(const side of [-1,1]){
        c.fillStyle='hsl('+hue+' 36% '+(light+side*4)+'%)'
        c.beginPath()
        c.moveTo(x,y)
        c.quadraticCurveTo(x+dx*.37+dy*w*side,y+dy*.37-dx*w*side,x+dx,y+dy)
        c.fill()
      }
      stroke(x,y,x+dx*.9,y+dy*.9,'#d8e8806e',1.6)
    }
    // Fork the stems, with gaps through the outer leaves. Vary the height
    // of each shoot to break up both the shoulders and top of the shrub.
    for(let i=0;i<26;i++){
      const dx=(random()-.5)*336
      const y=63+random()*152+Math.abs(dx)*.31
      const foot=256+dx*.33
      stroke(foot,510,256+dx,y,'#584329',5)
      for(let j=0;j<9;j++){
        const t=(j+random())/9
        const x=foot+(256+dx-foot)*t,v=443+(y-443)*t
        const light=13+17*t+random()*12
        for(const side of [-1,1]){
          const angle=(side===1?0:Math.PI)+side*(.44-t*1.46+random()*.72)
          leaf(x,v,angle,36+random()*36,light)
        }
      }
      leaf(256+dx,y,-1.6+random()-.5,41+random()*18,32+random()*13)
    }
    for(const x of [640,896]){
      stroke(x,250,x,84,'#596b32',6)
      for(let j=0;j<6;j++)leaf(x,230-j*17,(j%2?-.55:3.7)+random()*.4,85+random()*29,26+random()*16)
      // Layer four-petalled florets over a darker heart. Shade the lower
      // petals individually rather than stamping a uniformly bright circle.
      const r=x===640?78:64
      c.fillStyle='#635768'
      c.beginPath()
      c.arc(x,99,r*.84,0,tau)
      c.fill()
      for(let j=76;j>=0;j--){
        const a=j*2.4,d=Math.sqrt(j/76)
        const u=x+Math.cos(a)*d*r,v=99+Math.sin(a)*d*r*.87
        const light=88-21*d-19*Math.sin(a)*d+random()*21
        for(let k=0;k<4;k++){
          const b=a+k*tau/4
          c.fillStyle='hsl(264 15% '+(light-10*Math.sin(b))+'%)'
          c.beginPath()
          c.ellipse(u+6*Math.cos(b),v+6*Math.sin(b),7+random()*4,6,b,0,tau)
          c.fill()
        }
        c.fillStyle='#ead793'
        c.fillRect(u-1.8,v-1.8,3.6,3.6)
      }
    }
    for(let i=0;i<240;i++){
      const x=570+random()*395
      const tip=x+(random()-.5)*92
      const h=36+random()**1.8*189
      const bend=x+(tip-x)*.21
      c.fillStyle=['#536832','#354d25','#8d974c','#afa758','#647433'][i%5]
      c.beginPath()
      c.moveTo(x-4,510)
      c.quadraticCurveTo(bend-3,510-h*.82,tip,510-h)
      c.quadraticCurveTo(bend+6,510-h*.72,x+4,510)
      c.fill()
    }
  })
}

// The flowers stand proud of the leaves on separate, differently angled
// stems. The two wings of the branch curl inwards behind the blooms.
function flowerMesh(){
  const g=new T.BufferGeometry()
  g.name='Hydrangea'
  const position=[],uv=[],index=[]
  function quad(l,b,r,t,bl,br,tl,tr){
    const i=position.length/3
    position.push(...bl,...br,...tl,...tr)
    uv.push(l,b,r,b,l,t,r,t)
    index.push(i,i+1,i+2,i+2,i+1,i+3)
  }
  quad(0,0,.25,1,[-.77,-.36,.04],[0,-.36,.46],[-.97,.81,.18],[0,.94,.24])
  quad(.25,0,.5,1,[0,-.36,.46],[.74,-.36,-.12],[0,.94,.24],[.94,.86,-.21])
  quad(.5,.5,.75,1,[-.63,.36,.44],[-.14,.36,.72],[-.54,.94,.34],[-.05,.94,.62])
  quad(.75,.5,1,1,[.07,.58,.53],[.60,.58,.21],[.13,1.12,.25],[.66,1.12,-.07])
  quad(.5,0,1,.5,[-.62,-.36,.60],[.46,-.36,.74],[-.66,.38,.66],[.43,.38,.83])
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function cypress(paint,random) {
  return paint(256,768,c=>{
    c.fillStyle='#58422e'
    c.fillRect(118,37,20,731)
    for(let i=0;i<3400;i++){
      const t=random(),y=54+t*645
      const x=128+(random()-.5)*209
      const dx=(x-128)*.11+random()*13-6
      const h=(17+random()*32)*(1-t*.22)
      c.fillStyle='hsl('+(80+random()*49)+' 27% '+(12+(1-t)*14+random()*19)+'%)'
      c.beginPath()
      c.moveTo(x-5,y+14)
      c.quadraticCurveTo(x-9,y,x+dx,y-h)
      c.quadraticCurveTo(x+7,y-10,x+6,y+8)
      c.fill()
    }
  })
}

function cypressMesh() {
  const radii=[.23,.83,.93,.84,.67,.42,.08]
  const rows=radii.length-1
  const g=new T.PlaneGeometry(2,1,2,rows)
  g.name='Italian cypress'
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getY(i)+.5
    const radius=radii[Math.round(v*rows)]
    p.setXYZ(i,u*radius*.89,v*1.09-.09,(.78-.49*u*u)*radius)
  }
  g.computeVertexNormals()
  return g
}

function foliage(map,flowers) {
  const material=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.32,alphaToCoverage:true})
  if(flowers)material.defines={HYDRANGEA:1}
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      vec3 blade=diffuseColor.rgb;
      #include <color_fragment>
      #ifdef HYDRANGEA
        float petal=smoothstep(.36,.8,blade.b/max(.001,blade.g));
        diffuseColor.rgb=mix(blade,diffuseColor.rgb,petal);
      #endif
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float backlight=saturate(-dot(geometryNormal,directLight.direction));
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*(.073+directLight.color*.13*backlight);
      #endif
    `)
  }
  return material
}

export function garden({batch,paint,height,contact}) {
  // Keep plant positions and solid trunk footprints stable across texture edits.
  let seed=9381
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const shrub=batch(flowerMesh(),foliage(hydrangea(paint,random),true),true,156)
  const tree=batch(cypressMesh(),foliage(cypress(paint,random),false),true,250)

  seed=3485712277
  for(const {x:a,z:b,petals,spires} of gardens) {
    const drive=isDrive(a,b)
    const center=drive?windingCenter:z=>pathCenter(a,z-b)
    const width=(drive?driveHalfWidth:2)+.18
    const occupied=[]
    // The sharpest east path moves almost three metres sideways per
    // metre of descent. Bound the edge over the plant's full footprint.
    function outside(side,z,r) {
      let bound=-Infinity
      for(let i=-10;i<=10;i++)bound=Math.max(bound,side*center(z+i*r/10))
      return bound+width+r+.24
    }
    function plant(x,z,r,h,color,evergreen=false) {
      if(Math.max(Math.abs(x-a),Math.abs(z-b))+r>17.95)return
      const side=Math.sign(x-center(z))
      if(x*side<outside(side,z,r))return
      if(terraces.some(w=>x+r>w.left && x-r<w.right && z+r>w.front && z-r<w.back))return
      if(occupied.some(p=>(x-p.x)**2+(z-p.z)**2<((r+p.r)*.72)**2))return
      occupied.push({x,z,r})
      const yaw=random()*tau
      const base=height(x,z)+.16
      const variation=[random(),random(),random()]
      contact(x,z,r*2.36,.018)
      if(evergreen){
        record(x,z,.31*r)
        for(let i=0;i<3;i++)tree(x,base,z,r,h*(.92+variation[i]*.08),r,color,yaw+i*tau/3)
      }else{
        // Smaller specimens have two crossing sprays. Give mature plants a
        // third and let the longer shoots reach above neighbouring blooms.
        const count=r<.77?2:3
        for(let i=0;i<count;i++){
          const angle=yaw+i*(count===2?1.73:tau/3)+.24*variation[(i+1)%3]
          shrub(x,base,z,r,h*(.76+variation[i]*.28),r,color,angle)
        }
      }
    }
    for(const [dx,dz,h] of spires)
      plant(a+Math.sign(a)*dx,b+dz,.63+random()*.23,h,0xd3e1bb,true)

    // Follow the outside of each bend in loose, colour-coordinated drifts.
    // Leave openings between groups and keep the existing outer groves.
    for(const side of [-1,1]) {
      for(let k=-17;k<17;){
        const z=b+k
        const r=.56+random()*.33
        const x=side*(outside(side,z,r)+random()*.32)
        const group=Math.floor((k+18)/5)
        if(Math.abs(x-a)+r<11.2)
          plant(x,z,r,r*(1.07+random()*.43),petals[(group+side+1)%4])
        const slope=(center(z+.2)-center(z-.2))/.4
        k+=(r*1.53+random()*.35)/Math.hypot(1,slope)
      }
    }
    // Reinforce the terraces with a second row along the uphill face of
    // each wall, tapering to a few smaller bushes towards the route.
    for(const w of terraces) {
      if(Math.abs(w.front-b)>18 || Math.abs((w.left+w.right)/2-a)>18)continue
      const offset=Math.floor(random()*4)
      for(let x=w.left+.9;x<w.right-.7;x+=1.25+random()*.4){
        if(Math.abs(x-a)>10.4)continue
        const r=.69+random()*.28
        const z=w.back+r+.12+random()*.25
        plant(x,z,r,r*1.45,petals[(offset+Math.floor((x-w.left)/5))%4])
      }
    }
  }
}
