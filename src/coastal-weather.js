import {MathUtils} from 'three'

export const coastDuration=720

export function startFront(params){
  const value=params.get('front')
  if(params.get('weather')!=='coast'||!/^\d{1,3}(?:\.\d+)?$/.test(value))return 0
  const seconds=Number(value)
  return seconds<coastDuration?seconds:0
}

// The deck forms before each shower. Water left on the road drains away
// much more slowly, even after the sky clears. Keeping wetness on this same
// timeline makes a seek reproduce the road surface as well as the sky.
const front=[
  // Seconds, cloud, mist, rain, wet, nearest forecast
  [  0,   0,   0,   0,   0, 'Clear skies'],
  [ 30, .46, .45,   0, .08, 'Fog rolling in'],
  [ 60, .82,   1,   0, .34, 'Bay fog'],
  [ 85, .78, .94,   0, .36, 'Bay fog'],
  [117, .67, .32,   0, .31, 'Fog lifting'],
  [145, .96, .41,   0, .28, 'Overcast'],
  [176,   1, .62,   1, .98, 'Rain'],
  [207,   1, .58, .84,   1, 'Rain'],
  [226, .94, .42, .25, .98, 'Showers'],
  [240, .86, .32,   0, .94, 'Clearing'],
  [297, .16, .08,   0, .48, 'Clearing'],
  [355, .02,   0,   0,   0, 'Clear skies'],
  [406, .09, .03,   0,   0, 'Clear skies'],
  [470, .02,   0,   0,   0, 'Clear skies'],
  [508, .58, .16,   0,   0, 'Clouds gathering'],
  [532, .88, .31,   0,   0, 'Overcast'],
  [552, .97, .48, .68, .62, 'Showers'],
  [575, .91, .56, .36, .76, 'Showers'],
  [594, .83, .77,   0, .73, 'Sea mist'],
  [626, .56, .65,   0, .56, 'Fog lifting'],
  [680, .13, .09,   0, .12, 'Clearing'],
  [coastDuration, 0, 0, 0, 0, 'Clear skies']
]

// Sample in place. Smaller waves break up the banks and gusts of rain.
// They scale the envelope so each dry interval stays completely dry and
// both the values and their slopes match at the end of the loop.
export function sampleCoast(seconds,out){
  let i=1
  while(seconds>front[i][0])i++
  const a=front[i-1],b=front[i]
  const t=MathUtils.smoothstep(seconds,a[0],b[0])
  out.cloud=MathUtils.lerp(a[1],b[1],t)*(.98+.02*Math.sin(seconds*.15))
  out.mist=MathUtils.lerp(a[2],b[2],t)*(.95+.05*Math.sin(seconds*.23))
  out.rain=MathUtils.lerp(a[3],b[3],t)*(.88+.08*Math.sin(seconds*.29)+.04*Math.cos(seconds*.57))
  out.wet=MathUtils.lerp(a[4],b[4],t)
  const forecast=t<.5?a[5]:b[5]
  return out.rain>.04&&forecast!=='Rain'?'Showers':forecast
}
