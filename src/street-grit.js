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
  const grain=weathering(n,random,[[32,10],[8,18],[2,26]])
  const dust=weathering(n,random,[[256,47],[64,38],[16,30],[4,17]])
  for(let i=0;i<n*n;i++){
    const pit=random()<.064?57:0
    const binder=grain[i]+(random()-.5)*86-pit
    data[4*i]=111+binder
    data[4*i+1]=223+dust[i]*.39-binder*.26
    data[4*i+2]=88+binder*.83
    data[4*i+3]=129+dust[i]*1.07
  }

  // Scattered, crushed aggregate, mostly 8–20 mm across. Wrap footprints
  // crossing a map edge so the facets stay intact at repeat boundaries.
  for(let i=0;i<104000;i++) {
    const x=random()*n, y=random()*n
    const radius=.58+random()**2*1.21, stretch=1+random()*.63
    const angle=random()*Math.PI, sin=Math.sin(angle), cos=Math.cos(angle)
    const mineral=random(), pale=mineral>.78
    const tone=pale?216+39*random():51+104*random()
    const rough=pale?114+random()*45:158+random()*51
    const level=166+random()*43
    for(let j=Math.floor(y)-2;j<=y+2;j++) for(let k=Math.floor(x)-2;k<=x+2;k++){
      const u=((k-x)*cos+(j-y)*sin)/radius
      const v=((j-y)*cos-(k-x)*sin)/radius*stretch
      const distance=Math.max(Math.abs(u),Math.abs(v),Math.abs(.64*u+.85*v))
      if(distance>=1) continue
      const index=4*((j&(n-1))*n+(k&(n-1)))
      const shoulder=1-T.MathUtils.smoothstep(distance,.48,1)
      data[index]=level-63*(1-shoulder)+u*16
      data[index+1]=rough+(1-shoulder)*31
      data[index+2]=tone*(.73+.27*shoulder)
    }
  }
  const map=dataMap(data,n,n)
  map.repeat.setScalar(1/7.73)
  return map
}

// Local UV spans a section of steel. Hue and height are separate from the
// change in polish across the wheel contact band, rust and open slot.
export function ironFinish(kind) {
  const width=256, height=256, data=new Uint8ClampedArray(width*height*4)
  const random=noise(618)
  for(let x=0;x<width;x++){
    const line=random()*17
    for(let y=0;y<height;y++){
      const i=4*(x+width*y)
      const u=(x+.5)/width
      const radius=Math.hypot(x-127.5,y-127.5)
      const polished=kind==='rail'
        ? (u>.143 && u<.297 || u>.703 && u<.857) && y<255
        : (radius>99 && radius<106 || radius<90 && (x%10<3 || y%10<3))
      const gap=kind==='rail' ? (u>.33 && u<.67) : radius>90 && radius<98
      data[i]=gap?41:polished?197:117
      data[i+1]=(gap?226:polished?62:137)+line+random()*17
      data[i+2]=gap?19:polished?223:149
      data[i+3]=255
    }
  }
  return dataMap(data,width,height)
}
