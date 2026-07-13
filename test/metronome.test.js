import { describe, expect, it } from 'vitest'

import { getMetronomeBeatTimes } from '../src/editor/metronome.js'

const globalTiming = { bpm: 120, anchorMs: 100 }

describe('metronome', () => {
  it('returns quarter-note boundaries crossed during playback', () => {
    expect(getMetronomeBeatTimes(99, 100, globalTiming, [])).toEqual([100])
    expect(getMetronomeBeatTimes(100, 599, globalTiming, [])).toEqual([])
    expect(getMetronomeBeatTimes(100, 600, globalTiming, [])).toEqual([600])
  })

  it('follows a changed anchor immediately', () => {
    expect(getMetronomeBeatTimes(500, 650, globalTiming, [])).toEqual([600])
    expect(getMetronomeBeatTimes(500, 650, { bpm: 120, anchorMs: 150 }, [])).toEqual([650])
  })

  it('uses range timing only inside its half-open interval', () => {
    const ranges = [{ startMs: 1_000, endMs: 2_000, bpm: 240, anchorMs: 1_000 }]

    expect(getMetronomeBeatTimes(900, 2_100, globalTiming, ranges)).toEqual([
      1_000,
      1_250,
      1_500,
      1_750,
      2_100,
    ])
  })

  it('does not emit beats while seeking backward or paused', () => {
    expect(getMetronomeBeatTimes(800, 200, globalTiming, [])).toEqual([])
    expect(getMetronomeBeatTimes(800, 800, globalTiming, [])).toEqual([])
  })
})