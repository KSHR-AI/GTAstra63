import * as T from 'three'
import {person} from './person.js'
import {night} from './daylight.js'

// The bow points along +X. All measurements and pivots are relative to
// the static waterplane, before applying the fleet's swell and yaw.
const sides=[-1,1],pi=Math.PI,up=new T.Vector3(0,1,0)
const stock=(color,roughness=.49,metal=.04,flex=0)=>[...new T.Color(color).toArray(),roughness,metal,flex]
const ivory=stock(0xefe8cf),white=stock(0xfff7da),yellow=stock(0xffbe37)
const green=stock(0x16605e,.33),rail=stock(0x193c3c),dark=stock(0x142425)
const ochre=stock(0xb66527),wood=stock(0x82411d),deck=stock(0x9a7148,.74)
const teak=stock(0x603821),copper=stock(0x7d3631),orange=stock(0xff4a14)
const steel=stock(0x949a98,.34,.65),bronze=stock(0xbd8c49,.32,.51)
const rubber=stock(0x272425,.8),line=stock(0x4d4337,.84),hemp=stock(0xd4b179,.81)
const glass=stock(0x253f51,.095,.54,-1),canvas=stock(0xe2ceac,.83),tarp=stock(0x416f6d,.84)
const creamTrim=stock(0xe79939,.38)
const vector=p=>new T.Vector3(...p)
const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k)

// Bake fittings and posed crew into one indexed draw. Vertex finish stores
// roughness, metal and the flexible part of a pennant or crew member.
class Yard {
  positions=[]
  colors=[]
  finish=[]
  normals=[]
  indices=[]
  constructor(fine){this.fine=fine}
  add(g,mat,transform,flex=0){
    const start=this.positions.length/3
    const {position,normal,color}=g.attributes
    const p=new T.Vector3(),n=new T.Vector3()
    const normals=transform && new T.Matrix3().getNormalMatrix(transform)
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      n.fromBufferAttribute(normal,i)
      if(transform){
        p.applyMatrix4(transform)
        n.applyNormalMatrix(normals)
      }
      this.positions.push(p.x,p.y,p.z)
      this.normals.push(n.x,n.y,n.z)
      if(mat){
        this.colors.push(mat[0],mat[1],mat[2])
        this.finish.push(mat[3],mat[4],mat[5])
      }else{
        this.colors.push(color.getX(i),color.getY(i),color.getZ(i))
        this.finish.push(.77,0,flex)
      }
    }
    for(const i of g.index.array)this.indices.push(i+start)
  }
  box(mat,x,y,z,w,h,d,r=0){
    this.add(new T.BoxGeometry(w,h,d).rotateZ(r).translate(x,y,z),mat)
  }
  rod(mat,a,b,r,n=6,top=r,cap=false){
    const p=vector(a),q=vector(b)
    const axis=q.clone().sub(p)
    const g=new T.CylinderGeometry(top,r,axis.length(),this.fine?n:4,1,!cap)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize()))
    this.add(g.translate(...p.lerp(q,.5).toArray()),mat)
  }
  ring(mat,x,y,z,r,t,rotation=0,n=14){
    this.add(new T.TorusGeometry(r,t,6,n).rotateY(rotation).translate(x,y,z),mat)
  }
  patch(mat,a,b,c,d){
    const normal=vector(b).sub(vector(a)).cross(vector(d).sub(vector(a))).normalize()
    const start=this.positions.length/3
    for(const p of [a,b,c,d]){
      this.positions.push(...p)
      this.normals.push(normal.x,normal.y,normal.z)
      this.colors.push(mat[0],mat[1],mat[2])
      this.finish.push(mat[3],mat[4],mat[5])
    }
    this.indices.push(start,start+1,start+2,start,start+2,start+3)
  }
  geometry(){
    const g=new T.BufferGeometry()
    for(const [name,data] of [['position',this.positions],['normal',this.normals],['color',this.colors],['finish',this.finish]]){
      g.setAttribute(name,new T.Float32BufferAttribute(data,3))
    }
    g.setIndex(this.indices)
    return g
  }
}

