// Eight existing downtown batches. The first six have retail at street
// level. Their upper storeys share the same window apertures and night
// interiors as the apartment blocks, but have different masonry and caps.
export const skyline = [
  {stories:4,rise:3.73,wall:'#874537',trim:'#d5ae85',accent:'#583932',roof:'mill'},
  {stories:6,rise:3.58,wall:'#778e91',trim:'#c1c7bb',accent:'#304854',roof:'terrace'},
  {stories:8,rise:3.69,wall:'#975847',trim:'#cab492',accent:'#473839',roof:'mansard'},
  {stories:5,rise:3.92,wall:'#b59a78',trim:'#a18766',accent:'#52504b',roof:'stacks'},
  {stories:8,rise:3.81,wall:'#737e72',trim:'#c0b79e',accent:'#526361',roof:'loggia'},
  {stories:10,rise:3.76,wall:'#bcb09a',trim:'#dfd3b6',accent:'#597a78',roof:'deco'},
  {stories:5,rise:3.46,wall:'#a7755f',trim:'#caa187',accent:'#493733',roof:'tile'},
  {stories:7,rise:3.54,wall:'#8f6556',trim:'#c3ac8f',accent:'#674943',roof:'tower'}
]

// Paint the opaque space around the glazing on the existing 512px row.
// Deep spandrels visually link windows vertically on the taller piers.
export function masonry({roof,trim,accent},rect,fade){
  const vertical=roof==='tower'||roof==='deco'
  const band=roof==='terrace'||roof==='loggia'
  if(band){
    rect(0,20,512,137,accent)
    rect(0,157,512,5,trim)
    fade(0,162,512,24,'#170f18aa','#30263000')
    rect(0,5,512,3,'#231822cc')
  }
  for(let j=0;j<5;j++){
    const x=512*j/5
    if(vertical){
      rect(x+15,0,72,200,accent)
      rect(x+20,170,62,38,'#14203466')
      rect(x+26,174,50,23,'#d8c8973b')
      for(let k=0;k<5;k++)rect(x+31+k*9,175,3,22,'#0e233859')
    }else if(!band){
      rect(x+11,18,81,6,trim)
      rect(x+45,14,13,13,trim)
      rect(x+11,24,81,3,'#201021aa')
      fade(x+13,155,76,24,'#160e1e70','#20182700')
    }
  }
  for(let j=0;j<=5;j++){
    const x=512*j/5
    const r=vertical?10:band?4:6
    rect(x-r,0,2*r,200,vertical?trim:band?accent:'#351c1826')
    rect(x-r,0,2,200,'#fff3dd88')
    rect(x+r,0,2,200,'#270f127c')
    if(!band){
      rect(x-r-4,157,2*r+8,8,vertical?trim:'#e2c5a763')
      rect(x-r-6,164,2*r+12,3,'#30141973')
    }
  }
  fade(0,192,512,8,'#53332345','#f0d3ac77')
}

// All crowns are solid geometry in the existing shell draw. The coordinate
// origin is the tar roof. Keep open setbacks out of the occlusion volume.
export function crown({roof,wall:stone,trim,accent},base,{box,face,wall}){
  const zinc='#454a52',copper='#466e68',slate='#384353'
  function tier(x,z,y,w,d,h,paint,cap){
    box(x,base+y,z,w,h,d,paint,false)
    box(x,base+y+h,z,w+.24,.16,d+.24,cap)
  }
  function hip(w,d,topW,topD,h,paint){
    const corners=(a,b,y)=>[[-a,y,b],[a,y,b],[a,y,-b],[-a,y,-b]]
    const low=corners(w/2,d/2,base),high=corners(topW/2,topD/2,base+h)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      face(low[i],low[j],high[j],high[i],paint)
    }
    face(...high,paint)
    box(0,base+h,0,topW+.13,.17,topD+.13,zinc,false)
  }
  function flue(x,z,h){
    tier(x,z,0,.68,.87,h,'#7e4537',trim)
    box(x,base+h+.16,z,.41,.43,.57,zinc,false)
  }
  if(roof==='mansard'||roof==='tile'){
    const tile=roof==='tile'
    hip(9.87,10.65,tile?6.8:7.24,tile?2.1:6.9,tile?1.96:3.08,tile?'#914a35':slate)
    flue(-3.53,-2.36,tile?2.15:3.62)
    if(!tile){
      // Raised copper dormers along the street and courtyard pitches.
      for(const s of [-1,1])for(const x of [-2.52,0,2.52]){
        box(x,base+.04,4.68*s,1.33,1.75,1.22,stone,false)
        box(x,base+1.79,4.68*s,1.6,.22,1.53,copper)
        wall(x-.46*s,5.31*s,x+.46*s,5.31*s,base+.32,1.19,slate)
      }
    }
  }else if(roof==='deco'){
    // Tapering limestone shoulders, inset brass-green reveals and a
    // narrower lift overrun. Continue the fins on all four elevations.
    tier(0,0,0,8.12,8.61,1.94,stone,accent)
    tier(0,0,2.1,5.84,6.44,1.47,trim,accent)
    tier(0,0,3.73,3.34,4.24,1.46,stone,copper)
    for(const s of [-1,1]){
      for(const x of [-2.44,0,2.44]){
        box(x,base,4.34*s,.47,2.52,.5,trim,false)
        box(4.11*s,base,x,.51,2.52,.47,trim,false)
      }
      wall(-2.43*s,3.24*s,2.43*s,3.24*s,base+2.33,.93,accent)
    }
  }else if(roof==='terrace'||roof==='loggia'){
    const high=roof==='loggia'
    const y=base+(high?2.84:2.42)
    const x=high?-.65:.78,z=high?-.8:.53
    box(x,base,z,6.83,y-base,7.15,accent,false)
    box(x,y,z,8.04,.29,8.31,high?trim:zinc)
    for(const s of [-1,1]){
      // Shaded ribbon windows under a projecting concrete sun visor.
      wall(x-3.41*s,z+3.59*s,x+3.41*s,z+3.59*s,base,y-base,'#b2bcc3',1)
      wall(x+3.43*s,z+3.57*s,x+3.43*s,z-3.57*s,base,y-base,'#b2bcc3',1)
      if(high)for(const u of [-3.66,0,3.66])box(x+u,base,z+3.88*s,.29,y-base,.26,trim,false)
    }
    if(high)tier(1.3,-2.31,3.13,2.88,3.77,1.52,'#766954',zinc)
  }else{
    const tower=roof==='tower',mill=roof==='mill'
    const x=tower?2.03:-1.74,z=tower?1.44:-1.37
    const h=tower?3.72:mill?1.76:2.56
    tier(x,z,0,tower?4.21:4.44,4.62,h,mill?stone:trim,tower?copper:zinc)
    for(const s of [-1,1]){
      wall(x-1.42*s,z+2.33*s,x+1.42*s,z+2.33*s,base+.47,h-.84,zinc)
      for(let j=0;j<3;j++){
        const l=x+(j-1)*.84
        wall(l-.08*s,z+2.36*s,l+.08*s,z+2.36*s,base+.47,h-.84,stone)
      }
    }
    if(tower)tier(x,z,h+.16,3.03,3.36,.81,accent,zinc)
    else {
      flue(3.43,-2.9,mill?3:1.93)
      flue(3.43,-1.52,mill?2.56:1.93)
      if(mill)tier(0,4.67,0,5.31,.55,1.21,stone,trim)
    }
  }
}
