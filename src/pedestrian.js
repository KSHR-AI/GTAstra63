import { bareHand } from './character-detail.js'

// Each outfit uses the same bones at both distances. Keep the volumes and
// the big colour breaks identical when we drop stitching, fingers and locks.
const ink=0x27252a, cream=0xdacdb6, tobacco=0x6d4532
// Individual stride period offsets, in seconds at walking pace.
export const gaitPeriod=[0,.039,.012,.061,-.064,-.026,.048]
const outfits=[
  null,
  // canvas jacket, belted coat, flight jacket, running top, polo, knit
  [0x81714d,0x3e4249,0x975e47,0x291d1a,1.05,1.01],
  [0x8f565b,0x343138,0xd69676,0x58372b,.88,.94],
  [0x42647b,0x353946,0xbb7959,0x4b423e,1.03,1.06],
  [0x377a77,0x373449,0x784330,0x24181c,.85,.91],
  [0xb25b43,0x344c5b,0xe1a57f,0x70513c,.95,.92],
  [0x514760,0x68544a,0xc78a6b,0x211e22,.91,.97]
]

export const pedestrianCount=outfits.length-1

export function pedestrianStyle(id){
  const [coat,pants,skin,hair,width,depth]=outfits[id]
  return {coat,pants,skin,hair,width,depth}
}

