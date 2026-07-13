import { describe, expect, it } from 'vitest'

import { parseChartJson, serializeChart } from '../src/chart/codec.js'

/** @returns {import('../src/chart/schema.js').Chart} */
function createChart() {
  return {
    version: 1,
    id: 'chart-id',
    title: 'Codec test',
    artist: 'Artist',
    charter: 'Charter',
    youtubeVideoId: 'video-id',
    globalTiming: { bpm: 180, anchorMs: 250 },
    timingRanges: [
      { startMs: 20_000, endMs: 30_000, bpm: 160, anchorMs: 20_000 },
      { startMs: 10_000, endMs: 15_000, bpm: 200, anchorMs: 10_000 },
    ],
    notes: [
      { timeMs: 2_000, lane: 1 },
      { timeMs: 1_000, lane: 1 },
      { timeMs: 1_000, lane: 0 },
    ],
  }
}

describe('chart codec', () => {
  it('round-trips a valid chart', () => {
    const chart = createChart()
    const result = parseChartJson(serializeChart(chart))

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.chart.notes).toEqual([
        { timeMs: 1_000, lane: 0 },
        { timeMs: 1_000, lane: 1 },
        { timeMs: 2_000, lane: 1 },
      ])
      expect(result.chart.timingRanges.map((range) => range.startMs)).toEqual([
        10_000,
        20_000,
      ])
    }
  })

  it('does not mutate the chart while sorting exported data', () => {
    const chart = createChart()
    serializeChart(chart)

    expect(chart.notes[0]).toEqual({ timeMs: 2_000, lane: 1 })
    expect(chart.timingRanges[0].startMs).toBe(20_000)
  })

  it('rejects invalid JSON', () => {
    expect(parseChartJson('{')).toEqual({
      ok: false,
      errors: ['Invalid JSON'],
    })
  })

  it('rejects JSON that violates the chart schema', () => {
    const result = parseChartJson(JSON.stringify({ version: 99 }))

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors).toContain('version must be 1')
  })
})