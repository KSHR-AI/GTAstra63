import * as T from 'three'

const lobby=4.96,rise=3.38,edge=5.16
const iron=0x313637,copper=0x326757,gold=0xe8ad54
const masonry=id=>[0,5,8,10].includes(id)?'leather':'wall'
const rooms=[0x33464c,0x46616b,0xffbe78,0x273b43,0x564d46,0xec9c56,0x526675,0x2e4249,0xffd598]

// Keep the cornices, window returns and cast shadows in the distant mesh.
// Broad surfaces carry a gradient of occlusion under each overhang.
function surfaces(kit){
  const batches=new Map(),paint=new T.Color()
  function quad(finish,color,a,b,c,d,values=1){
    if(!batches.has(finish))batches.set(finish,{points:[],indices:[],colors:[]})
    const {points,indices,colors}=batches.get(finish)
    const start=points.length/3
    points.push(...a,...b,...c,...d)
    indices.push(start,start+1,start+2,start,start+2,start+3)
    paint.set(color)
    for(let i=0;i<4;i++){
      const shade=values[i]??values
      colors.push(paint.r*shade,paint.g*shade,paint.b*shade)
    }
  }
  function submit(){
    for(const [finish,{points,indices,colors}] of batches){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(points,3))
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      g.setIndex(indices)
      kit.add(finish,0xffffff,g)
    }
  }
  // Local coordinates of a flat bay, canted cheek, or alley elevation.
  function face(x,z,X,Z){
    const span=Math.hypot(X-x,Z-z),u=(X-x)/span,v=(Z-z)/span
    const p=(s,h,t)=>[(x+X)/2+s*u-t*v,h,(z+Z)/2+s*v+t*u]
    function panel(finish,color,l,b,r,t,d,ao){
      quad(finish,color,p(l,b,d),p(r,b,d),p(r,t,d),p(l,t,d),ao)
    }
    function ledge(color,l,b,r,t,d,back=0){
      panel('wall',color,l,b,r,t,d,[.68,.68,1,1])
      quad('wall',color,p(l,b,back),p(r,b,back),p(r,b,d),p(l,b,d),[.3,.3,.78,.78])
      quad('wall',color,p(l,t,d),p(r,t,d),p(r,t,back),p(l,t,back))
      for(const [i,j] of [[l,1],[r,-1]]){
        const a=j===1?back:d,e=j===1?d:back
        quad('wall',color,p(i,b,a),p(i,b,e),p(i,t,e),p(i,t,a),.74)
      }
    }
    return {p,panel,ledge,span}
  }
  return {quad,submit,face,box:kit.box}
}