export function pedestrian(id,near,tailor){
  const {loft,oval,piping,shade}=tailor
  const {coat,pants,skin,hair,width,depth}=pedestrianStyle(id)
  const runner=id===4, polo=id===5, jacket=id===1 || id===3
  const trim=shade(coat,.47), legWidth=runner?.86:id===2?.92:1
  const bodySides=near?16:8, sides=near?10:6
  // Sections list height, width, depth, centre Z/X, hem ripple and light.
  function body(hips,chest,head){
    chest.scale.set(.94*width,1,.95*depth)
    head.scale.set(.82/width,.825,.87/depth)
    loft(hips,shade(pants,.74),[
      [-.081,.21,.19],[-.04,.359,.25,.016],[.035,.39,.26],[.11,.339,.23]
    ],bodySides)
    const hem=id===2?-.113:runner?.075:polo?.014:-.033
    const waist=jacket?.43:id===2?.357:runner?.345:.388
    const base=id===2?.48:runner?.4:.431
    loft(chest,coat,[
      [hem,base,.308,0,0,.004,.66],[hem+.018,base+.007,.318,0,0,.004,1.08],
      [.126,.414,.311,0,0,.011,.79],[.147,.424,.317,0,0,.014,1.09],
      [.194,waist,.286,0,0,.012,.79],[.233,waist+.009,.298,0,0,.009],
      [.3,.443,.312,-.003,0,.011,.9],[.384,.485,.35,-.013],
      [.435,.506,.333,-.007,0,.005,.87],[.48,.516,.312],
      [.511,.469,.275],[.542,.387,.242,0,0,.003,.89],[.564,.226,.194,0,0,0,.61]
    ],bodySides)
    loft(chest,skin,[[.525,.168,.16],[.592,.145,.15,-.013,0,0,.73],[.673,.154,.16,-.024,0,0,.47]],sides)
    if(!runner){
      if(id===6){
        loft(chest,cream,[[.451,.172,.106,-.112,0,.009,.74],[.516,.323,.271,-.046,0,.017],
          [.536,.35,.326,-.019,0,.012,.66],[.568,.363,.319,-.012,0,.018,1.22],
          [.589,.3,.288,0,0,.013,.78],[.613,.308,.291,0,0,.012]],bodySides)
      }else{
        loft(chest,jacket?trim:coat,[[.515,.265,.251,-.004],[.566,.228,.218,-.009,0,.007,.72],
          [.586,.244,.222,-.011]],bodySides)
      }
    }
    if(jacket || id===2){
      const y=jacket?-.03:.177
      loft(chest,jacket?trim:tobacco,[[y,base*(jacket?1:.8),.32],[y+.049,jacket?.447:.378,.32]],bodySides)
    }
    if(near){
      const seam=shade(coat,.42)
      if(jacket || id===2){
        piping(chest,seam,.006,[[0,hem,-.155],[0,.122,-.162],[0,.21,-.151],
          [0,.39,-.188],[0,.5,-.15],[0,.568,-.108]])
        for(const s of [-1,1]){
          piping(chest,seam,.005,[[s*.111,.049,-.137],[s*.146,.142,-.118],[s*.157,.179,-.094]])
          if(id===2)loft(chest,shade(coat,1.39),[
            [.327,.013,.014,-.172,s*.008],[.465,.116,.046,-.151,s*.072],
            [.478,.084,.043,-.15,s*.065],[.5,.125,.051,-.128,s*.097],[.559,.096,.063,-.08,s*.109]
          ],8)
        }
        if(id===2)oval(chest,0xb08a5b,0,.203,-.166,.072,.052,.013)
      }
      if(polo || runner){
        loft(chest,skin,[[runner?.449:.48,.038,.031,runner?-.169:-.15],
          [.511,.163,.076,-.116],[.543,.183,.107,-.089],[.572,.139,.115,-.049]],12)
        if(polo)for(const s of [-1,1])loft(chest,trim,[
          [.464,.011,.016,-.154,s*.099],[.519,.105,.038,-.128,s*.079],[.575,.059,.065,-.074,s*.107]
        ],7)
      }
      for(const s of [-1,1]){
        piping(chest,shade(coat,.53),.0035,[[s*.249,.446,.035],[s*.182,.415,.107],[s*.113,.401,.139],[0,.395,.16]])
      }
    }
    portrait(head)
  }

  function portrait(head){
    const jaw=jacket?.171:.139
    loft(head,skin,[
      [.003,.072,.078,-.071,0,0,.59],[.022,jaw*.81,.123,-.061],
      [.057,jaw,.162,-.037],[.089,.193,.202,-.017,0,0,.87],
      [.109,.209,.225,-.004],[.133,.207,.211,-.002,0,0,.67],
      [.154,.209,.228,0,0,0,.91],[.195,.214,.237],[.242,.177,.18]
    ],bodySides)
    loft(head,skin,[[.086,.038,.022,-.118,0,0,.55],[.101,.04,.044,-.119],
      [.143,.017,.023,-.109]],sides)
    const lips=shade(skin,.45)
    if(near){
      oval(head,lips,0,.055,-.118,.065,.009,.013)
      oval(head,shade(skin,.76),0,.048,-.117,.049,.011,.012)
    }
    for(const s of [-1,1]){
      const x=s*.043
      if(near){
        oval(head,skin,s*.103,.113,.005,.039,.069,.043)
        oval(head,shade(skin,.56),s*.117,.111,.004,.011,.044,.024)
        if(id===6){
          oval(head,ink,x,.131,-.112,.093,.062,.029)
          piping(head,ink,.005,[[0,.143,-.124],[s*.089,.143,-.109],[s*.111,.128,.013]])
        }else{
          oval(head,shade(skin,.37),x,.131,-.102,.052,.021,.018)
          oval(head,0xc7b19b,x,.13,-.107,.041,.014,.011)
          oval(head,ink,x,.131,-.112,.016,.016,.008)
        }
        piping(head,hair,.006,[[s*.017,.153,-.115],[x,.156,-.108],[s*.075,.149,-.087]])
      }else loft(head,ink,[[.121,.034,.022,-.1,x],[.14,.043,.021,-.099,x]],5)
    }
    if(id===1)loft(head,hair,[
      [-.012,.092,.089,-.07],[.015,.156,.142,-.052],[.038,.173,.173,-.035],
      [.066,.193,.175,-.024],[.077,.189,.188,-.018,0,.003,.65]
    ],bodySides)
    // Hairline recedes around the temples. Keep the conductor's crown
    // close cropped so it sits inside the cable car's uniform cap.
    loft(head,hair,[
      [.054,.145,.097,.056],[.128,.214,.172,.044],[.174,.228,.23,.019,0,.008],
      [.201,.241,.263,.002,0,.007],[.25,.222,.233,.004,.012],
      [.277,.131,.146,.007,.017]
    ],bodySides)
    if(id===1 || polo){
      const cap=polo?0x3b444b:0x513a33
      loft(head,cap,[[.174,.245,.272,.006],[.192,.269,.299,.005,0,0,.65],
        [.231,.268,.295,.005],[.265,.249,.266,.015],[.301,.158,.166,.024],
        [.316,.074,.098,.03]],bodySides)
      if(polo)loft(head,cap,[[.188,.217,.166,-.135],[.204,.231,.198,-.125]],bodySides)
      return
    }
    if(runner){
      oval(head,hair,0,.265,.132,.175,.162,.156)
      oval(head,cream,0,.239,.084,.166,.062,.151)
    }
    const long=id===6 || id===2
    if(long){
      const end=id===6?-.118:.007
      loft(head,hair,[[end,.18,.128,.085,0,.016,.71],[end+.045,.247,.159,.075],
        [.128,.266,.182,.063],[.201,.27,.219,.029],[.269,.223,.241,0,.01],
        [.299,.141,.173,0,.026]],bodySides)
      for(const s of [-1,1])loft(head,hair,[[end+.005,.04,.069,.02,s*.103,.012],
        [.12,.067,.133,-.009,s*.103],[.203,.075,.175,-.032,s*.094],
        [.254,.103,.151,-.026,s*.071]],sides)
    }
    if(!near)return
    // Sweep separate locks from the part around the ear and down the nape.
    for(let j=0;j<15;j++){
      const a=-.68+j*.33, x=Math.cos(a),z=Math.sin(a), wave=Math.cos(j*8)
      const end=long?(id===6?-.107:.019)+wave*.031:z<0?.175+.012*wave:.127+.019*wave
      loft(head,shade(hair,.82+.35*wave),[
        [end,.014,.017,.118*z+.019,.114*x,0,.57],
        [long?.092:.196,.043,.048,.132*z+.012,.12*x],
        [.241,.051,.061,.122*z,.108*x+.009],
        [long?.291:.27,.068,.054,.068*z,.063*x+.028],
        [long?.303:.283,.038,.045,.036*z,.03*x+.028]
      ],6)
    }
  }

  function legs(thigh,shin,foot,s){
    const w=legWidth
    loft(thigh,pants,[
      [-.483,.113*w,.117],[-.443,.142*w,.153],[-.395,.148*w,.164,-.005,0,.008,.81],
      [-.36,.147*w,.164,0,0,.007],[-.304,.154*w,.184,0,0,.009,.92],
      [-.152,.177*w,.218],[0,.195,.243,.008,0,.01,.63]
    ],sides)
    const boot=id===2
    loft(shin,pants,[
      [-.396,.104*w,.108],[-.36,.13*w,.137,0,0,.009,1.08],[-.328,.118*w,.127,0,0,.008,.66],
      [-.309,.125*w,.132],[-.16,.144*w,.17,.021],[-.094,.142*w,.161,.013,0,.007,.84],
      [-.049,.129*w,.151],[.034,.139*w,.151]
    ],sides)
    const shoe=boot || id===1?tobacco:runner?cream:ink
    if(boot)loft(shin,tobacco,[[-.408,.116,.128],[-.302,.119,.142],[-.176,.157,.192,.015],
      [-.14,.161,.192,.016,0,0,.69]],sides)
    loft(foot,boot||jacket?ink:cream,[[-.086,.132,.291,-.054],[-.057,.142,.308,-.055]],sides)
    loft(foot,shoe,[
      [-.059,.14,.309,-.055],[-.019,.138,.298,-.052],[.033,.126,.185,-.015],[.075,.115,.138,0,0,0,.65]
    ],sides)
    if(near){
      piping(thigh,shade(pants,.48),.003,[[s*.094,0,.012],[s*.086*w,-.166,.012],[s*.076*w,-.365,.015]])
      piping(foot,runner?coat:shade(shoe,1.7),.008,[[s*.062,0,-.086],[s*.066,-.023,-.059],[s*.052,.026,.031]])
    }
  }

  function arms(arm,fore,s){
    if(runner || polo){
      loft(arm,skin,[[-.341,.071,.089],[-.297,.091,.095],[-.205,.102,.117,-.008],
        [-.102,.113,.124],[0,.142,.153,0,-.02*s],[.04,.095,.114,0,-.036*s]],sides)
      if(polo)loft(arm,coat,[[-.178,.139,.149],[-.153,.151,.161,0,0,.009,.76],
        [-.044,.162,.176],[.014,.147,.165,0,-.013*s],[.055,.09,.104,0,-.043*s]],sides)
      loft(fore,skin,[[-.272,.061,.072],[-.214,.064,.075],[-.092,.089,.101,-.004],
        [-.055,.096,.104],[.009,.088,.093]],sides)
    }else{
      loft(arm,coat,[
        [-.356,.102,.117],[-.307,.138,.151],[-.27,.136,.14,0,0,.011,.72],[-.233,.149,.16,0,0,.009],
        [-.103,.158,.184],[-.011,.16,.175,0,-.013*s],[.032,.132,.143,0,-.031*s],[.055,.074,.081,0,-.055*s]
      ],sides)
      loft(fore,coat,[[-.249,.103,.111],[-.217,.131,.129,0,0,.009],[-.19,.122,.124,0,0,.01,.7],
        [-.161,.134,.132,0,0,.009],[-.064,.143,.151],[.019,.138,.142]],sides)
    }
    if(!runner && !polo || runner && s===-1)loft(fore,runner?ink:trim,[[-.272,.094,.098],[-.232,.109,.11]],sides)
    if(near)bareHand(fore,s,skin,tailor)
    else{
      loft(fore,skin,[[-.406,.038,.07,0,-s*.016],[-.357,.061,.096],[-.314,.062,.087],[-.25,.065,.067]],6)
      loft(fore,skin,[[-.353,.027,.03,-.051,-.035*s],[-.307,.037,.046,-.026,-.017*s]],5)
    }
  }
  return {body,arms,legs}
}

