import {height} from './street-surface.js'

// Aim just inside the platform, before the automatic stop. Even the
// earliest accepted stop leaves both steps inside boarding range.
export const mark=1.1, tolerance=.6
const aligned=error=>Math.abs(error)<=tolerance

// One shift lives only while the player holds the grip. Service still
// owns signals, yielding, station order and dwell.
export function takeGrip(tram){
  let lastBell=-Infinity,braked=false,leg=tram.next
  const g={
    input:0,idle:0,distance:Infinity,prediction:Infinity,red:false,held:false,
    called:false,streak:0,bellAt:-Infinity,ring,drive,land
  }
  function ring(time){
    if(time-lastBell<.19)return
    const interval=time-lastBell
    g.bellAt=lastBell=time
    if(!tram.stopped&&!g.red&&g.distance<=24&&g.distance>=11){
      g.called=true
      g.echo='Bell heard'
    }else if(interval<=.8){
      g.echo=(interval<=.52?'Clean double':'Wide double')+' · '+Math.round(interval*1000)+' ms'
    }else g.echo='Ding!'
  }
  function drive(dt,station,signal,room,speed,limit){
    if(leg!==tram.next){
      leg=tram.next
      braked=g.called=false
      g.result=null
      g.idle=0
    }
    g.red=signal<station&&signal===room
    g.distance=g.red?signal:station
    g.held=room<station&&(room<.01||g.red&&!speed&&room<=mark+tolerance)
    // Releasing the cable lets the coach roll. Downhill runs carry
    // farther under the same brake. Never exceed the line's safe speed.
    const {p,direction}=tram
    const grade=height(p.x,p.z+direction)-height(p.x,p.z)
    const brake=1.84+grade*.72
    const stopping=Math.max(0,speed*speed/(2*brake)-speed*dt*.5)
    g.prediction=g.distance-mark-stopping
    g.braking=g.input<0
    if(g.braking&&speed>0&&station<12)braked=true
    const rate=g.braking?-brake:g.input>0?1.05:-.14-grade*.78
    const velocity=g.held&&!speed?0:Math.min(limit,Math.max(0,speed+rate*dt))
    // Never strand a learner (including a disconnected pad) across Hyde.
    g.idle=velocity<.1&&!g.held?g.idle+dt:0
    if(g.idle>5){
      tram.grip=null
      return limit
    }
    return velocity
  }
  function land(remaining,clear){
    const error=remaining-mark
    const manual=clear&&braked&&g.braking&&error<=tolerance
    if(!manual&&remaining>1e-6)return false
    const dock=manual&&aligned(error)
    const success=dock&&g.called
    g.streak=success?g.streak+1:0
    g.result={error,dock,success}
    return manual
  }
  return g
}