function windowBay(g,lot,face,floor,index,width,detail,porch){
  const {wall,trim,accent,id}=lot,{panel,p,ledge,span}=face
  const start=lobby+floor*rise,b=start+(porch?.33:.68),t=start+2.87
  const h=width/2,w=span/2,k=h-.08,rail=b+(t-b)*.54
  const hash=Math.imul(id*113+floor*13+index+1,0x9e3779b9)
  const n=Math.imul(hash^(hash>>>16),0x85ebca6b)>>>24
  const room=n%rooms.length,lit=room%3===2
  const frame=porch?accent:trim
  if(!detail){
    panel(masonry(id),wall,-w,start,w,b,0,[.61,.61,.9,.9])
    panel(masonry(id),wall,-w,t,w,start+rise,0,[.94,.94,.53,.53])
    for(const s of [-1,1]){
      panel(masonry(id),wall,s<0?-w:h,b,s<0?-h:w,t,0,[.94,.94,.84,.84])
      const a=s<0?0:-.18,e=s<0?-.18:0
      g.quad('wall',trim,p(s*h,b,a),p(s*h,b,e),p(s*h,t,e),p(s*h,t,a),s<0?[.85,.36,.23,.52]:[.36,.85,.52,.23])
    }
    g.quad('wall',trim,p(-h,b,0),p(h,b,0),p(h,b,-.18),p(-h,b,-.18),.7)
    g.quad('wall',trim,p(-h,t,-.18),p(h,t,-.18),p(h,t,0),p(-h,t,0),.5)
    panel('wood',frame,-h,b,h,t,-.18,.8)
    panel(lit?'glow':'ceramic',rooms[room],-k,b+.09,k,t-.09,-.169,
      lit?[.26,.38,.95,.63]:[.29,.16,.8,1.34])
    panel('glass',0x94b6c5,-k,b+.09,k,t-.09,-.108)
    panel('wood',frame,-k,rail-.033,k,rail+.032,-.083)
    if(width>1.65)panel('wood',frame,-.043,b+.08,.043,t-.08,-.078)
    ledge(trim,-h-.1,b-.11,h+.1,b+.025,.135)
    return
  }
  // Inside the glass, pulled drapes and blinds have different drops.
  if(n%4===1){
    const drop=t-.29-.16*(n%7)
    panel('matte',lit?0xc47d43:0xc5b9a3,-k,drop,k,t-.09,-.135,[1,1,.4,.4])
    panel('wood',0x554238,-k,drop,k,drop+.034,-.13)
  }else if(n%3){
    const fold=k*(.19+.085*(n%5))
    for(const s of [-1,1]){
      const a=s<0?-k:k-fold,c=s<0?-k+fold:k
      panel('matte',lit?0x8f4d3c:0x879293,a,b+.09,c,t-.09,-.132,[.21,.79,.55,.25])
    }
  }
  for(const s of [-1,1]){
    const u=s*(h+.056)
    panel('wall',trim,u-.054,b,u+.054,t+.04,.023,[.58,1,.81,.39])
    panel('wood',accent,s*k-.017,b+.04,s*k+.017,t-.05,-.075)
    if(width>1.2)panel('wood',frame,s*k*.57-.014,rail,s*k*.57+.014,t-.08,-.09)
  }
  panel('wood',frame,-k,t-.44,k,t-.4,-.085)
  panel(masonry(id),wall,-h-.08,b-.25,h+.08,b-.11,.008,[.94,.94,.27,.27])
  ledge(trim,-h-.108,t,h+.108,t+.126,.107)
  panel('wall',accent,-h-.09,t+.03,h+.09,t+.067,.115)
  if(!porch&&width>1.2){
    ledge(trim,-h-.14,t+.126,h+.14,t+.19,.158)
    for(const s of [-1,1])ledge(trim,s*h-.067,b-.25,s*h+.067,b-.11,.087)
  }
}

