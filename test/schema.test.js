import { describe, expect, it } from 'vitest'

import { validateChart } from '../src/chart/schema.js'

function createChart() {
  return {
    version: 1,
    id: 'sample',
    title: 'Sample chart',
    artist: 'Unknown',
    charter: 'Local player',
    youtubeVideoId: '',
    globalTiming: { bpm: 180, anchorMs: 0 },
    timingRanges: [
      { startMs: 10_000, endMs: 20_000, bpm: 200, anchorMs: 10_000 },
    ],
    notes: [
      { timeMs: 1_000, lane: 0 },
      { timeMs: 1_000, lane: 1 },
    ],
  }
}

describe('validateChart', () => {
  it('accepts a valid chart', () => {
    expect(validateChart(createChart())).toEqual({
      ok: true,
      chart: createChart(),
    })
  })

  it('rejects fractional milliseconds and invalid lanes', () => {
    const chart = createChart()
    chart.notes = [{ timeMs: 1.5, lane: 2 }]
    const result = validateChart(chart)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors).toContain(
        'notes[0].timeMs must be a non-negative integer',
      )
      expect(result.errors).toContain('notes[0].lane must be 0 or 1')
    }
  })

  it('rejects duplicate notes', () => {
    const chart = createChart()
    chart.notes = [
      { timeMs: 1_000, lane: 0 },
      { timeMs: 1_000, lane: 0 },
    ]
    const result = validateChart(chart)

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors).toContain('duplicate note at 1000:0')
  })

  it('rejects overlapping ranges but permits adjacent ranges', () => {
    const adjacent = createChart()
    adjacent.timingRanges.push({
      startMs: 20_000,
      endMs: 25_000,
      bpm: 160,
      anchorMs: 20_000,
    })
    expect(validateChart(adjacent).ok).toBe(true)

    const overlapping = createChart()
    overlapping.timingRanges.push({
      startMs: 19_999,
      endMs: 25_000,
      bpm: 160,
      anchorMs: 20_000,
    })
    const result = validateChart(overlapping)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors).toContain('timingRanges must not overlap')
    }
  })
})