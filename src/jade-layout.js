import {height} from './street-surface.js'
import {record} from './obstacles.js'

// Each address uses +Z toward the street. Measure the pavement at the
// corners in these local coordinates, keeping the storey floors level.
export const taylor=120,gateZ=45
export const gateY=height(taylor,gateZ)+.15
export const gateBase=(x,z)=>height(taylor+x,gateZ+z)+.15-gateY
export const isChinatown=(x,z)=>Math.abs(x-taylor)<15 && Math.abs(z)<57
export const jadeAddress=(x,z)=>Math.abs(Math.abs(x-taylor)-19.6)<.01&&Math.abs(z)<46

const tenants=[
  ['Golden Pine','金松茶莊',4,0xa25b44,0xf4d7a4,0x85483b,0x114a3c],
  ['Lucky Eight','八喜餅家',3,0xebbf8c,0xffdfad,0x385c51,0x982728],
  ['Pearl Garden','珠園酒家',5,0x88aba1,0xecdec2,0x2a5c59,0x125044],
  ['Sun Moon','日月餅家',4,0xe4ab69,0xffe3a9,0x88362a,0x98252c],
  ['Jade Dragon','玉龍茶莊',6,0x98b4aa,0xeac99c,0x234b47,0x155650],
  ['Canton House','廣州酒家',4,0xa65f4a,0xeac49b,0x59332c,0x293d59],
  ['Harbor Star','海星酒家',4,0xd6c8aa,0xffdf9b,0x305851,0x2b465f],
  ['Mulberry','桑園茶莊',5,0x90a196,0xf4e1c3,0x37475b,0x682d38],
  ['Cloud Nine','九雲餅家',4,0xaa644e,0xe4cea5,0x784536,0x255164],
  ['Good Fortune','福星茶莊',5,0xe4b984,0xf6d496,0x26574d,0x14554b],
  ['New Dawn','新春餅家',3,0x96563d,0xe9c39e,0x674138,0xa52f1f],
  ['Empress Hall','皇后酒家',4,0xd29578,0xecd5ad,0x812f28,0x642933]
]

export const jadeLots=tenants.map(([english,chinese,levels,wall,trim,accent,sign],id)=>{
  const side=id%6<3?-1:1
  const center=(id<6?30:-30)+(1-id%3)*10.4
  const x=taylor+side*14.66,y=height(x,center)+.15
  const base=(u,v)=>height(x-side*v,center+side*u)+.15-y
  return {id,side,center,x,y,base,levels,wall,trim,accent,sign,english,chinese}
})

// Register with the rest of the street furniture for car, walking,
// camera, route and save clearance, including headless traffic runs.
export function gateFootprints(contact){
  for(const side of [-1,1]){
    const x=taylor+side*8.95,outer=taylor+side*13.14
    record(x,gateZ,.76,.06)
    record(outer,gateZ,.61,.05)
    record(x,gateZ+1.52,.69,.11,height(x,gateZ+1.52)+3.16)
    contact(x,gateZ,3.4)
    contact(outer,gateZ,2.76)
    contact(x,gateZ+1.52,3.05)
  }
}
