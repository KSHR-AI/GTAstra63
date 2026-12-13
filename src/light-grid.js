// One texel per metre at level zero. Keep the original northwest origin
// and extend the south edge past Reservoir Avenue with a 20 m guard band.
export const width=640, depth=832, offset=320
export const lightUV=`
vec2 lightGridUV(vec2 point){
  return (vec2(${offset}.)+point)/vec2(${width}.,${depth}.);
}
`
