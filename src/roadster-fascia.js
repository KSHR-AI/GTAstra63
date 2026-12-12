// Each end is built flat. The body shell bends it around the wings together
// with the trim, the running lights and the return on the lower lip.
export function roadsterFascia(kit,{body,shape,detail,horizon}) {
  const {nose,tail,steps,mix,enamel,shadowPaint,chrome,alloy,graphite,black,
    trim,grille,rubber,amber,lamp,led,running,red,ruby,reflector,white}=kit

  function shell(z) {
    const front=z<0, base=horizon ? .26 : front ? .255 : .261
    const h=shape.shoulder(z),w=shape.sideX(z,h)
    // Match the longitudinal panels on both sides. Bring the bumper out
    // below the lamps and roll a shorter second highlight into the deck.
    const section=detail
      ? [[0,0],[.12,.012],[.38,.023],[.62,.008],[.78,.002],[.90,.004],[1,.011]]
      : horizon ? [[0,0],[1,0]] : [[0,0],[.65,.006],[1,.004]]
    const rows=section.map(([t,d])=>{
      const y=mix(base,h,t)
      return [shape.sideX(z,y),y,d]
    })
    if(detail)rows.push([w-.012,h+.033,.018],[w-.053,h+.06,.011])
    else if(!horizon)rows.push([w-.029,h+.048,.006])
    const n=detail?24:horizon?4:8
    const skin=rows.map(([x,y,d])=>steps(n,t=>{
      const u=2*t-1
      return [x*u,y,z+Math.sign(z)*d*(1-u**4)]
    }))
    skin.push(steps(n,t=>[.744*(2*t-1),shape.deck(z,Math.abs(2*t-1)),z]))
    body.patch(enamel,skin,front)
  }
  shell(nose)
  shell(tail)

  for(const s of [-1,1]){
    // Sections run from the centre line to the outside corner. A station
    // gives x and the two edges of a strip. Its cross-section runs from
    // the bottom edge (0) to the top edge (1), then out along the normal.
    function strip(z,mat,line,profile) {
      const dir=Math.sign(z)
      // Coincident edges must stay exactly equal at a tapered end so
      // Part.patch can omit the collapsed triangles before normalising.
      body.patch(mat,line.map(([x,lo,hi])=>
        profile.map(([f,d])=>[s*x,lo+(hi-lo)*f,z+dir*d])),s*dir>0)
    }
    const band=(z,mat,line,d,a=0,b=1)=>strip(z,mat,line,[[a,d],[b,d]])
    const intake=detail ? [
      [0,.233,.526],[.207,.237,.519],[.327,.244,.5],[.388,.25,.478],
      [.424,.26,.451],[.449,.278,.405],[.479,.314,.345],[.481,.325,.325]
    ] : [[0,.233,.526],[.36,.247,.496],[.48,.322,.341]]
    const eye=detail ? [
      [.348,.526,.526],[.382,.512,.547],[.458,.499,.581],
      [.54,.502,.617],[.63,.518,.645],[.706,.542,.663],
      [.765,.576,.672],[.798,.612,.671],[.811,.641,.665],[.8115,.654,.654]
    ] : [[.359,.52,.533],[.534,.502,.615],[.7,.542,.664],[.81,.62,.665]]
    const light=detail ? [
      [.258,.726,.726],[.29,.707,.733],[.353,.673,.74],[.425,.629,.749],
      [.518,.598,.761],[.618,.599,.777],[.706,.619,.788],[.766,.648,.789],
      [.798,.68,.78],[.813,.714,.764],[.817,.741,.741]
    ] : [[.258,.715,.731],[.43,.629,.749],[.523,.598,.763],[.736,.632,.788],[.814,.71,.764]]
    const apron=detail ? [
      [0,.206,.42],[.236,.197,.415],[.407,.199,.413],[.512,.213,.423],
      [.615,.224,.429],[.698,.238,.421],[.749,.247,.388],[.783,.258,.33],[.798,.27,.27]
    ] : [[0,.206,.42],[.428,.2,.413],[.68,.23,.425],[.797,.27,.28]]

    const vent=detail ? [
      [.481,.445,.445],[.493,.42,.461],[.574,.291,.47],[.608,.278,.471],
      [.691,.271,.469],[.729,.276,.458],[.749,.304,.433],[.78,.403,.403]
    ] : [[.482,.436,.466],[.59,.283,.47],[.73,.276,.46],[.775,.395,.419]]
    const chin=[[0,.207,.253],[.29,.215,.262],[.507,.22,.273],[.709,.232,.266],[.796,.245,.266]]
    if(horizon){
      band(nose,grille,intake,.032)
      band(nose,grille,vent,.03)
      band(nose,graphite,chin,.047)
      band(nose,grille,eye,.027)
      band(nose,running,eye,.053,.44,.9)
      band(tail,trim,apron,.031)
      band(tail,ruby,light,.029)
      band(tail,led,light,.051,.55,.91)
      continue
    }
    // Paint rolls over the top of the inlet. The dark throat narrows
    // inwards behind a thin satin edge.
    if(detail){
      strip(nose,shadowPaint,intake,[[0,-.012],[0,.031],[.046,.044]])
      strip(nose,shadowPaint,intake,[[.953,.046],[1,.035],[1,-.009]])
      strip(nose,graphite,intake,[[.046,.044],[.13,.05],[.172,.048],[.23,.024],[.8,.024],[.895,.048],[.953,.046]])
      band(nose,grille,intake,.027,.22,.81)
      band(nose,alloy,intake,.051,.873,.905)
      for(let i=0;i<5;i++){
        const a=.26+.107*i
        strip(nose,graphite,intake.slice(0,-1),[[a,.028],[a+.025,.038],[a+.035,.029]])
      }
      for(let i=0;i<11;i++){
        const x=.018+i*.034
        band(nose,trim,[[x,.3,.44],[x+.005,.3,.44]],.03)
      }
    }else band(nose,grille,intake,.032)
    if(detail){
      strip(nose,trim,vent,[[0,0],[0,.034],[.06,.044],[.9,.044],[1,.028],[1,0]])
      band(nose,black,vent,.045,.084,.924)
      for(const y of [.32,.369,.418]){
        const x=.576-(y-.32)*.6
        strip(nose,graphite,[[x,y,y+.02],[.72,y-.013,y+.005]],[[0,.045],[.68,.055],[1,.045]])
      }
      band(nose,alloy,vent,.05,.041,.084)
    }else band(nose,grille,vent,.031)
    strip(nose,graphite,chin,detail
      ? [[0,-.057],[0,.04],[.21,.056],[.76,.049],[1,.02],[1,-.035]]
      : [[0,.046],[1,.03]])
    if(detail)band(nose,alloy,chin,.057,.19,.31)
    if(detail){
      strip(nose,trim,eye,[[0,-.004],[0,.019],[.052,.03],[.96,.03],[1,.023],[1,-.004]])
      band(nose,grille,eye,.031,.068,.93)
      band(nose,chrome,eye,.033,.072,.102)
      band(nose,graphite,eye,.033,.118,.19)
      band(nose,amber,[[.704,.564,.579],[.751,.59,.62],[.791,.626,.641]],.04)
    }else{
      band(nose,grille,eye,.027)
      band(nose,amber,[[.709,.565,.584],[.79,.615,.641]],.04)
    }
    // Twin projector barrels under a cool eyebrow.
    for(const [x,y,r] of [[.548,.559,.041],[.656,.583,.045]]){
      const lens=detail ? [
        [-.03,r],[-.043,r,graphite],[-.047,r*.89,chrome],[-.046,r*.79,alloy],
        [-.041,r*.69,black],[-.046,r*.58,alloy],[-.05,r*.49,running],[-.053,0,lamp]
      ] : [[-.041,r],[-.046,r*.66,chrome],[-.053,0,lamp]]
      body.lathe(s*x,y,nose,lens,detail?16:8,true)
    }
    band(nose,running,eye,.038,.747,.916)
    if(detail)band(nose,running,eye.slice(0,4),.039,.153,.218)

    if(detail){
      strip(tail,trim,light,[[0,-.003],[0,.017],[.054,.024],[.943,.024],[1,.014],[1,-.003]])
      strip(tail,ruby,light,[[.064,.024],[.114,.029],[.63,.032],[.917,.028],[.947,.024]])
      band(tail,red,light,.034,.526,.916)
      band(tail,graphite,light,.034,.267,.431)
      band(tail,reflector,light,.036,.307,.36)
      band(tail,alloy,light,.031,.038,.065)
      // A row of prisms catches light between the two rising guides.
      for(let i=0;i<10;i++){
        const x=.455+.021*i,y=.648+.52*(x-.55)**2
        band(tail,ruby,[[x,y,y+.022],[x+.009,y-.002,y+.02]],.038)
      }
    }else band(tail,ruby,light,.028)
    band(tail,led,light,.039,.68,.867)
    band(tail,led,light,.037,.119,.224)

    if(detail){
      strip(tail,graphite,apron,[[0,-.06],[0,.022],[.13,.037],[.64,.039],[.89,.049],[1,.039],[1,-.005]])
      band(tail,trim,apron,.05,.12,.84)
      band(tail,alloy,apron,.051,.87,.908)
      for(const x of [.075,.204,.333]){
        const fin=[-1,1].map(a=>[
          [s*x+a*.009,.177,tail-.061],[s*x+a*.009,.185,tail+.047],
          [s*x+a*.005,.265,tail+.059],[s*x+a*.005,.349,tail+.05]
        ])
        body.patch(black,fin,true)
        body.quad(trim,...fin[0])
        body.quad(trim,...fin[1].reverse())
      }
      const marker=[[.516,.469,.469],[.613,.462,.48],[.719,.456,.482],[.766,.457,.472]]
      band(tail,ruby,marker,.032)
      band(tail,reflector,marker,.034,.18,.816)
    }else band(tail,trim,apron,.033)
    // Oval tips with a rolled edge and a dark bore.
    const exhaust=detail ? [
      [1.15,.05],[1.03,.052,black],[.98,.059,graphite],[.92,.063,alloy],
      [.79,.063,chrome],[.76,.056,graphite],[0,.054,black]
    ] : [[1,.05],[.79,.06,alloy],[0,.055,black]]
    let prev
    for(const [r,d,mat] of exhaust){
      const ring=steps(detail?24:10,t=>[s*.595+r*.118*Math.cos(2*Math.PI*t),
        .321+r*.069*Math.sin(2*Math.PI*t),tail+d])
      if(prev)body.patch(mat,[prev,ring])
      prev=ring
    }
  }
  // Keep the lit face at the same depth when the case and the screws
  // drop out in traffic.
  function inset(mat,y,d,w,h,t,bevel){
    if(detail)return body.box(mat,0,y,tail+d,w,h,t,bevel)
    const z=tail+d+t/2
    body.quad(mat,[-w/2,y-h/2,z],[w/2,y-h/2,z],[w/2,y+h/2,z],[-w/2,y+h/2,z])
  }
  if(!horizon){
    inset(rubber,.61,.015,.478,.225,.034,.009)
    inset(alloy,.61,.028,.464,.21,.021,.006)
    inset(ruby,.815,.012,.427,.033,.026,.006)
  }
  inset(led,.815,.025,.387,.016,.005)
  inset(white,.61,.038,.444,.187,.01,.004)
  if(detail){
    for(const x of [-.143,.143])for(const y of [.532,.686]){
      body.lathe(x,y,tail+.043,[[0,.007],[.003,.006,alloy],[.003,0,graphite]],8,true)
    }
    lettering(body,tail,chrome)
  }
}

// Narrow stamped capitals across the deck, above the registration recess.
function lettering(body,tail,metal){
  const letters=[
    ['681806021060'],['00284860','1454'],['00085867655404','5463615000'],
    ['00085867655404','3460'],['3038'],['080060'],['080060'],['105062665818060210']
  ]
  letters.forEach((glyph,i)=>{
    for(const path of glyph){
      const p=[]
      for(let j=0;j<path.length;j+=2)p.push([(i-3.5)*.055+(path[j]-3)*.005,.741+path[j+1]*.0045])
      for(let j=1;j<p.length;j++){
        const [x,y]=p[j-1],[u,v]=p[j]
        const k=.0028/Math.hypot(u-x,v-y),dx=(v-y)*k,dy=(x-u)*k
        const z=tail+.019
        body.quad(metal,[x+dx+dy,y+dy-dx,z],[u+dx-dy,v+dy+dx,z],[u-dx-dy,v-dy+dx,z],[x-dx+dy,y-dy-dx,z])
      }
    }
  })
}
