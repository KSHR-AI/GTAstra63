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
  [2034, 'KeyZ'], [2054, 'KeyX'], [2094, 'KeyZ'], [2114], [2200, 'KeyW'], [2273], [2360, 'KeyW'],
  [2409], [2520, 'KeyW'], [2575], [2680, 'KeyW'], [2740], [2840, 'KeyW'], [2872],

  // Brake, then make a low-speed left U-turn at the second block.
  [2982, 'Space'], [3012, 'KeyW', 'KeyA'], [3034, 'KeyA'], [3061, 'KeyW', 'KeyA'], [3072, 'KeyA'],
  [3102, 'KeyW', 'KeyA'], [3111, 'KeyA'], [3132],

  // Ease back up to the gardens. Hold the look button to inspect both sides.
  [3168, 'KeyW'], [3215], [3310, 'KeyW'], [3361], [3444, 'Space'], [3500, 'KeyX'], [3541, 'Aim'],
  [3650, 'KeyZ'], [3730, 'Aim'], [3780, 'KeyX'], [3819],

  // Creep to the stop bar and wait for cross traffic.
  [3864, 'KeyW'], [3903], [3972, 'KeyW'], [4008], [4078, 'KeyW'], [4111], [4184, 'Space'],
  [4250, 'KeyZ'], [4270, 'Aim'], [4416, 'KeyX'], [4436],

  // Climb back to the crest, then steer into the west curb and straighten up.
  [4620, 'KeyW'], [4755], [4762, 'KeyW'], [4795], [4821, 'KeyW'], [4867], [4880, 'KeyW'], [4919],
  [4939, 'KeyW'], [4940, 'KeyW', 'KeyD'], [4949, 'KeyW'], [4966], [4996, 'KeyA'], [5004],
  [5022, 'Space'],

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
