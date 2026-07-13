import { describe, expect, it } from 'vitest'

import {
  getEffectiveTiming,
  getGridIntervalMs,
  getNearestGridTime,
  getNextGridTime,
  getPreviousGridTime,
} from '../src/chart/timing.js'

const globalTiming = { bpm: 120, anchorMs: 0 }
const timingRanges = [
  { startMs: 2_000, endMs: 3_000, bpm: 240, anchorMs: 2_000 },
]

describe('timing', () => {
  it('calculates all supported note intervals', () => {
    expect(getGridIntervalMs(120, 4)).toBe(500)
    expect(getGridIntervalMs(120, 16)).toBe(125)
    expect(getGridIntervalMs(120, 6)).toBeCloseTo(333.333)
  })

  it('uses a range only within its half-open interval', () => {
    expect(getEffectiveTiming(1_999, globalTiming, timingRanges)).toBe(
      globalTiming,
    )
    expect(getEffectiveTiming(2_000, globalTiming, timingRanges)).toBe(
      timingRanges[0],
    )
    expect(getEffectiveTiming(2_999, globalTiming, timingRanges)).toBe(
      timingRanges[0],
    )
    expect(getEffectiveTiming(3_000, globalTiming, timingRanges)).toBe(
      globalTiming,
    )
  })

  it('moves across global and range grid boundaries', () => {
    expect(getNextGridTime(1_999, 4, globalTiming, timingRanges)).toBe(2_000)
    expect(getNextGridTime(2_000, 4, globalTiming, timingRanges)).toBe(2_250)
    expect(getPreviousGridTime(3_000, 4, globalTiming, timingRanges)).toBe(
      2_750,
    )
    expect(getNextGridTime(2_999, 4, globalTiming, timingRanges)).toBe(3_000)
  })

  it('rounds notes to integer milliseconds and prefers the future on ties', () => {
    expect(getNearestGridTime(2_125, 4, globalTiming, timingRanges)).toBe(2_250)
    expect(getNearestGridTime(167, 6, globalTiming, [])).toBe(333)
  })

  it('keeps rounded quarter notes anchored without accumulating drift', () => {
    let timeMs = 0
    for (let beat = 1; beat <= 96; beat += 1) {
      const nextTimeMs = getNextGridTime(timeMs, 4, { bpm: 180, anchorMs: 0 }, [])
      expect(nextTimeMs).not.toBeNull()
      timeMs = /** @type {number} */ (nextTimeMs)
      expect(Math.abs(timeMs - beat * 60_000 / 180)).toBeLessThanOrEqual(0.5)
    }
  })
})