function hull(yard){
  // Stations define the flare, rising sheer and narrowing forefoot.
  const sections=[[-7.1,1.26,1.57],[-6.88,1.71,1.53],[-6.41,2.01,1.48],[-5.5,2.212,1.44],
    [-3.4,2.331,1.4],[-.45,2.376,1.43],[1.76,2.308,1.52],[3.81,2.022,1.68],
    [5.14,1.561,1.87],[6.34,.941,2.09],[7.19,.361,2.291],[7.71,.037,2.42]]
  const point=([x,w,h],s,y,d)=>[x,y*h,w*s*d]
  const profile=[[-.55,.491],[.047,.84,copper],[.176,.903,dark],[.224,.923,ivory],[.817,1,green],
    [.859,1.015,yellow],[.926,1.024,green],[.968,1.024,ivory],[1,1,teak],[1,.928,ochre],[.69,.903,rail]]
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1],b=sections[i]
    const cabinFloor=([x,w,h],s)=>[x,1.041+Math.max(0,x-1.76)*.116,w*s*.928]
    yard.patch(deck,cabinFloor(a,-1),cabinFloor(a,1),cabinFloor(b,1),cabinFloor(b,-1))
    for(const s of sides){
      for(let j=1;j<profile.length;j++){
        const [y,d]=profile[j-1],[h,v,paint]=profile[j]
        yard.patch(paint,point(a,s,y,d),point(b,s,y,d),point(b,s,h,v),point(a,s,h,v))
      }
      const railPt=(section,h)=>[section[0],section[2]+h,s*section[1]*.964]
      const height=i>6 ? .615 : .431
      yard.rod(ivory,railPt(a,0),railPt(a,height),.032)
      yard.rod(ivory,railPt(a,i===7 ? .431 : height),railPt(b,height),.034)
      if(yard.fine){
        yard.rod(steel,railPt(a,.214),railPt(b,.214),.016,5)
        yard.rod(rubber,point(a,s,.785,1.008),point(b,s,.785,1.008),.045,7)
        if(i<10){
          const p=point(a,s,.671,.994),q=point(b,s,.671,.994)
          yard.rod(dark,mix(p,q,.27),mix(p,q,.52),.046,7)
        }
      }
    }
  }
  for(const a of [sections[0],sections.at(-1)]){
    for(let j=1;j<profile.length-1;j++){
      const [y,d]=profile[j-1],[h,v,paint]=profile[j]
      if(y===h)continue // A horizontal cap rail has no end face.
      yard.patch(paint,point(a,-1,y,d),point(a,1,y,d),point(a,1,h,v),point(a,-1,h,v))
    }
  }
  yard.box(green,-7.031,1.211,0,.151,.597,2.47)
  yard.rod(ochre,[7.19,-.36,0],[7.79,2.538,0],.081,7)
  if(!yard.fine)return
  for(let i=-8;i<=8;i++)yard.box(teak,-2.313,1.042,i*.211,8.15,.006,.014)
  for(const s of sides){
    // Recycled tyres lashed to the gunwale with two independent strops.
    for(const [x,z] of [[-5.19,2.281],[-2.11,2.407],[.86,2.439],[3.05,2.235]]){
      yard.ring(rubber,x,.782,s*z,.347,.116,x>2?s*.164:0,16)
      for(const k of sides){
        yard.rod(hemp,[x+k*.14,1.07,s*z],[x+k*.19,1.575,s*(z-.123)],.023)
      }
    }
    for(const x of [-5.75,-2.65,1.45,4.638]){
      const z=s*(x>3?1.61:2.027),h=x>3?1.74:1.421
      yard.rod(bronze,[x,h-.27,z],[x,h+.06,z],.061)
      yard.rod(steel,[x-.157,h+.047,z],[x+.157,h+.047,z],.041)
    }
    for(let j=0;j<3;j++){
      const x=-6.17+j*.45,y=.87-j*.164,z=s*(2.223+.102*j)
      yard.rod(orange,[x,y-.199,z],[x,y+.16,z],.138,10,.15)
      yard.rod(white,[x,y+.16,z],[x,y+.28,z],.15,10,.056)
      yard.rod(hemp,[x,y+.264,z],[-5.489,1.823,s*2.11],.016)
    }
  }
}

