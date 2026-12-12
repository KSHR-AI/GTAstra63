// These are stable uniform bindings. Materials, audio and the HUD follow the
// simulation clock, so stopping the game or stepping a replay stops them too.
export const cityHour={value:17}
export const clockRate={value:1} // city minutes per second of play
export const cycleMix={value:0}
export const highSun={value:0}
export const dawn={value:0}

export const rates=[0,1,4,12]
export const wrapHour=h=>h-24*Math.floor(h/24)

// The ridge and the bridge set the bearings for this fictional district.
// Moonrise and moonset share the one shadow-casting light with the sun.
// Move between the two while neither disk is visible. Cubic interpolation
// makes shadows travel continuously between the measured framing angles.
const bearings=[
  [0,-.244,.335,-1],
  [2.9,.44,.55,-.81],
  [4.48,.89,.29,-.38],
  [5.08,.94,.119,.26],
  [6,.65,.135,.61],
  [8,.61,.44,.59],
  [10,.48,.72,.43],
  [12,.18,.94,.29],
  [14,-.103,.83,-.41],
  [17,-.244,.335,-1],
  [18.75,-.118,.152,-.98],
  [19.54,-.054,.109,-1],
  [20.2,-.539,.19,-.82],
  [21,-.577,.25,-.795],
  [22.75,-.427,.29,-.91],
  [24,-.244,.335,-1]
]

function slope(i,component){
  const last=bearings.length-1
  const left=bearings[i===0 ? last-1 : i-1]
  const right=bearings[i===last ? 1 : i+1]
  const span=right[0]-left[0]
  return (right[component]-left[component])/(span>0?span:span+24)
}
const tangents=bearings.map((_,i)=>[0,slope(i,1),slope(i,2),slope(i,3)])

export function solarDirection(hour,out){
  const h=wrapHour(hour)
  let i=0
  while(h>bearings[i+1][0])i++
  const a=bearings[i],b=bearings[i+1],span=b[0]-a[0]
  const t=(h-a[0])/span
  const weight=t*t*(3-2*t)
  const first=span*t*(1-t)*(1-t),second=span*t*t*(t-1)
  for(let k=1;k<4;k++){
    out.setComponent(k-1,a[k]+weight*(b[k]-a[k])+first*tangents[i][k]+second*tangents[i+1][k])
  }
  return out.normalize()
}

export function timeLabel(hour){
  // Protect exact-minute ticks from drift on long drives.
  const minutes=Math.floor(wrapHour(hour)*60+1e-7)%1440
  const h=Math.floor(minutes/60)
  return (h%12||12)+':'+String(minutes%60).padStart(2,'0')+(h>=12?' PM':' AM')
}

// URL settings are optional and can arrive via an untrusted shared link.
export function startHour(params,fallback=17){
  const value=params.get('hour')
  if(params.get('light')!=='cycle'||!/^\d{1,2}(?:\.\d+)?$/.test(value))return fallback
  return Number(value)<24?Number(value):fallback
}
export function readRate(value){
  return rates.find(rate=>String(rate)===value)
}
