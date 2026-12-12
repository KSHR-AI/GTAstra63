// Zero-based input changes at 60 Hz. The player, traffic and follow camera
// run normally, with no position, heading or speed corrections during the trip.
export const cornerSpawn = { x:11.75, z:91.7, yaw:0, pitch:.145 }

const cues = [
  // Start on the east sidewalk. Step off the curb, then look uphill as traffic passes.
  [0], [48, 'KeyW'], [214], [254, 'KeyZ'], [297], [331, 'KeyW'], [396], [432, 'KeyZ'], [475],
  [608, 'KeyX'], [651], [712, 'KeyW'], [780], [784, 'KeyX'], [827], [842, 'KeyW'], [879],

  // Walk around all four sides while looking at the coupe. Approach the driver door.
  [936, 'KeyD', 'KeyZ'], [979], [1072, 'KeyD'], [1108], [1170, 'KeyD', 'KeyZ'], [1213],
  [1320, 'KeyD', 'KeyZ'], [1363], [1430, 'KeyD'], [1466], [1530, 'KeyD', 'KeyZ'], [1573],
  [1640, 'KeyA'], [1667], [1700, 'KeyW'], [1736], [1770, 'KeyX'], [1800], [1890, 'KeyE'], [1891],

  // Check the crossing, then roll downhill on green. Alternate power and coast.
  [2034, 'KeyZ'], [2054, 'KeyX'], [2094, 'KeyZ'], [2114], [2200, 'KeyW'], [2292], [2360, 'KeyW'],
  [2452], [2520, 'KeyW'], [2612], [2680, 'KeyW'], [2772], [2840, 'KeyW'], [2907],

  // Brake, then make a low-speed left U-turn at the second block.
  [2982, 'Space'], [3012, 'KeyW', 'KeyA'], [3038, 'KeyA'], [3061, 'KeyW', 'KeyA'], [3074, 'KeyA'],
  [3102, 'KeyW', 'KeyA'], [3115, 'KeyA'], [3130],

  // Ease back up to the gardens. Hold the look button to inspect both sides.
  [3168, 'KeyW'], [3220], [3310, 'KeyW'], [3354], [3444, 'Space'], [3500, 'KeyX'], [3541, 'Aim'],
  [3650, 'KeyZ'], [3730, 'Aim'], [3780, 'KeyX'], [3819],

  // Creep to the stop bar and wait for cross traffic.
  [3864, 'KeyW'], [3899], [3972, 'KeyW'], [4003], [4078, 'KeyW'], [4105], [4184, 'Space'],
  [4250, 'KeyZ'], [4270, 'Aim'], [4416, 'KeyX'], [4436],

  // Climb back to the crest, then steer into the west curb and straighten up.
  [4620, 'KeyW'], [4745], [4762, 'KeyW'], [4804], [4821, 'KeyW'], [4863], [4880, 'KeyW'], [4922],
  [4939, 'KeyW'], [4940, 'KeyW', 'KeyD'], [4949, 'KeyW'], [4969], [4996, 'KeyA'], [5004],
  [5040, 'Space'],

  // Get out, walk around the nose and head for the tree-lined sidewalk.
  [5094, 'KeyE'], [5095], [5208, 'KeyW'], [5264, 'KeyW', 'KeyX'], [5307, 'KeyW'], [5374],
]

export function createCornerDrive() {
  let index = 0
  return (step, keys, interact) => {
    while (index+1 < cues.length && step >= cues[index+1][0]) index++
    const cue = cues[index]
    keys.clear()
    for (let i=1; i<cue.length; i++) keys.add(cue[i])
    if (step === cue[0] && keys.has('KeyE')) interact()
  }
}