function wheelhouse(b){
  b.box(ivory,1.463,1.82,0,4.18,1.491,3.04)
  b.box(ochre,1.441,2.544,0,4.42,.119,3.27)
  b.box(creamTrim,1.32,2.782,0,3.714,.459,2.864)
  b.box(ivory,1.34,3.943,0,4.276,.214,3.39)
  b.box(green,1.34,4.064,0,4.309,.056,3.421)
  // Wheelhouse windows rake forward. The mullions follow the same lean.
  for(const s of sides){
    const window=(k,y)=>[k*(1.848+.165*y)+1.321,2.996+y*.876,s*(1.414+.05*y)]
    b.patch(glass,window(-1,0),window(1,0),window(1,1),window(-1,1))
    const face=(k,y)=>[s*(1.848+.165*y)+1.321,2.996+y*.876,k*(1.414+.05*y)]
    b.patch(glass,face(-1,0),face(1,0),face(1,1),face(-1,1))
    for(const k of [-1,-.5,0,.5,1])b.rod(ivory,window(k,0),window(k,1),.064)
    for(const k of [-.33,.33])b.rod(ivory,face(k,0),face(k,1),.056)
    if(!b.fine)continue
    b.box(wood,1.39,3.822,s*1.49,4.104,.072,.114)
    b.box(wood,1.32,2.998,s*1.431,3.847,.083,.078)
    for(const x of [.014,1.21,2.491]){
      const z=s*1.542
      b.rod(glass,[x,2.113,z-.03*s],[x,2.113,z+.06*s],.207,14,.207,true)
      b.ring(bronze,x,2.113,z+.061*s,.214,.034)
    }
    // Lifebuoys and their grab lines are hung on both sides of the bridge.
    b.ring(orange,2.59,2.742,s*1.669,.365,.089,0,22)
    b.ring(hemp,2.59,2.742,s*1.669,.484,.017,0,22)
    for(let j=0;j<4;j++){
      const p=t=>[2.59+.364*Math.cos(t),2.742+.364*Math.sin(t),s*1.669]
      b.rod(ivory,p(j*pi/2-.167),p(j*pi/2+.167),.099,9)
    }
    b.box(s<0?orange:green,2.89,4.19,s*1.541,.294,.208,.211)
    b.box(steel,2.89,4.31,s*1.54,.311,.047,.238)
    for(const x of [-.241,1.461,2.718]){
      b.rod(steel,[x,4.09,s*1.31],[x,4.37,s*1.31],.03)
    }
    b.rod(steel,[-.241,4.37,s*1.31],[2.718,4.37,s*1.31],.03)
  }
  b.box(teak,-.646,1.824,0,.064,1.439,.851)
  b.box(ochre,-.688,1.801,0,.046,1.326,.733)
  b.box(glass,-.716,2.074,0,.027,.612,.554)
  b.rod(creamTrim,[-.42,3.982,-.956],[-.716,5.218,-.956],.241,10,.213)
  b.rod(rail,[-.716,5.218,-.956],[-.765,5.571,-.956],.23,10,.241,true)
  b.rod(white,[1.178,4.111,.262],[1.178,4.63,.262],.366,12,.369,true)
  b.rod(steel,[1.178,4.62,.262],[1.178,4.847,.262],.044)
  b.box(white,1.178,4.875,.262,1.424,.146,.164)
  b.rod(steel,[2.445,4.077,-.427],[2.36,6.286,-.427],.031,5)
  if(b.fine){
    for(const s of sides){
      const center=[.415,4.385,.819*s]
      b.rod(steel,[.415,4.385,.79*s],[.415,4.385,1.054*s],.191,12,.199,true)
      b.rod(white,center,[.415,4.385,1.072*s],.139,12,.161,true)
      b.rod(steel,[.415,4.077,.819*s],center,.054)
    }
    b.box(wood,-.077,4.167,0,.42,.158,.68)
    b.rod(steel,[2.914,4.17,.46],[3.757,4.223,.46],.065,10,.174,true)
  }
}

// Narrow painted strokes stay legible without loading a font or texture.
function nameplate(b){
  const letters={
    G:'4546361605011030414323',U:'060110304146',L:'060040',
    6:'4536160501103041433303',3:'0646233343413000'
  }
  function label(point){
    const text='GULL 63'
    for(let i=0;i<text.length;i++){
      const path=letters[text[i]]
      if(!path)continue
      const at=j=>point((i-3)*.307+(Number(path[j])-2)*.044,2.791+(Number(path[j+1])-3)*.043)
      for(let j=2;j<path.length;j+=2)b.rod(white,at(j-2),at(j),.019,5)
    }
  }
  for(const s of sides){
    b.box(rail,.632,2.791,s*1.447,2.379,.362,.058)
    label((u,y)=>[.632+s*u,y,s*1.482])
  }
  b.box(rail,3.19,2.791,0,.064,.371,2.471)
  label((u,y)=>[3.224,y,-u])
}

