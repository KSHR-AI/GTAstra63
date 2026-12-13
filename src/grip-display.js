import {mark,tolerance} from './cable-grip.js'
import './grip-display.css'

export function gripHints(label,pad,action,bell,service,cue){
  return [[pad?'RT':label('KeyW'),'Grip'],[pad?'LT':label('KeyS'),'Brake'],
    [bell,'Bell'],[action,'Hand back'],[pad?'X':label('KeyC'),'Camera'],[service,cue]]
}

export function gripPrompt(tram,time,label,pad){
  const g=tram.grip
  const {result,distance:d,prediction:x,red,held}=g
  const key=(code,button)=>'<kbd>'+(pad?button:label(code))+'</kbd>'
  const grip=key('KeyW','RT'),brake=key('KeyS','LT'),bell=key('Space','A')
  const echo=time-g.bellAt<1.2?g.echo:''
  function card(title,detail,meter=''){
    return '<span class="grip"><b>'+title+'</b>'+meter+'<span>'+detail+'</span></span>'
  }
  if(tram.stopped){
    if(!result)return card('Hyde · Grip',echo||grip+' Hold to pull away')
    const {success,dock,error}=result
    const cm=Math.round(Math.abs(error)*100)
    const grade=success?(cm<=15?'Bullseye':'Clean stop') : dock?'Missed bell':'Late brake'
    const detail=success?(result.boarded?'Rider aboard':'“Nice stop!”')+' · ×'+g.streak:
      dock?'Ring at 24–11 m':'Brake earlier'
    const offset=cm?' · '+cm+' cm '+(error>0?'short':'long'):' · Dead center'
    return card(grade+offset,echo||(tram.dwell<1.6?grip+' Next run':detail))
  }
  if(held){
    const line=Math.abs(d-mark)<=tolerance?'Red · on mark':'Red · holding'
    return card(red?line:'Track occupied',echo||bell+' Try a double ring')
  }
  if(!tram.velocity){
    const title=d<12?(d-mark).toFixed(1)+' m short':'Cable loose'
    return card(title,grip+' Pull · auto in '+Math.ceil(5-g.idle)+' s')
  }
  if(d>25&&!red)return card('Hyde · '+Math.ceil(d)+' m',echo||
    (g.braking?'Braking':g.input>0?'On cable':'Coasting')+' · Ring at 24–11 m')
  if(!red&&!g.called&&d>=11)return card('Platform · '+Math.ceil(d)+' m',
    d<=24?bell+' Ring now':bell+' Ring at 24 m')
  const cue=red?'Signal':g.called?'Bell heard':'No bell'
  const needle=Math.max(0,Math.min(100,Math.round(50-x*12)))
  const meter='<span class="notch"><u style="left:'+needle+'%"></u></span>'
  const detail=x>tolerance?(g.braking?'Ease off':brake+' in '+x.toFixed(1)+' m'):
    x< -tolerance?brake+' Late':g.braking?'Hold brake':brake+' Brake now'
  return card(cue+' · '+d.toFixed(1)+' m',detail,meter)
}
