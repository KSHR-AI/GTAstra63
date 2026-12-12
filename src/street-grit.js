import * as T from 'three'

function noise(seed) {
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}

// Accumulate periodic noise at scales from weather stains down to loose aggregate.
export function weathering(size,random,scales=[[128,17],[32,14],[8,13],[2,16]]){
  const field=new Float32Array(size*size)
  for(const [step,strength] of scales){
    const n=size/step
    const lattice=Float32Array.from({length:n*n},()=>strength*(random()*2-1))
    for(let y=0;y<size;y++){
      const a=Math.floor(y/step)*n,b=(a+n)%lattice.length,t=y%step/step
      for(let i=0;i<n;i++){
        const j=(i+1)%n
        const left=lattice[a+i]*(1-t)+lattice[b+i]*t
        const right=lattice[a+j]*(1-t)+lattice[b+j]*t
        const offset=y*size+i*step
        for(let k=0;k<step;k++)field[offset+k]+=left+(right-left)*k/step
      }
    }
  }
  return field
}

function dataMap(bytes,width,height) {
  const map=new T.DataTexture(new Uint8Array(bytes.buffer),width,height)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=8
  map.needsUpdate=true
  return map
}

// Relief, roughness, mineral brightness and dust use the same four bytes.
// The binder is dark, porous and coarse. Exposed stones have a flatter
// face with more grazing reflection and a narrow broken shoulder.
export function aggregate() {
  const n=1024, data=new Uint8ClampedArray(n*n*4)
  const random=noise(763)
  const quarry=noise(946)
  const grain=weathering(n,random,[[32,13],[8,19],[2,30]])
  const dust=weathering(n,random,[[256,24],[64,41],[16,43],[4,24]])
  for(let i=0;i<n*n;i++){
    const pit=random()<.083?66:0
    const binder=grain[i]+(random()-.5)*73-pit
    data[4*i]=107+binder
    data[4*i+1]=225+dust[i]*.57-binder*.33
    data[4*i+2]=89+binder*.96
    data[4*i+3]=127+dust[i]
  }

  // Scattered, crushed aggregate, mostly 6–15 mm across. Wrap footprints
  // crossing a map edge so the facets stay intact at repeat boundaries.
  for(let i=0;i<131000;i++) {
    const x=random()*n, y=random()*n
    const radius=.57+random()**2*1.36, stretch=1+random()*.72
    const angle=random()*Math.PI, sin=Math.sin(angle), cos=Math.cos(angle)
    const mineral=random(), pale=mineral>.8
    const tone=pale?219+36*random():37+137*random()
    const rough=pale?74+random()*46:127+random()*70
    const level=172+random()*47
    // The last channel carries both broad dust deposits and the mineral
    // colour of each individual face. Keep one hue across a broken stone,
    // including the portions that wrap to the other side of this tile.
    const hue=quarry()
    const oxide=hue<.18?-90:hue>.82?103:0
    for(let j=Math.floor(y)-2;j<=y+2;j++) for(let k=Math.floor(x)-2;k<=x+2;k++){
      const u=((k-x)*cos+(j-y)*sin)/radius
      const v=((j-y)*cos-(k-x)*sin)/radius*stretch
      const distance=Math.max(Math.abs(u),Math.abs(v),Math.abs(.64*u+.85*v))
      if(distance>=1) continue
      const index=4*((j&(n-1))*n+(k&(n-1)))
      const shoulder=1-T.MathUtils.smoothstep(distance,.48,1)
      data[index]=level-71*(1-shoulder)+u*17
      data[index+1]=rough+(1-shoulder)*34
      data[index+2]=tone*(.73+.27*shoulder)
      data[index+3]=127+dust[index>>2]+oxide*(.68+.32*shoulder)
    }
  }
  const map=dataMap(data,n,n)
  map.repeat.setScalar(1/4.87)
  return map
}

// Local UV spans a section of steel. Hue and height are separate from the
// change in polish across the wheel contact band, rust and open slot.
export function ironFinish(kind) {
  const width=256, height=256, data=new Uint8ClampedArray(width*height*4)
  const random=noise(618)
  const rail=kind==='rail'
  const tarnish=weathering(width,noise(314),[[32,28],[8,31],[2,18]])
  const abrasion=noise(2713)
  // The cast crosshatch is rotated on the canvas. Undo that turn and the
  // canvas Y flip to put the narrow highlights on top of the raised ribs.
  const cosine=Math.cos(.3),sine=Math.sin(.3)
  const rib=p=>Math.abs(p-10*Math.round(p/10))<1.5
  for(let x=0;x<width;x++){
    const line=random()*17
    // Wheel scratches run along the steel. Interrupt the score gradually
    // instead of giving every column a perfectly continuous stripe.
    const score=(abrasion()-.5)*108
    for(let y=0;y<height;y++){
      const i=4*(x+width*y)
      const u=(x+.5)/width
      const dx=x-127.5,dy=127.5-y
      const radius=rail?0:Math.hypot(dx,dy)
      const polished=rail
        ? (u>.143 && u<.297 || u>.703 && u<.857) && y<255
        : (radius>101 && radius<105 || radius<87.5 && (rib(dx*cosine+dy*sine) || rib(dy*cosine-dx*sine)))
      const gap=rail ? (u>.33 && u<.67) : radius>90 && radius<98
      const stain=tarnish[i>>2]
      const rust=rail?0:Math.max(0,17+stain)
      data[i+1]=(gap?226:polished?62:137)+line+random()*17+rust
      data[i+2]=gap?19:(polished?223:149)-rust
      if(rail){
        // The two spare channels carry the fine scoring and oxidation.
        // Wheel contact scours the crown clean, leaving rust at each lip.
        const pitting=Math.max(0,stain-10+abrasion()*19)
        data[i]=128+score*(.92+stain*.023)-pitting*1.3
        data[i+3]=gap?0:(polished?.54:3.9)*pitting
      }else{
        data[i]=gap?41:polished?197:117
        data[i+3]=255
      }
    }
  }
  return dataMap(data,width,height)
}
