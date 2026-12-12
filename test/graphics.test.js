import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pixelRatio, selectGraphics, referenceSettings } from '../src/graphics.js'

const max = selectGraphics('max')
const air = selectGraphics('air')

test('fixed drawing buffers keep the same field of view on both machines', () => {
  for (const profile of [air,max]) {
    const settings=referenceSettings(profile.name)
    assert.equal(settings.width,profile.width)
    assert.equal(settings.width/settings.height,16/9)
    assert.equal(settings.fps,profile===air?30:60)
  }
})

test('free roam defaults to Max and an explicit link overrides the saved choice', () => {
  assert.equal(selectGraphics(null, null), max)
  assert.equal(selectGraphics('unknown', 'invalid'), max)
  assert.equal(selectGraphics(null, 'air'), air)
  assert.equal(selectGraphics('max', 'air'), max)
  assert.equal(selectGraphics('air', 'max'), air)
})

test('Air lowers the render and shadow budgets while preserving nearby detail', () => {
  assert.equal(pixelRatio(max, 1920, 1080, 2), 1)
  assert.equal(pixelRatio(air, 1920, 1080, 2), 2/3)
  assert.equal(air.shadowSize, max.shadowSize/2)
  assert.equal(air.detailShadows, false)
  assert.equal(max.detailShadows, true)
  const closestBayWindows = Math.hypot(19.6 + .98, 78.7 - 40.4)
  assert.ok(air.detailRadius > closestBayWindows)
  assert.ok(air.detailRadius < max.detailRadius)
})

test('Air respects both buffer dimensions and low-density displays', () => {
  for (const [width, height, dpr] of [[1440,900,2], [1512,982,2], [960,1050,2], [960,540,1]]) {
    const ratio = pixelRatio(air, width, height, dpr)
    assert.ok(ratio <= dpr)
    assert.ok(Math.floor(width*ratio) <= 1280)
    assert.ok(Math.floor(height*ratio) <= 800)
  }
  assert.equal(pixelRatio(air, 960, 540, 1), 1)
  assert.equal(pixelRatio(max, 960, 540, 2), 1.5)
})

test('reference captures ignore preferences and replays honor an explicit Air setting', () => {
  assert.equal(selectGraphics(null, 'air', true), max)
  assert.equal(selectGraphics('air', 'max', true), air)
  assert.equal(pixelRatio(max, 2560, 1440, 2, true), 1)
  assert.equal(pixelRatio(air, 2560, 1440, 2, true), .5)
  assert.equal(pixelRatio(air, 960, 540, 2, true), 1)
})
