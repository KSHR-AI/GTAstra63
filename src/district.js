import {parkedZ,strolls} from './traffic.js'

const colors=[0xf2aa24,0x356893,0xe9e9dd,0x8d3038,0x294642,0x19202e]

// Keep IDs stable for saved vehicles and deterministic replay comparisons.
export function seedDistrict({stress=false,touring=false,addCar,pedestrian,trafficSeed=630}){
  addCar(1.1,71.7,0,0,0xf0a222)
  for(let lane=0;lane<(stress?2:1);lane++)for(let i=0;i<9;i++){
   const x=i*60-240, offset=lane*38
   for(const s of [-1,1]){
   addCar(x+s*6.6,parkedZ((i*73+240+offset)%480-210+s*5),s>0?0:Math.PI,i%2,colors[(i+2)%6])
   // The southbound Hyde lane belongs to the cable car.
   addCar(x===0&&s===-1 ? 56.6 : x+s*3.4,(i*127+325+offset+s*84)%520-260,s>0?0:Math.PI,i%3,colors[i%6],6+i%4)
   addCar((i*151+275+offset+s*94)%500-250,x+s*3.2,s*Math.PI/2,(i+1)%3,colors[(i+1)%6],7+i%3)
   for(let j=0;j<4;j++) pedestrian(x+s*10.7,j*125-160+offset+i*9,s)
   }
  }
  // Append new spots after the original district so old saves keep their car IDs.
  addCar(-6.56,45,Math.PI,2,0x5b6674)
  addCar(-6.57,37,Math.PI,1,0xc5c1b3)
  addCar(6.55,23,0,0,0x304858)
  addCar(6.59,-30,0,1,0x681a26)
  // Keep the estate at the end of the roster, including denser test runs.
  addCar(-6.6,-279,Math.PI,2,0x245552)
  pedestrian(-13.8,49.2,1,true)
  pedestrian(17.6,49.7,-1,true)
  pedestrian(23.5,48.9,-1,true)
  pedestrian(10.9,35,1)
  pedestrian(-11,28,-1)
  pedestrian(-11,44,1)
  if(!touring)for(const {x,z,dir,alongX,route} of strolls(trafficSeed))pedestrian(x,z,dir,alongX,route)
}
