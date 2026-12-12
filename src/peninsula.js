// Floors above the waterfront plinth, from the piers back to the ridge.
// The two gaps reserve the whole block for the pyramid and the glass spire.
// Keep a low shoulder beside each and open a notch at the end of Chestnut.
const blocks=[
  [4,7,5,5,9,6,5,9,4,8,6,7,4],
  [5,9,13,0,8,15,10,5,7,11,7,5,8],
  [7,6,12,9,16,8,20,13,0,6,14,10,4],
  [8,12,7,17,8,21,9,18,14,21,8,6,6],
  [10,6,9,13,28,11,17,29,8,15,6,11,9],
  [4,8,17,8,24,7,10,21,9,13,11,7,3],
  [5,9,7,9,12,21,9,14,23,8,7,9,5],
  [7,12,13,11,16,9,20,11,13,6,14,10,4]
]

// Recesses, wall, sunlit coping. Only the glazing should trip the BAYSIDE
// blue/red test. Spandrels stay opaque between the lit floors at night.
const brick=[0x734d40,0xb37456,0xe1c09b]
const sandstone=[0x886e59,0xc6a580,0xf2dcb3]
const limestone=[0x857967,0xd6cab8,0xf1e4cd]
const plaster=[0x817d74,0xe3d8c3,0xfff3da]
const bronze=[0x423b36,0x675b50,0xc3976b]
const steel=[0x434d52,0x6f8083,0xbac7c8]
const granite=[0x514c49,0x948679,0xc2afa3]
const glazing=[
  [0x2d414c,0x3d5362,0x506476],
  [0x394d56,0x4f6875,0x718fa1],
  [0x32495b,0x517180,0x7495ac],
  [0x293b49,0x395463,0x5b7b87]
]
const story=4.5

