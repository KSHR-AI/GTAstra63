const $=s=>document.querySelector(s)
const ctx=$('#map').getContext('2d')
let driving,previous
export function hud(p,yaw,ride,speed,ammo,reload,aim,near,cars,parks){
 if(driving!==!!ride){
 driving=!!ride
 const hints=ride?['WASD Drive','Space Brake','E Exit']:['WASD Move','Shift Sprint','Space Jump','RMB Look','LMB Fire']
 $('footer').innerHTML=hints.map(h=>'<span><kbd>'+h.replace(' ','</kbd>')+'</span>').join('')
 $('#status svg').style.display=ride?'none':'block'
 $('#unit').textContent=ride?'MPH':'/ ∞'
 }
 $('#ammo').textContent=ride?Math.round(Math.abs(speed)*2.237):reload?'···':ammo
 $('#cross').style.display=aim?'block':'none'
 const prompt=ride?'':reload?'Reloading':near?'<kbd>E</kbd> Steal car':''
 if(previous!==prompt){$('#prompt').innerHTML=prompt;previous=prompt}
 $('#location').textContent=p.z<-300?'Hyde Street Pier':p.z<-205?'Fisherman’s Wharf':p.x>125?'Financial District':p.x<-105?'Pacific Heights':p.z>125?'Nob Hill':'Russian Hill'
 const c=ctx;c.resetTransform();c.fillStyle='#517886';c.fillRect(0,0,360,360)
 c.translate(180,180);c.rotate(-yaw);c.scale(2,2);c.translate(-p.x,-p.z)
 c.fillStyle='#e6e4dc';c.fillRect(-300,-300,600,600);c.fillRect(-8,-370,16,70)
 for(let x=-270;x<=270;x+=60)for(let z=-270;z<=270;z+=60){
 c.fillStyle=parks.has(x+','+z)?'#769679':'#384450'
 c.fillRect(x-25,z-25,50,50)
 c.fillStyle='#ffffff18';c.fillRect(x-23,z-23,46,46)
 }
 c.fillStyle='#fac258';c.fillRect(-300,56,600,8)
 for(const car of cars){
 if(car===ride)continue
 c.fillStyle='#253340';c.beginPath();c.arc(car.p.x,car.p.z,1.7,0,7);c.fill()
 }
 c.resetTransform();c.translate(180,180)
 c.fillStyle='#40e9fc';c.strokeStyle='#112131';c.lineWidth=5
 c.beginPath();c.moveTo(0,-24);c.lineTo(17,16);c.lineTo(0,10);c.lineTo(-17,16);c.closePath();c.stroke();c.fill()
 c.fillStyle='#101a24';c.beginPath();const x=-151*Math.sin(yaw),y=-151*Math.cos(yaw)
 c.arc(x,y,21,0,7);c.fill();c.fillStyle='white';c.font='bold 26px Arial';c.fillText('N',x-9,y+9)
}