// The steel stairs reverse direction at each landing. Keep an open well
// between the end platforms so the treads are visible from the sidewalk.
function balcony(g,lot,y,floor,detail,porch,bays){
  const {box,quad}=g,{accent,trim,levels,id}=lot
  const x=porch?0:[1,7,10].includes(id)?-.62:.44
  const w=porch?4.76:1.81,color=porch?accent:iron
  const slope=(floor+id)%2?1:-1,run=2.28
  const height=Math.hypot(rise,run),angle=-slope*Math.atan(run/rise)
  const rail=y+1.01
  const posts=porch?bays:2
  if(!detail){
    if(porch||!floor)box('matte',color,x,y-.064,.53,w*2,.128,1.08)
    else{
      box('matte',iron,x,y-.064,.885,w*2,.128,.37)
      for(const s of [-1,1])box('matte',iron,x+s*1.475,y-.064,.35,.67,.128,.70)
    }
    box('matte',color,x,rail,1,w*2+.09,.084,.085)
    for(let i=0;i<=posts;i++){
      const u=x-w+2*w*i/posts
      if(porch)box('wood',accent,u,y+rise/2,.87,.157,rise,.157)
      else box('matte',iron,u,y+.5,1,.05,1,.05)
    }
    for(const s of [-1,1])box('matte',color,x+s*w,rail,.5,.07,.068,1)
    if(!porch&&floor<levels-1){
      for(const z of [.135,.695])box('matte',iron,x,y+rise/2,z,.095,height,.045,0,0,angle)
    }
    return
  }
  box('matte',color,x,y+.17,1,w*2,.056,.055)
  for(const s of [-1,1]){
    for(let j=1;j<=4;j++)box('matte',color,x+s*w,y+.5,.2*j,.032,1,.032)
    if(floor)box('matte',color,x+s*(w-.14),y-.49,.44,.076,1.19,.073,.84)
  }
  // Forged uprights read as narrow strips through the railing from either side.
  function strip(l,b,r,t,z=1,paint=color){
    const a=[l,b,z],c=[r,b,z],d=[r,t,z],e=[l,t,z]
    quad('matte',paint,a,c,d,e)
    if(!porch)quad('matte',paint,e,d,c,a,.7)
  }
  if(porch){
    box('wood',trim,0,y-.036,1.075,w*2,.046,.039)
    const span=2*w/posts
    for(let i=0;i<=posts;i++){
      const u=x-w+i*span
      box('wood',trim,u,y+.132,.87,.226,.24,.229)
      box('wood',accent,u,y+2.99,.87,.52,.114,.26)
      box('wood',gold,u,y+2.902,.87,.29,.052,.23)
      if(i===posts)continue
      for(let j=0;j<4;j++){
        const mid=u+(j+.5)*span/4
        strip(mid-.026,y+.17,mid+.026,rail)
        for(const s of [-1,1]){
          strip(mid+s*.154-.022,y+.362,mid+s*.154+.022,y+.783)
          strip(mid-.164,y+.556+s*.20,mid+.164,y+.596+s*.20,1.008)
        }
      }
    }
  }else{
    for(let j=-10;j<=10;j++)if(j)strip(x+j*.169-.016,y+.17,x+j*.169+.016,rail)
    if(floor<levels-1){
      box('matte',iron,x,y+rise/2+.88,.71,.046,height,.046,0,0,angle)
      for(let j=-2;j<=2;j++)box('matte',iron,x+run*j/5,y+rise/2+.44+slope*rise*j/5,.71,.03,.88,.03)
      for(let j=1;j<15;j++){
        const u=x+slope*run*(j/15-.5),h=y+rise*j/15
        const a=[u-.09,h,.135],b=[u+.09,h,.135],c=[u+.09,h,.7],d=[u-.09,h,.7]
        quad('matte',iron,a,b,c,d,.61)
        quad('matte',iron,d,c,b,a)
        strip(u-.09,h-.037,u+.09,h,.693)
      }
    }
  }
}

function wash(g,x,y){
  const {box,quad}=g
  for(const s of [-1,1]){
    box('metal',iron,x+s*1.23,y-.033,.68,2.46,.021,.026,0,0,s*.038)
    box('metal',iron,x+s*2.46,y+.013,.35,.036,.042,.709)
  }
  const fabrics=[0xe5dac4,0x41668b,0xe8b052,0xe3e1d1,0x9e3c35,0x617477]
  for(let i=0;i<6;i++){
    const u=x+(i-2.5)*.79,b=y-.08+Math.abs(i-2.5)*.03
    const low=b-.61-(i*13%5)*.09
    const point=(s,t)=>[u+s+(b-t)*.086,t,.68+(b-t)*.13+(s===0?.094:0)]
    for(const s of [-.29,0]){
      const a=point(s,low-.09*s),c=point(s+.29,low-.09*(s+.29)),d=point(s+.29,b),e=point(s,b)
      quad('matte',fabrics[i],a,c,d,e,[.71,.57,.94,.74])
      quad('matte',fabrics[i],e,d,c,a,.64)
    }
    for(const s of [-1,1])box('wood',0xb18a60,u+s*.246,b,.69,.024,.098,.041)
  }
}

function planter(g,x,y,z,n){
  g.box('ceramic',0xa55239,x,y+.124,z,.92,.248,.27)
  g.box('ceramic',0xc67b55,x,y+.228,z,.98,.075,.31)
  for(let j=0;j<19;j++){
    const a=j*2.4+n,b=.36*Math.sin(a),h=.19+.19*Math.cos(7*a)
    const base=[x+b,y+.24,z+.073*Math.cos(a)]
    const tip=[x+b+.136*Math.sin(a),y+.27+h,z+.21*Math.cos(a)]
    const left=[x+b-.087,y+.31+.3*h,z+.15*Math.cos(a)]
    const right=[left[0]+.174,left[1],left[2]]
    const leaf=j%7===1?0xda6553:[0x6d903b,0x416e48,0x68844b][j%3]
    g.quad('matte',leaf,base,right,tip,left,[.31,.62,1,.85])
    g.quad('matte',leaf,left,tip,right,base,[.74,.93,.44,.23])
  }
}