export function peninsula(box,random){
  for(let row=0;row<blocks.length;row++){
    for(let lot=0;lot<blocks[row].length;lot++){
      const floors=blocks[row][lot]
      if(!floors)continue
      // Harbor routes and boat trim use the same stream after these lots.
      const a=random(),b=random(),c=random(),d=random()
      const exchange=row===0 && lot===6
      const quay=row===0 || lot===0
      const detail=quay || row===1 || lot===1
      const masonry=floors<=7
      const deco=!masonry && (c<.24 || (quay && c>.68) || (row===1 && lot===6))
      const terrace=!masonry && !deco && c<.49
      const curtain=!masonry && !deco && !terrace
      const [base,wall,trim]=exchange?limestone:
        masonry?(c<.37?brick:c<.75?sandstone:limestone):
        deco?(a>.43?limestone:granite):terrace?plaster:(b<.48?bronze:steel)
      const glass=glazing[masonry?0:deco?1:terrace?3:2]

      const w=exchange?32:22+b*13
      const depth=exchange?31.5:20+a*11
      const x=378+row*51+(exchange?0:(d-.5)*(37-w))
      const z=(lot-6)*50+(exchange?0:(c-.5)*(31-depth))
      const handed=d<.5?-1:1
      const split=floors>=12 || (deco && floors>=9)
      const shoulder=split ? Math.floor(floors*(.56+.22*d)) : floors
      const top=(floors+1)*story
      const setback=(shoulder+1)*story
      const rise=top-setback
      const upperW=split?w*(deco ? .68 : .83):w
      const upperD=split?depth*(terrace ? .64 : .76):depth
      const upperX=x+(w-upperW)*(curtain ? .41 : .07)
      const upperZ=z+(depth-upperD)*handed*(deco ? .08 : .44)

      // The main volumes are also the reflection proxy. All façade
      // dressing is thinner than the silhouette filter on at least one axis.
      box(x,(2.35+setback)/2,z,w,setback-2.35,depth,wall)
      if(split)box(upperX,setback+rise/2,upperZ,upperW,rise,upperD,wall)
      // Align each level with the 4.5 m office-light cells in bay.js.
      // Darken the window wells below the neighbouring roofline. Exposed
      // upper floors pick up the sky, with an occasional recessed plant room.
      const head=masonry?2.38:deco?2.96:terrace?3.14:3.65
      const offset=terrace ? .86 : .34
      for(let level=1;level<=floors;level++){
        const above=level>shoulder
        const shade=level<=3 ? 0 : (level>10 || level>floors*.71 ? 2 : 1)
        const plant=curtain && level%9===0 && level<floors-1
        box(above?upperX:x,(level+.5)*story,above?upperZ:z,
          (above?upperW:w)+offset,plant?1.83:head,(above?upperD:depth)+offset,
          plant?base:glass[shade])
      }

      // The street and the pier see different ends of each block. Dress
      // their exposed faces with deep piers and lighter corner returns.
      function ribs(n,width,paint,start,end){
        for(let k=0;k<n;k++){
          const pos=k/(n-1)-.5
          const breadth=k===0 || k===n-1 ? width*1.48 : width
          const length=end-start,mid=(start+end)*.5
          if(row<=2 || lot>1)
            box(x-w/2-.16,mid,z+pos*(depth-width),1.21,length,breadth,paint)
          if(lot<=1)
            box(x+pos*(w-width),mid,z-depth/2-.19,breadth,length,1.13,paint)
        }
      }
      if(detail){
        box(x,4.44,z,w+.81,1.93,depth+.81,base)
        box(x,8.93,z,w+1.51,.69,depth+1.51,trim)
      }
      if(masonry){
        if(detail){
          ribs(4+Math.floor(b*4),1.12,wall,5.3,top)
          box(x,top-1.02,z,w+.93,.69,depth+.93,base)
          box(x,top-.26,z,w+1.86,.88,depth+1.86,trim)
        }
        if(exchange){
          // Old wholesale exchange. A recessed bronze entrance, limestone
          // gateposts and a square copper lantern terminate Chestnut Street.
          const front=x-w/2
          box(front-.78,7.5,z,1.31,8.23,8.86,bronze[0])
          for(const side of [-1,1])
            box(front-1.14,8.11,z+side*4.5,1.75,9.54,1.17,trim)
          box(front-1.32,12.86,z,2.25,.93,11.6,trim)
          box(front-1.26,13.58,z,1.51,.53,10.1,base)
          box(x-5,top+3.02,z,14,6.04,12.6,wall)
          box(x-5,top+7.35,z,10.64,2.74,9.6,glass[1])
          for(const side of [-1,1])box(x-10.5,top+7.35,z+side*4.7,1.2,2.79,1.22,trim)
          box(x-5,top+9.05,z,13,.85,11.6,trim)
          box(x-5,top+10.6,z,9.6,2.3,8.8,0x547267)
          box(x-5,top+12.24,z,5.61,1.34,5.16,0x88a28a)
          box(x-5,top+16,z,.43,7.78,.43,bronze[1])
        }else{
          box(x+.17*w,top+1.58,z-.19*depth,w*.48,3.16,depth*.39,base)
          if(detail)for(const side of [-1,1])
            box(x-.23*w,top+2.54,z+side*.24*depth,1.48,5.08,1.79,base)
        }
      }else if(deco){
        // Limestone fins continue above the windows as a stepped crown.
        ribs(detail?5:3,1.39,trim,4.9,setback+1.2)
        box(x,setback-.62,z,w+1.73,1.25,depth+1.73,base)
        if(split)for(const side of [-1,1])
          box(upperX-upperW/2,setback+rise*.5+1,upperZ+side*upperD*.4,1.46,rise+2,1.81,trim)
        box(upperX,top+1.76,upperZ,upperW*.78,3.52,upperD*.7,trim)
        box(upperX,top+5.71,upperZ,upperW*.57,4.5,upperD*.48,wall)
        box(upperX,top+8.92,upperZ,upperW*.38,2.12,upperD*.32,base)
        if(a>.57)box(upperX,top+15.4,upperZ,.72,12.8,.72,steel[0])
      }else if(terrace){
        // Balconies wrap the corners. A solid service core cuts the stack.
        box(x-w/2-.28,setback/2+1.6,z+handed*depth*.21,2.11,setback-2.7,depth*.24,wall)
        if(detail)ribs(2,.94,trim,4.8,setback)
        if(split)box(x,setback,z,w+1.7,1.01,depth+1.7,trim)
        box(upperX,top+.36,upperZ,upperW+2.1,.84,upperD+2.1,trim)
        box(upperX+.12*upperW,top+1.95,upperZ,upperW*.61,3.9,upperD*.47,base)
      }else{
        // Dark metal curtain walls with one uninterrupted lift shaft and
        // asymmetric mechanical decks. The upper bank is stepped sideways.
        box(x-w/2-.12,setback/2+1.5,z-handed*depth*.29,1.43,setback-2.72,depth*.21,base)
        if(detail)ribs(4,.71,trim,4.61,setback)
        if(split){
          box(x,setback-.61,z,w+.87,1.23,depth+.87,trim)
          box(upperX-upperW/2,setback+rise*.5,upperZ,1.34,rise,2.54,trim)
        }
        box(upperX,top-.35,upperZ,upperW+.67,1.52,upperD+.67,base)
        box(upperX,top+1.94,upperZ+handed*upperD*.18,upperW*.87,3.88,upperD*.52,trim)
        if(c>.77)box(upperX+.13*upperW,top+5,upperZ+handed*upperD*.19,upperW*.43,2.37,upperD*.42,base)
      }
    }
  }
}
