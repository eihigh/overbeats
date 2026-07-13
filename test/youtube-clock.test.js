import { describe, expect, it } from 'vitest'

import {
  MEDIA_CLOCK_DRIFT_MS,
  MEDIA_CLOCK_POLL_MS,
  createMediaClock,
  readMediaClock,
  reconcileMediaClock,
  shouldPollMediaClock,
} from '../src/youtube/clock.js'

describe('YouTube media clock', () => {
  it('interpolates playing time from performance time', () => {
    const clock = createMediaClock(1_000, 50, true)
    expect(readMediaClock(clock, 175)).toBe(1_125)
  })

  it('holds paused time still', () => {
    const clock = createMediaClock(1_000, 50, false)
    expect(readMediaClock(clock, 10_000)).toBe(1_000)
  })

  it('polls every 250 ms', () => {
    const clock = createMediaClock(0, 100, true)
    expect(shouldPollMediaClock(clock, 100 + MEDIA_CLOCK_POLL_MS - 1)).toBe(false)
    expect(shouldPollMediaClock(clock, 100 + MEDIA_CLOCK_POLL_MS)).toBe(true)
  })

  it('keeps interpolation when sampled drift is within 50 ms', () => {
    const clock = createMediaClock(1_000, 0, true)
    const reconciled = reconcileMediaClock(clock, 1_250 + MEDIA_CLOCK_DRIFT_MS, 250)

    expect(readMediaClock(reconciled, 300)).toBe(1_300)
    expect(reconciled.lastPollAtMs).toBe(250)
  })

  it('resets interpolation when sampled drift exceeds 50 ms', () => {
    const clock = createMediaClock(1_000, 0, true)
    const sampledTime = 1_250 + MEDIA_CLOCK_DRIFT_MS + 1
    const reconciled = reconcileMediaClock(clock, sampledTime, 250)

    expect(readMediaClock(reconciled, 300)).toBe(sampledTime + 50)
    expect(reconciled.sampledAtMs).toBe(250)
  })
})