// Green glazed shop cornices curve up over the ends of the gallery.
// The ceramic drips sit clear of the painted underside and ridge.
function eaves(g,lot,y,detail){
  const {quad,box}=g,{accent,trim,id}=lot
  const tile=id===3?0x394e63:copper
  const points=[-5.15,-4.98,-4.65,-4.1,-3.1,-1.8,0,1.8,3.1,4.1,4.65,4.98,5.15]
  const curve=x=>.79*Math.pow(Math.abs(x)/5.15,9)
  const tip=(x,h,z)=>[x,y+curve(x)+h,z]
  if(!detail){
    box('wood',accent,0,y-.14,.448,10.30,.23,.906)
    for(let j=1;j<points.length;j++){
      const a=points[j-1],b=points[j]
      quad('tile',tile,[b,y-.01,-.012],[a,y-.01,-.012],tip(a,.65,-.012),tip(b,.65,-.012))
      quad('wood',accent,[a,y-.01,0],[b,y-.01,0],tip(b,.5,0),tip(a,.5,0))
      quad('tile',tile,tip(a,.09,1.095),tip(b,.09,1.095),tip(b,.65,0),tip(a,.65,0))
      quad('wood',accent,tip(a,-.06,1.095),tip(b,-.06,1.095),tip(b,.09,1.095),tip(a,.09,1.095))
      quad('wood',accent,tip(a,.5,0),tip(b,.5,0),tip(b,-.06,1.095),tip(a,-.06,1.095),[.19,.19,.83,.83])
    }
    for(const s of [-1,1]){
      const x=s*5.15
      const a=tip(x,-.06,1.095),b=tip(x,.5,0),c=tip(x,.65,0),d=tip(x,.09,1.095)
      if(s>0)quad('tile',tile,a,b,c,d)
      else quad('tile',tile,d,c,b,a)
    }
    return
  }
  box('wood',gold,0,y-.168,.91,10.31,.04,.025)
  for(let i=-24;i<=24;i++){
    const x=i*.21
    for(const s of [-1,1]){
      const u=x+s*.044
      const a=tip(x,.156,1.086),b=tip(u,.083,1.086),c=tip(u,.636,.02),d=tip(x,.702,.02)
      if(s>0)quad('tile',tile,a,b,c,d)
      else quad('tile',tile,d,c,b,a)
    }
    quad('ceramic',i%4?trim:gold,tip(x-.05,.049,1.1),tip(x,-.017,1.1),tip(x+.05,.049,1.1),tip(x,.153,1.1))
  }
}

function roof(g,lot,y,detail,porch,canted){
  const {box}=g,{wall,accent,trim,id}=lot
  const step=id%3===1?.46:.21
  if(!detail){
    g.quad('wall',0x746c65,[-edge,y,0],[edge,y,0],[edge,y,-10.1],[-edge,y,-10.1])
    box('wall',wall,0,y+.146,-.18,10.32,.29,.36)
    for(const s of [-1,1])box('wall',wall,s*5.064,y+.16,-5.23,.192,.32,9.74)
    box('wall',wall,0,y+.16,-9.98,9.936,.32,.24)
    box('wall',wall,2.4-id%4,y+.82,-6.7,2.43,1.64,3.29)
    box('matte',0x776d5c,2.4-id%4,y+1.66,-6.7,2.62,.14,3.47)
  }
  if(porch)return eaves(g,lot,y+.03,detail)
  if(!detail){
    box('wall',accent,0,y-.06,.145,10.32,.26,.34)
    box('wall',trim,0,y+.27,.087,10.32,.157,.66)
    box('wall',wall,0,y+.34+step/2,0,6.15,step,.41)
    box('wall',trim,0,y+.36+step,0,6.36,.108,.52)
    for(const s of [-1,1]){
      box('wall',trim,s*4.75,y+.28,0,.54,.68,.58)
      if(canted)box('wall',trim,s*3.17,y,.35,3.67,.225,1.035)
    }
  }else{
    box('wood',accent,0,y+.157,.19,10.31,.072,.33)
    box('wood',trim,0,y-.204,.146,10.31,.053,.39)
    for(let i=-12;i<=12;i++)box('wall',trim,i*.386,y+.048,.278,.139,.24,.202)
    for(const s of [-1,1]){
      box('wall',trim,s*4.75,y+.66,0,.68,.096,.74)
      box('wall',accent,s*4.75,y+.416,.304,.258,.258,.045,0,0,.785)
    }
  }
}

