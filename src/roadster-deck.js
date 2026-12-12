// Sweep the hood and tonneau in one piece across the centreline so a
// reflection can travel uninterrupted between the two raised fairings.
export function roadsterDeck(kit,{body,panes,shape,detail,horizon}){
  const {enamel,chrome,alloy,graphite,trim,rubber,grille,glass,tint,
    steps,mix,clamp,seat,doorFront,nose,tail}=kit
  const pi=Math.PI, sides=[-1,1]
  const count=detail?12:horizon?2:4
  const edge=z=>.804-.06*clamp((Math.abs(z)-1.8)/.38,0,1)
  const skin=(z,u,rise=0)=>[edge(z)*u,shape.deck(z,Math.abs(u))+rise,z]
  const back=.70

  function deck(rear){
    const start=rear?back:doorFront, end=rear?tail:nose
    const inlet=rear?1.07:-1.602,outlet=rear?1.513:-1.235
    const blades=rear?5:4
    const slots=steps(blades,t=>mix(inlet,outlet,t))
    const zs=rear ?
      detail?[back,.726,.764,.833,.945,inlet-.026,...slots,outlet+.026,1.67,1.80,1.94,2.06,2.135,tail]:
        horizon?[back,1.36,1.8,tail]:[back,.835,1.05,1.31,1.55,1.80,2.06,tail] :
      detail?[nose,-2.14,-2.06,-1.945,-1.80,-1.707,inlet-.025,...slots,outlet+.025,-1.09,-.937,doorFront]:
        horizon?[nose,-1.8,-1.38,doorFront]:[nose,-2.06,-1.8,-1.61,-1.38,-1.08,doorFront]

    // v follows the flanks of a single fairing. The slats narrow along
    // with it and the fairing itself blends to a point ahead of the lamps.
    function section(z,v,h=0){
      const t=clamp((z-.804)/1.09,0,1)
      const centre=rear?.40+.022*t:.377+.062*(z+1.6)
      const width=rear?.35-.16*t:.304
      const u=(centre+width*v)/edge(z)
      const crest=rear?
        .273*(1-t*t)**2*(1-.19*(Math.max(0,.804-z)/.104)**2)*(1-v*v)**1.4 :
        .023*Math.sin(pi*(z-nose)/(doorFront-nose))*Math.exp(-(((v-.60)/.27)**2))
      return skin(z,u,crest+h)
    }

    const contour=[-1,-.825,-.565,-.46,-.23,0,.23,.46,.565,.825,1]
    const rows=zs.map(z=>{
      const cut=detail && z>=inlet && z<=outlet
      const half=steps(count,(u,i)=>{
        if(!i || i===count || z===end || z===doorFront)return skin(z,u)
        if(!detail){
          if(!rear)return skin(z,u)
          return section(z,2*u-1)
        }
        const v=contour[i-1]
        return section(z,v,cut && Math.abs(v)<=.46?-.026:0)
      })
      return [...half.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...half]
    })
    body.patch(enamel,rows,true)
    const rim=rear?rows[0]:rows.at(-1)
    body.patch(trim,[rim,rim.map(([x])=>[x,.74,start])],!rear)

    if(horizon)return
    for(const s of sides){
      const row=(z,h,span=.46)=>steps(detail?4:2,t=>{
        const [x,y]=section(z,span*(2*t-1),h)
        return [s*x,y,z]
      })
      if(!detail){
        body.patch(grille,[row(inlet,.012),row((inlet+outlet)/2,.012),row(outlet,.012)],s>0)
        continue
      }
      // A dark inset sits in the pressed well. Each blade has a tilted
      // face and a bright, rolled trailing edge that catches the sky.
      body.patch(grille,slots.map(z=>row(z,-.020,.48)),s>0)
      for(let j=0;j<blades;j++){
        const a=slots[j],b=slots[j+1]
        const cut=(t,h,w)=>row(mix(a,b,rear?t:1-t),h,w)
        const lip=cut(.64,.005,.447),fold=cut(.74,.004,.44)
        const flip=rear?s>0:s<0
        body.patch(graphite,[cut(.18,-.018),lip],flip)
        body.patch(alloy,[lip,fold],flip)
        body.patch(trim,[fold,cut(.79,-.018)],flip)
      }
      // Fine shut line tucked into the junction with each front wing
      // and rear quarter. Return the sheet a few mm below the shoulder.
      body.patch(rubber,zs.map(z=>[
        skin(z,s*.992,.0015),skin(z,s,.0015),skin(z,s,-.009)
      ]),s>0)
    }
  }
  deck(false)
  deck(true)

  // Low swept hoops follow the rear of the headrests. The radiused
  // corners run into a flatter crown, leaving a generous open centre.
  for(const s of sides){
    const x=seat(s).x
    const arc=steps(detail?10:4,t=>{
      const a=pi*(1-t)
      return [.205*Math.cos(a),1.075+.149*Math.sin(a),Math.cos(a),Math.sin(a)]
    })
    const path=[[-.205,.865,-1,0],...arc,[.205,.865,1,0]]
    body.patch(alloy,path.map(([u,y,dx,dy])=>{
      const z=.649+.035*(y-.865)
      if(!detail)return [-.028,.028].map(r=>[x+u+dx*r,y+dy*r,z])
      return steps(10,t=>{
        const r=.024*Math.cos(2*pi*t)
        return [x+u+dx*r,y+dy*r,z+.024*Math.sin(2*pi*t)]
      })
    }),!detail)
    if(detail)for(const side of sides){
      const collar=(y,r)=>steps(10,t=>[
        x+side*.205+r*Math.cos(2*pi*t),y,.65+r*Math.sin(2*pi*t)
      ])
      body.patch(trim,[collar(.864,.045),collar(.89,.042),collar(.897,.037)],true)
      body.patch(chrome,[collar(.897,.037),collar(.90,.03),collar(.90,.023)],true)
    }
  }

  // Wipers and rain beads sample this regular grid directly. Keep the
  // clear part in increasing x, bottom to top, all forward of z=0.
  const n=detail?20:horizon?4:8,m=detail?7:horizon?2:3
  function screen(u,t){
    const bow=1-u*u
    const x=u*(.804-.117*t+.015*Math.sin(pi*t))
    const y=mix(shape.deck(doorFront,Math.abs(u)),1.272+.055*bow,t)+.019*bow*Math.sin(pi*t)
    const z=mix(doorFront,-.103-.077*bow,t)-.045*bow*Math.sin(pi*t)
    // Ease the last corner of each pillar into the header rail.
    const corner=detail?Math.max(0,1-25*(1-Math.abs(u)))*Math.max(0,1-30*(1-t)):0
    return [x-.011*u*corner,y-.009*corner,z-.013*corner]
  }
  const line=t=>steps(n,v=>screen((2*v-1)*.95,t))
  const glassRows=steps(m,t=>line(mix(.048,.949,t)))
  panes.patch(detail?glass:tint,glassRows,!detail)
  body.patch(trim,[line(0),glassRows[0]],true)
  body.patch(trim,[glassRows.at(-1),line(.968)],true)
  body.patch(alloy,[line(.968),line(1)],true)
  for(const s of sides){
    const post=(u,offset=0)=>[0,...steps(m,t=>mix(.048,.949,t)),.968,1].map(t=>{
      const [x,y,z]=screen(u*s,t)
      return [x,y,z+offset]
    })
    const strip=(mat,a,b)=>body.patch(mat,[a,b],s<0)
    if(!detail)strip(alloy,post(.95),post(1))
    else {
      strip(trim,post(.95),post(.969))
      strip(chrome,post(.969),post(.98,-.004))
      strip(alloy,post(.98,-.004),post(1))
      strip(graphite,post(1),post(.994,.035))
      strip(trim,post(.994,.035),post(.95,.022))
      strip(rubber,post(.95,.022),post(.95))
    }
  }
  if(detail){
    const header=[screen(-1,1),...line(1),screen(1,1)]
    const rolled=header.map(([x,y,z])=>[x,y+.005,z+.009])
    const inner=header.map(([x,y,z])=>[x,y-.004,z+.035])
    body.patch(chrome,[header,rolled],true)
    body.patch(alloy,[rolled,inner],true)
    const seal=[screen(-1,.949),...line(.949),screen(1,.949)]
    body.patch(trim,[inner,inner.map(([x,y,z])=>[x,y-.023,z]),seal],true)
  }
}
