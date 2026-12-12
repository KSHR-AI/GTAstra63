import { createDrive } from './replay.js'

// Keep the original downhill drive and the turn back toward Hyde on the pier.
// Continue with ordinary 60 Hz key changes, including one-tick door presses.
const cues = [
  // Walk up the centre of the pier, then angle toward the wagon's driver door.
  [3224], [3270, 'KeyA'], [3297, 'KeyW'], [4108, 'KeyW', 'KeyD'], [4177, 'KeyW'],
  [4255], [4280, 'KeyE'], [4281],

  // Look both ways before pulling into the uphill lane as the lights change.
  [4410, 'KeyZ'], [4438, 'KeyX'], [4494, 'KeyZ'], [4522],
  [4624, 'KeyW'], [4663, 'KeyW', 'KeyA'], [4679, 'KeyW'], [4711, 'KeyW', 'KeyD'], [4728, 'KeyW'],

  // Ease off twice on the climb and let the grade slow the car near the crest.
  [5024], [5032, 'KeyW'], [5274], [5281, 'KeyW'], [5487],

  // Steer into the west curb, straighten up, brake and step out.
  [5566, 'KeyD'], [5582], [5632, 'KeyA'], [5648],
  // Feather the foot brake before the final stop.
  [5670, 'Space'], [5676], [5691, 'Space'], [5797, 'KeyE'], [5798],

  // Walk around the wagon and return to the starting view down Hyde.
  [5928, 'KeyX'], [5971], [6030, 'KeyS', 'KeyA'], [6063],
  [6098, 'KeyA'], [6134, 'KeyA', 'KeyX'], [6177], [6240, 'KeyA'], [6288],
  // Pass the hydrant and signal before turning so the camera clears both.
  [6340, 'KeyA', 'KeyX'], [6383], [6440, 'KeyA'], [6603],
  [6620, 'KeyA', 'KeyX'], [6663], [6690, 'KeyA'], [6749],
  [6810, 'KeyA', 'KeyX'], [6853, 'KeyA'], [6921], [6950, 'KeyX'], [6992], [7010, 'KeyW'], [7031]
]

export function createWharfDrive() {
  const downhill = createDrive()
  let index = 0
  return (step, keys, interact) => {
    if (step < cues[0][0]) return downhill(step, keys, interact)
    while (index + 1 < cues.length && step >= cues[index+1][0]) index++
    const cue = cues[index]
    keys.clear()
    for (let i=1; i<cue.length; i++) keys.add(cue[i])
    if (step === cue[0] && keys.has('KeyE')) interact()
  }
}
