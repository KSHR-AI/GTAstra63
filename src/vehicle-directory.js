const models=['Alta Coupe','Pacific Sedan','Marina Estate','Cabrillo Roadster']
export const vehicleName=car=>models[car.variant]

// A marker refers to a car, not to its original parking bay. Cars change
// position only while occupied, at which point they leave the directory.
export function parkingSpots(cars,recent,ride){
  // New curb spaces follow the original Wharf estate in both rosters.
  const estate=cars.length>113 ? 113 : 59
  const sedan=cars.findIndex(c=>!c.auto && c.variant===1)
  const roadster=cars.findIndex(c=>!c.auto && c.variant===3)
  const slots=new Set([...recent,0,estate,sedan,roadster])
  const places=[]
  for(const id of slots){
    const car=cars[id]
    if(!car||car===ride||car.auto)continue
    const {x,z}=car.p
    places.push({name:vehicleName(car),id,x,z,walk:true,
      plate:car.obj.userData.plate,color:car.color,variant:car.variant})
  }
  return places
}

// Park the last vehicle at the head of the list. Keep one entry per
// registration, even if the same car is picked up again after a train ride.
export function park(recent,id){
  return [id,...recent.filter(v=>v!==id)]
}
