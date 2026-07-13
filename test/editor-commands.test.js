import { describe, expect, it } from 'vitest'

import {
  addNote,
  deleteSelectedNote,
  moveByGrid,
  selectNextNote,
  selectPreviousNote,
} from '../src/editor/commands.js'

/** @returns {import('../src/chart/schema.js').Chart} */
function createChart() {
  return {
    version: /** @type {const} */ (1),
    id: 'test',
    title: 'Test',
    artist: '',
    charter: '',
    youtubeVideoId: '',
    globalTiming: { bpm: 120, anchorMs: 0 },
    timingRanges: [
      { startMs: 2_000, endMs: 3_000, bpm: 240, anchorMs: 2_000 },
    ],
    notes: [],
  }
}

function createState() {
  return {
    positionMs: 0,
    selectedNote: null,
    gridDenominator: 4,
    isPlaying: false,
  }
}

describe('editor commands', () => {
  it('adds and selects a quantized note', () => {
    const result = addNote(createChart(), { ...createState(), positionMs: 260 }, 0)
    expect(result.chart.notes).toEqual([{ timeMs: 500, lane: 0 }])
    expect(result.state.positionMs).toBe(500)
    expect(result.state.selectedNote).toEqual({ timeMs: 500, lane: 0 })
  })

  it('advances occupied notes using the effective range grid', () => {
    let result = addNote(
      createChart(),
      { ...createState(), positionMs: 2_000 },
      0,
    )
    result = addNote(result.chart, result.state, 0)
    expect(result.chart.notes).toEqual([
      { timeMs: 2_000, lane: 0 },
      { timeMs: 2_250, lane: 0 },
    ])
  })

  it('moves by grid across a timing range boundary', () => {
    const chart = createChart()
    const beforeRange = { ...createState(), positionMs: 1_500 }
    const inRange = moveByGrid(chart, beforeRange, 1)
    expect(inRange.positionMs).toBe(2_000)
    expect(moveByGrid(chart, inRange, 1).positionMs).toBe(2_250)
  })

  it('selects adjacent notes and deletes the selection', () => {
    const chart = createChart()
    chart.notes = [
      { timeMs: 500, lane: 0 },
      { timeMs: 1_000, lane: 1 },
    ]
    const next = selectNextNote(chart, createState())
    expect(next.selectedNote).toEqual(chart.notes[0])
    expect(selectPreviousNote(chart, { ...next, positionMs: 1_001 }).selectedNote)
      .toEqual(chart.notes[1])
    expect(deleteSelectedNote(chart, next).chart.notes).toEqual([chart.notes[1]])
  })
})