function back(g,lot,top,detail){
  const {id,wall,trim,levels,side}=lot
  const outer=id%3===1?0:(id%3===0?side:-side)
  // Leave the adjoining party walls blind, even on the taller buildings.
  for(const [s,face] of [[-1,g.face(-edge,-10.1,-edge,0)],[1,g.face(edge,0,edge,-10.1)],[0,g.face(edge,-10.1,-edge,-10.1)]]){
    const {panel,ledge,span}=face
    if(!detail)panel(masonry(id),wall,-span/2,-4,span/2,top,0,[.34,.43,.85,.93])
    if(s&&s!==outer)continue
    for(let f=0;f<levels;f++){
      const b=lobby+f*rise+.78
      for(const x of [-3,0,3]){
        if(!detail){
          panel('wood',trim,x-.72,b-.08,x+.72,b+2,.025,.72)
          panel('ceramic',0x43545d,x-.61,b,x+.61,b+1.9,.04,[.22,.29,.93,1])
        }else{
          ledge(trim,x-.77,b-.14,x+.77,b-.01,.139)
          panel('wood',trim,x-.65,b+.98,x+.65,b+1.052,.058)
          panel('wood',trim,x-.039,b,x+.039,b+1.9,.067)
        }
      }
    }
  }
}

export function jadeHouse(kit,lot,detail){
  const g=surfaces(kit),{id,levels,wall,trim,accent}=lot
  const porch=[1,3,6,9].includes(id),canted=id===2||id===11
  const count=[4,3,7,4,3,4,3,4,4,4,3,7][id]
  const top=lobby+levels*rise
  const facets=canted?
    [[-4.88,0],[-4.18,.65],[-2.14,.65],[-1.44,0],[1.44,0],[2.14,.65],[4.18,.65],[4.88,0]]:
    Array.from({length:count+1},(_,i)=>[edge*(2*i/count-1),0])
  back(g,lot,top,detail)
  if(!detail)g.box('wall',trim,0,lobby+.09,.119,10.32,.18,.284)
  roof(g,lot,top,detail,porch,canted)
  if(canted&&!detail){
    for(const s of [-1,1]){
      g.face(-edge,0,edge,0).panel(masonry(id),wall,s*5.02-.14,lobby,s*5.02+.14,top,0)
      g.box('wall',accent,s*3.16,lobby+.1,.29,3.51,.2,.814)
    }
  }
  for(let f=0;f<levels;f++){
    const y=lobby+rise*f
    for(let i=0;i<count;i++){
      const face=g.face(...facets[i],...facets[i+1])
      const width=canted?face.span-.36:face.span*(porch?.775:count===3?.653:.56)
      windowBay(g,lot,face,f,i,width,detail,porch)
      if(canted&&detail){
        face.ledge(accent,-face.span/2,y+.18,face.span/2,y+.25,.082)
        if(i===1||i===5)face.ledge(trim,-.92,y+.27,.92,y+.425,.064)
      }
    }
    if(!canted)balcony(g,lot,y+.23,f,detail,porch,count)
    if(detail){
      if(porch&&f===1+(id%2))wash(g,id%2?2.31:-2.31,y+2.45)
      if((id+f)%3===0||f===0){
        const x=((f+id)%2?1:-1)*(porch?3.53:canted?3.16:count===4?3.87:3.44)
        planter(g,x,y+(porch?.23:.71),porch?.66:canted?.719:.067,id+f)
      }
    }
  }
  g.submit()
}
