// Recorded changes of held keys from the last v1 scripts (e88287f).
// Keep this snapshot separate from the playable routes. Each row starts
// with the zero-based simulation tick, followed by the sorted key names.
const downhill = [
  [0, 'KeyD', 'KeyW'], [20, 'KeyW'], [29], [30, 'KeyE'], [31], [162, 'KeyS'], [231, 'KeyA', 'KeyS'],
  [238, 'KeyS'], [254, 'KeyD', 'KeyS'], [261, 'KeyS'], [282, 'Space'], [342, 'KeyW'], [462, 'Space'],
  [522, 'KeyW'], [642], [732, 'KeyW'], [852], [942, 'KeyW'], [1062], [1152, 'KeyW'], [1272],
  [1362, 'KeyW'], [1482], [1572, 'KeyW'], [1692], [1782, 'KeyW'], [1902], [1992, 'KeyW'], [2112],
  [2202, 'KeyW'], [2322, 'Space'], [2430, 'KeyE'], [2431], [2550, 'KeyW', 'ShiftLeft'], [2994, 'KeyW'],
  [3130], [3138, 'KeyX'], [3224]
]

const wharf = [
  ...downhill, [3270, 'KeyA'], [3297, 'KeyW'], [4108, 'KeyD', 'KeyW'], [4177, 'KeyW'], [4255], [4280, 'KeyE'],
  [4281], [4410, 'KeyZ'], [4438, 'KeyX'], [4494, 'KeyZ'], [4522], [4624, 'KeyW'], [4663, 'KeyA', 'KeyW'],
  [4679, 'KeyW'], [4711, 'KeyD', 'KeyW'], [4728, 'KeyW'], [5024], [5032, 'KeyW'], [5274], [5281, 'KeyW'],
  [5487], [5566, 'KeyD'], [5582], [5632, 'KeyA'], [5648], [5672, 'Space'], [5797, 'KeyE'], [5798],
  [5928, 'KeyX'], [5971], [6030, 'KeyA', 'KeyS'], [6063], [6098, 'KeyA'], [6134, 'KeyA', 'KeyX'], [6177],
  [6240, 'KeyA'], [6288], [6340, 'KeyA', 'KeyX'], [6383], [6440, 'KeyA'], [6603], [6620, 'KeyA', 'KeyX'],
  [6663], [6690, 'KeyA'], [6749], [6810, 'KeyA', 'KeyX'], [6853, 'KeyA'], [6921], [6950, 'KeyX'], [6992],
  [7010, 'KeyW'], [7031]
]

const corner = [
  [0], [48, 'KeyW'], [214], [254, 'KeyZ'], [297], [331, 'KeyW'], [396], [432, 'KeyZ'], [475],
  [608, 'KeyX'], [651], [712, 'KeyW'], [780], [784, 'KeyX'], [827], [842, 'KeyW'], [879],
  [936, 'KeyD', 'KeyZ'], [979], [1072, 'KeyD'], [1108], [1170, 'KeyD', 'KeyZ'], [1213],
  [1320, 'KeyD', 'KeyZ'], [1363], [1430, 'KeyD'], [1466], [1530, 'KeyD', 'KeyZ'], [1573], [1640, 'KeyA'],
  [1667], [1700, 'KeyW'], [1736], [1770, 'KeyX'], [1800], [1890, 'KeyE'], [1891], [2034, 'KeyZ'],
  [2054, 'KeyX'], [2094, 'KeyZ'], [2114], [2200, 'KeyW'], [2292], [2360, 'KeyW'], [2452], [2520, 'KeyW'],
  [2612], [2680, 'KeyW'], [2772], [2840, 'KeyW'], [2907], [2982, 'Space'], [3012, 'KeyA', 'KeyW'],
  [3038, 'KeyA'], [3061, 'KeyA', 'KeyW'], [3074, 'KeyA'], [3102, 'KeyA', 'KeyW'], [3115, 'KeyA'], [3130],
  [3168, 'KeyW'], [3220], [3310, 'KeyW'], [3354], [3444, 'Space'], [3500, 'KeyX'], [3541, 'Aim'],
  [3650, 'KeyZ'], [3730, 'Aim'], [3780, 'KeyX'], [3819], [3864, 'KeyW'], [3899], [3972, 'KeyW'], [4003],
  [4078, 'KeyW'], [4105], [4184, 'Space'], [4250, 'KeyZ'], [4270, 'Aim'], [4416, 'KeyX'], [4436],
  [4620, 'KeyW'], [4745], [4762, 'KeyW'], [4804], [4821, 'KeyW'], [4863], [4880, 'KeyW'], [4922],
  [4939, 'KeyW'], [4940, 'KeyD', 'KeyW'], [4949, 'KeyW'], [4969], [4996, 'KeyA'], [5004], [5040, 'Space'],
  [5094, 'KeyE'], [5095], [5208, 'KeyW'], [5264, 'KeyW', 'KeyX'], [5307, 'KeyW'], [5374]
]

const slide = [
  [0], [1, 'KeyE'], [2], [162, 'KeyW'], [344, 'KeyD', 'KeyW', 'ShiftLeft'], [388, 'KeyW'], [450, 'Space']
]
const routes = { drive:[...downhill, [3330, 'KeyZ'], [3416]], wharf, corner, slide }

export function v1Inputs(route, steps) {
  return routes[route].filter(([step]) => step < steps).map(([step, ...keys]) => ({step, keys}))
}