function rigging(b){
  // The stepped mast supports two working derricks on a common topping
  // lift. A short steadying sail aft keeps the cutter head to wind.
  const mast=[-1.567,9.304,0],foot=[-1.243,1.035,0]
  b.rod(ochre,foot,mast,.161,9,.084)
  b.rod(ivory,[-1.51,7.774,0],mast,.116,9,.095)
  b.rod(steel,[-1.497,7.482,-1.628],[-1.497,7.482,1.628],.065)
  b.rod(rail,[-1.412,5.121,-1.461],[-1.412,5.121,1.461],.076)
  b.rod(line,mast,[7.69,2.471,0],.023)
  b.rod(line,mast,[-7.088,1.621,0],.021)
  b.rod(wood,[-1.37,3.208,0],[-5.446,3.284,-.115],.062)
  const tack=[-1.497,3.327,0],clew=[-5.326,3.442,-.116],peak=[-1.661,8.926,0]
  const sail=(u,v)=>{
    const p=mix(mix(tack,clew,u),peak,v)
    p[2]-=.533*Math.sin(pi*u)*(1-v)*(.85+.15*Math.sin(v*pi))
    return p
  }
  for(let j=0;j<8;j++)for(let i=0;i<6;i++){
    const a=i/6,c=(i+1)/6,l=j/8,h=Math.min(.999,(j+1)/8)
    b.patch(j===5?ochre:j===6?green:canvas,sail(a,l),sail(c,l),sail(c,h),sail(a,h))
    if(b.fine && j>0)b.rod(hemp,sail(a,l),sail(c,l),.011,4)
  }
  b.rod(hemp,clew,peak,.031)
  b.rod(hemp,clew,[-6.61,1.54,0],.024)
  const pennant=stock(0xeb3f19,.76,0,1)
  for(let i=0;i<7;i++){
    const tip=(k,t)=>[-1.56-.231*k,9.251-.026*k-t*(.564-.052*k),.052*Math.sin(k)]
    b.patch(pennant,tip(i,0),tip(i,1),tip(i+1,1),tip(i+1,0))
  }
  for(const s of sides){
    const end=[-5.965,5.644,s*2.446]
    const p=[-1.288,2.463,s*.616]
    b.rod(steel,[-1.291,2.463,0],p,.128)
    b.rod(yellow,p,end,.098,7,.067)
    b.rod(line,end,[-1.526,8.216,s*.067],.031)
    b.rod(line,end,[-6.12,1.651,s*2],.026)
    b.rod(line,[-1.501,7.465,s*1.541],mast,.021)
    b.rod(line,[-1.501,7.465,s*1.541],[2.14,1.512,s*2.192],.027)
    b.rod(line,[-1.501,7.465,s*1.541],[-2.669,1.445,s*2.204],.021)
    b.rod(steel,[-1.495,7.466,s*1.462],[-1.495,7.801,s*1.462],.049)
    b.rod(s===1?green:orange,[-1.495,7.676,s*1.462],[-1.495,7.813,s*1.462],.098)
    if(!b.fine)continue
    // Blocks, hanging lines and the paired return wires for the sheaves.
    b.rod(line,end,[-1.419,5.167,s*1.42],.019)
    b.rod(line,[-5.956,5.498,s*2.443],[-1.509,8.077,s*.071],.015)
    b.rod(hemp,end,[-5.96,4.576,s*2.445],.017)
    b.rod(hemp,[-5.804,5.449,s*2.39],[-5.859,4.602,s*2.421],.017)
    for(const [x,y,z] of [end,[-5.91,4.568,s*2.435]]){
      b.rod(steel,[x,y,z-.061],[x,y,z+.061],.142,9,.142,true)
      b.ring(bronze,x,y,z+.062*s,.127,.024)
    }
    b.rod(hemp,[-5.91,4.568,s*2.435],[-5.541,2.163,s*1.152],.017)
    for(let i=1;i<8;i++){
      const z=s*.052
      const x=-1.245-.022*(i+.5)
      b.rod(steel,[x,1.618+i*.42,z],[x,1.618+i*.42,z+s*.241],.017)
    }
  }
}