// One blend from a loose hand to a closed grip. Rotate each fingertip around
// its middle joint, then around its base, keeping the wrist and sleeve fixed.
// The thumb moves across the palm. All actors reuse the same vertex stream.
export function fingerFlex(geometry,side){
  const target=geometry.attributes.position.clone()
  for(let i=0;i<target.count;i++){
    let x=target.getX(i)*side,y=target.getY(i),z=target.getZ(i)
    if(y>-.308)continue
    if(y>-.357 && z<-.04 && x<-.014){
      const press=Math.min(1,(-y-.308)*21)
      x-=.01*press
      z+=.022*press
    }else if(y<-.351){
      const finger=Math.max(0,Math.min(3,Math.round((.027-z)/.021)))
      const middle=[-.369,-.376,-.379,-.376][finger]
      if(y<middle){
        const flex=.47+finger*.047
        const dx=x-.006,dy=y-middle
        x=.006+dx*Math.cos(flex)+dy*Math.sin(flex)
        y=middle+dy*Math.cos(flex)-dx*Math.sin(flex)
      }
      const flex=.75-finger*.055
      const dx=x-.018,dy=y+.351
      x=.018+dx*Math.cos(flex)+dy*Math.sin(flex)
      y=-.351+dy*Math.cos(flex)-dx*Math.sin(flex)
    }
    target.setXYZ(i,x*side,y,z)
  }
  geometry.morphAttributes.position=[target]
}
