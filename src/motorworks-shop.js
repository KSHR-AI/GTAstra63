import * as T from 'three'
import {shopFloor,workshopLight} from './motorworks-light.js'
import {height} from './street-surface.js'

// Hand-lettered enamel fascia and repeated shop badge, printed locally.
function lettering(title,sub,accent='#ffb55d'){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=196
  const c=canvas.getContext('2d')
  c.fillStyle='#092929'
  c.fillRect(0,0,1024,196)
  c.strokeStyle=accent
  c.lineWidth=5
  c.strokeRect(9,9,1006,178)
  c.fillStyle=accent
  for(const x of [36,670])for(let i=0;i<3;i++)c.fillRect(x,35+i*9,318,4)
  c.textAlign='center'
  c.font='900 38px Arial'
  c.fillText(sub,512,59,284)
  c.fillStyle='#fff1cf'
  c.font='italic 1000 123px Arial'
  c.fillText(title,504,161,941)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

export function shop(scene){
  const root=new T.Group()
  root.name='Lombard Motorworks'
  root.position.x=-30
  scene.add(root)
  const y=shopFloor
  const grade=Math.atan(height(-29.5,46)-height(-30.5,46))
  const green=0x16504e,gold=0xfaae4a,cream=0xffebbf,ink=0x18292b,red=0xbb4227
  const shell=[],lights=[],model=new T.Object3D()
  function box(x,h,z,w,t,d,color,glow=false,a=0){
    model.position.set(x,y+h,z)
    model.scale.set(w,t,d)
    model.rotation.set(0,a,0)
    model.updateMatrix()
    ;(glow?lights:shell).push([model.matrix.clone(),new T.Color(color)])
  }
  // A level service slab meets the street grade along its southern lip.
  model.position.set(0,y-.091,39.6)
  model.rotation.z=grade
  model.scale.set(8.92,.2,12.8)
  model.updateMatrix()
  shell.push([model.matrix.clone(),new T.Color(0x777e7c)])
  function stripe(x,z,w,d,color,a=0){
    model.position.set(x,height(x-30,Math.max(z,46))+.177,z)
    model.scale.set(w,.012,d)
    model.rotation.set(z<=46?0:-Math.atan(height(x-30,z+.5)-height(x-30,z-.5)),0,
      grade,'ZXY')
    model.rotateY(a)
    model.updateMatrix()
    lights.push([model.matrix.clone(),new T.Color(color)])
  }
  box(0,1,33,10.32,11.4,.52,green)
  box(0,5.7,39.5,10.35,1.7,13,ink)
  box(0,7.82,39.5,10.35,3.45,12.7,0xbca581)
  box(0,9.64,39.5,10.43,.26,13.15,green)
  for(const side of [-1,1]){
    box(side*4.76,1,39.5,.82,11.5,13,green)
    box(side*4.76,1.9,46.02,.72,6,.16,0xddd0af)
    box(side*4.76,1,46.14,.58,2,.14,green)
    for(let i=0;i<5;i++)box(side*4.76,.33+i*.32,46.23,.44,.1,.05,gold,true)
    box(side*4.76,3.48,46.21,.21,1.87,.14,ink)
    box(side*4.76,3.48,46.3,.115,1.64,.06,cream,true)
    // Steel sash loft windows with copper transoms.
    for(let i=0;i<5;i++){
      const x=side*(.56+i*.91)
      box(x,8,45.92,.91,2.45,.18,ink)
      for(let j=0;j<3;j++)box(x,7.23+j*.76,46.025,.81,.68,.05,
        (i+j)%4===0?0x935331:0x426369,true)
      box(x,8,46.07,.045,2.36,.03,ink)
    }
    box(side*2.42,6.79,46.11,4.74,.12,.34,cream)
    for(let i=0;i<6;i++){
      const z=35+i*1.93
      box(side*4.32,.81,z,.09,7.38,1.88,0xd8c6a1)
      box(side*4.24,0,z,.1,5, .12,ink)
      box(side*4.18,2.26,z,.09,1.48,.08,cream,true)
      box(side*4.23,1.07,z,.06,.27,1.94,gold)
    }
    for(let i=0;i<14;i++)stripe(side*2.74,34.85+i*.8,.105,.805,gold)
    for(let i=0;i<4;i++)stripe(side*2.74,46.38+i*.91,.18,.55,cream)
    // Red drawer stacks, handles, bottles and a wall of paint samples.
    box(side*2.51,.61,33.62,3.42,1.35,.69,red)
    box(side*2.51,1.33,33.62,3.55,.12,.76,ink)
    for(let j=0;j<5;j++)box(side*2.51,.28+.2*j,33.98,3.18,.055,.05,cream)
    for(let j=0;j<8;j++){
      const x=side*(1.06+j*.402)
      box(x,1.58,33.66,.28,.38,.3,[gold,green,red,cream][j%4])
      box(x,1.79,33.66,.29,.04,.31,ink)
    }
    for(let j=0;j<4;j++){
      box(side*2.36,4.69,35+j*3,.38,.2,2.67,ink)
      box(side*2.36,4.57,35+j*3,.27,.045,2.57,cream,true)
    }
    for(let j=0;j<2;j++)stripe(side*.6,48+j*1.36,1.5,.19,gold,-side*.57)
  }
  // Rub rails, porcelain block courses and a recessed inspection grate.
  for(const side of [-1,1]){
    box(side*4.18,.3,40,.12,.52,12,green)
    for(let i=0;i<13;i++)box(side*4.25,.22+i*.32,40,.06,.014,12,0x897859)
    for(let i=0;i<5;i++){
      const z=35.96+i*1.93
      box(side*4.21,2.58,z,.11,1.31,1.32,green)
      box(side*4.14,2.58,z,.05,1.22,1.21,i%2?0x355054:0x384646,true)
      for(const v of [-.29,.29]){
        box(side*4.09,2.58,z+v,.07,1.21,.045,ink)
        box(side*4.09,2.58+v,z,.07,.045,1.21,ink)
      }
    }
    box(side*3.84,2.16,33.39,.21,3.85,.12,cream,true)
    for(let i=0;i<7;i++){
      const z=35.4+1.55*i
      stripe(side*1.92,z,.16,1.53,ink)
      for(let j=-3;j<=3;j++)stripe(side*1.92,z+j*.21,.155,.033,0x647072)
    }
  }
  box(0,5.77,46.1,10.37,1.89,.35,green)
  box(0,4.75,46.2,10.35,.12,.51,gold,true)
  for(let i=0;i<12;i++)box(0,4.66-i*.069,45.84,8.65,.048,.12,0x819496)
  for(let i=0;i<3;i++)box(0,4.43,36+i*3,8.79,.22,.19,ink)
  const sign=new T.MeshBasicMaterial({map:lettering('MOTORWORKS','L O M B A R D')})
  for(const [w,h,z] of [[9.6,5.74,46.31],[7.6,3.19,33.29]]){
    const board=new T.Mesh(new T.PlaneGeometry(w,w*196/1024),sign)
    board.position.set(0,y+h,z)
    root.add(board)
  }
  const cube=new T.BoxGeometry()
  for(const parts of [shell,lights]){
    const material=parts===shell?new T.MeshLambertMaterial():new T.MeshBasicMaterial()
    if(parts===shell)workshopLight(material)
    const batch=new T.InstancedMesh(cube,material,parts.length)
    parts.forEach(([matrix,color],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,color)})
    batch.castShadow=batch.receiveShadow=parts===shell
    root.add(batch)
  }
  return root
}