function outfitting(b){
  // Split trawl drum with fluorescent floats threaded onto the headrope.
  const drum=(x,y,z)=>[-5.334+x,1.982+y,z]
  b.rod(tarp,drum(0,0,-1.182),drum(0,0,1.182),.547,14)
  for(const s of sides){
    b.box(rail,-5.334,1.558,s*1.244,.651,1.038,.184)
    b.rod(ochre,drum(0,0,s*1.093),drum(0,0,s*1.151),.662,14,.661,true)
    b.rod(steel,drum(0,0,s*1.02),drum(0,0,s*1.475),.177,10,.167,true)
  }
  if(!b.fine)return
  for(let j=0;j<13;j++){
    const z=-1.017+j*.169
    const angle=j*.276+.61
    const x=.603*Math.cos(angle),y=.594*Math.sin(angle)
    b.ring(j%3===0?rail:tarp,-5.334,1.982,z,.547,.047,0,12)
    b.rod(j%2?orange:yellow,drum(x,y,z-.069),drum(x,y,z+.069),.111,8,.111,true)
  }
  for(let i=0;i<12;i++){
    const a=pi*i/6
    const p=z=>drum(.581*Math.cos(a+.136*z),.581*Math.sin(a+.136*z),z)
    b.rod(rail,p(-1.078),p(1.078),.018,5)
  }
  // Stack of open fish totes, bait barrels, cleated working platform.
  for(let i=0;i<4;i++){
    const mat=[green,orange,yellow,green][i]
    const x=-3.147,z=i%2?-.617:-1.514,y=i>1?1.562:1.088
    b.box(mat,x,y+.19,z,1.146,.422,.835)
    b.box(dark,x,y+.406,z,1.061,.024,.745)
    for(const s of sides){
      b.box(mat,x,y+.411,z+s*.408,1.168,.082,.065)
      b.box(mat,x+s*.557,y+.411,z,.069,.082,.83)
      for(let k=-2;k<=2;k++)b.box(mat,x+k*.228,y+.214,z+s*.414,.06,.296,.041)
    }
  }
  for(let i=0;i<2;i++){
    const x=4.367+i*.683,z=-.703+i*.184
    b.rod(i===0?green:orange,[x,1.274,z],[x,2.236,z],.315,10,.317,true)
    for(const h of [1.687,2.104])b.rod(steel,[x,h,z],[x,h+.04,z],.336,10)
  }
}

function deckhand(b,id,x,y,z,yaw,lean){
  const p=person(id)
  p.userData.animate(0)
  p.position.set(x,y,z)
  p.rotation.y=yaw
  const part=name=>p.getObjectByName(name)
  part('chest').rotation.x=-lean
  part('head').rotation.x=lean*.27
  for(const s of sides){
    part('arm'+s).rotation.set(.219+s*.086,0,s*.19)
    part('fore'+s).rotation.set(.571+lean,0,-s*.339)
  }
  p.updateMatrixWorld()
  const flex=id===1?2:3
  p.traverseVisible(child=>{
    if(child.isMesh)b.add(child.geometry,null,child.matrixWorld,flex)
  })
  // Oilskin bib, reflective belt and matching watch cap, transformed by the
  // posed bones before baking so they follow the same roll as the crew.
  const oilskin=stock(id===1?0xff6b15:0xf7bf26,.47,0,flex)
  const belt=stock(0xede3ba,.28,.29,flex)
  const chest=part('chest').matrixWorld
  const vest=(y,h,r,mat)=>b.add(new T.CylinderGeometry(r,r*.94,h,10).scale(1,.99,.804).translate(0,y,-.004),mat,chest)
  vest(.287,.44,.255,oilskin)
  vest(.154,.061,.259,belt)
  b.add(new T.SphereGeometry(.146,10,6).scale(1,.91,1.033).translate(0,.238,0),oilskin,part('head').matrixWorld)
}

