import {cityHour,cycleMix} from './city-time.js'

export const roomClock={cityHour,cycleMix}

// Called only for night lighting. Count the small hours past 24 so a
// late departure or a closing shift can straddle midnight uninterrupted.
export const roomHours=`
  uniform float cityHour,cycleMix;
  float roomPower(float original,float roomKey,float address,bool office){
    if(cycleMix<=0.)return original;
    float h=cityHour<12.?cityHour+24.:cityHour;
    float arrival=fract(roomKey*5.31+address*2.57);
    float routine=fract(roomKey*9.17+address*.71);
    float tenant=fract(roomKey*2.43+address*3.19);
    float start,stop,wake;
    if(office){
      // The address here identifies a floor. Most desks empty around
      // the same time, with late shifts on a few floors.
      start=16.;
      stop=17.35+3.9*address+2.45*routine+2.1*smoothstep(.82,.94,arrival);
      wake=29.1+2.2*address+1.9*arrival;
    }else{
      start=16.7+4.1*arrival;
      stop=20.85+4.9*routine+.81*address;
      wake=28.25+3.9*fract(arrival+.57*routine);
    }
    float evening=smoothstep(start,start+.22,h)*(1.-smoothstep(stop,stop+.18,h));
    // A few reading lamps dim before bed. The first kitchens light up
    // well before the morning shift starts downtown.
    if(!office)evening*=1.-.61*smoothstep(.46,.6,tenant)*smoothstep(stop-.85,stop-.61,h);
    float morning=smoothstep(wake,wake+.24,h)*(1.-smoothstep(32.,33.,h));
    float occupied=1.-smoothstep(.62,.73,tenant);
    // Leave scattered hallway and security lights visible overnight.
    float standby=(office?.65:.45)*(1.-smoothstep(.06,.14,tenant));
    // A cleaning crew works its way along a floor. At home a short
    // visit to the kitchen lights just one room.
    float visit=office ? 23.7+4.4*address+.58*arrival : 24.1+4.4*arrival;
    float leave=visit+(office?1.1:.42);
    float late=smoothstep(.78,.86,tenant)*smoothstep(visit,visit+.19,h)*(1.-smoothstep(leave,leave+.21,h));
    float power=max(occupied*max(evening,morning),max(standby,late));
    return mix(original,power,cycleMix);
  }
`
