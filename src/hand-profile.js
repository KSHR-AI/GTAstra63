// The relaxed hand and contact poses share these sections so the same
// vertex buffer can move from an open hand to a grip.
export const palmSides=14, fingerSides=8, thumbSides=10
export const fingerRings=8
export const fingerCount=4
export const palmRings=6

// Insert two curved sections around the distal joints and tips.
// Use one-sided tangents at the tips to preserve the authored end caps.
export function roundHandRows(rows){
  const result=[]
  for(let i=0;i<rows.length-1;i++){
    const a=rows[i], b=rows[i+1]
    const before=rows[i-1]??a, after=rows[i+2]??b
    result.push(a)
    if(i<2)result.push(a.map((value,j)=>(9*(value+b[j])-before[j]-after[j])/16))
  }
  result.push(rows.at(-1))
  return result
}