function vessel(fine){
  const b=new Yard(fine)
  hull(b)
  wheelhouse(b)
  rigging(b)
  outfitting(b)
  if(fine){
    nameplate(b)
    deckhand(b,1,-4.096,1.041,-.818,1.93,.329)
    deckhand(b,3,4.324,1.337,.383,-.386,.038)
  }
  return b.geometry()
}

function materials(clock,fine){
  const Surface=fine?T.MeshStandardMaterial:T.MeshLambertMaterial
  const m=new Surface({vertexColors:true,side:T.DoubleSide})
  m.name='Gull 63 • enamel and weathered fittings'
  m.shadowSide=T.BackSide
  m.onBeforeCompile=shader=>{
    shader.uniforms.harborTime=clock
    shader.uniforms.wharfNight=night
    const header='varying vec3 vStock; varying vec3 vTimber;\n'
    shader.vertexShader=header+'attribute vec3 finish; uniform float harborTime;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vStock=finish;
        vTimber=position;
        if (finish.z>.5 && finish.z<1.5) {
          float wind=position.x*5.9+harborTime*6.;
          transformed.z+=.153*sin(wind)*smoothstep(1.55,2.93,-position.x);
          transformed.y+=.037*cos(wind);
        }
        if(finish.z>1.5) {
          float roll=sin(harborTime*1.36+finish.z*2.);
          float lift=smoothstep(1.34,2.88,position.y);
          transformed.x+=lift*roll*.113;
          transformed.z+=lift*.065*cos(harborTime*1.83);
        }
      `)
    shader.fragmentShader=header+'uniform float wharfNight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(wharfNight>0.){
          vec3 cabinPoint=vTimber-vec3(1.32,3.,0.);
          if(vStock.z<-.5){
            // Dark brass instruments against the bright pilothouse ceiling.
            float upper=smoothstep(.08,.81,cabinPoint.y);
            float span=fract(cabinPoint.x+.74*cabinPoint.z);
            float silhouette=smoothstep(.15,.34,span)*(1.-smoothstep(.6,.88,span));
            float pane=.23+upper+.14*sin(cabinPoint.x*4.91);
            pane*=1.-.82*silhouette*(1.-upper);
            outgoingLight+=vec3(1.62,.81,.297)*wharfNight*pane;
          }else{
            vec3 spill=abs(cabinPoint)-vec3(1.8,0.,1.41);
            float edge=length(max(vec3(spill.x,spill.y-.36,spill.z),vec3(0.)));
            float deckLamp=.47/(1.+edge*edge)*(1.-smoothstep(.63,2.59,spill.y));
            outgoingLight+=vec3(1.,.48,.15)*wharfNight*deckLamp*diffuseColor.rgb;
          }
        }
        #include <opaque_fragment>
      `)
    if(!fine)return
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 q=vTimber;
        vec3 s=fract(floor(q*51.)*vec3(.1031,.103,.0973));
        s+=dot(s,s.yzx+33.33);
        float fleck=fract((s.x+s.y)*s.z)-.5;
        float waterline=1.-smoothstep(.08,.72,q.y+fleck*.168);
        float drip=sin(q.x*29.+sin(q.y*1.91))+sin(q.x*56.);
        float streak=smoothstep(1.34,1.96,drip)*(1.-smoothstep(.71,1.55,q.y));
        diffuseColor.rgb*=1.+.108*fleck-.39*waterline;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.086,.031),streak*.19);
      `).replace('#include <roughnessmap_fragment>','float roughnessFactor=vStock.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=vStock.y;')
  }
  return m
}

class Cutter extends T.LOD {
  update(camera){
    const [near,far]=this.levels
    if(camera.name==='Water reflection'){
      // A rippled reflection resolves the rig and hull but not the fittings.
      near.object.visible=false
      far.object.visible=true
      return
    }
    // Restore the previous main view's hysteresis before measuring distance.
    far.object.visible=this.getCurrentLevel()===1
    super.update(camera)
  }
}

export function fishingCutter(clock){
  const ship=new Cutter()
  ship.name='Gull 63'
  const close=new T.Mesh(vessel(true),materials(clock,true))
  close.name='Fishing cutter and crew'
  close.castShadow=close.receiveShadow=true
  ship.addLevel(close,0)
  const far=new T.Mesh(vessel(false),materials(clock,false))
  far.name='Distant fishing cutter'
  far.visible=false
  ship.addLevel(far,95,.09)
  return ship
}
