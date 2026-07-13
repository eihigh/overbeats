import {
  getNearestGridTime,
  getNextGridTime,
  getPreviousGridTime,
} from '../chart/timing.js'

/** @typedef {import('../chart/schema.js').Chart} Chart */
/** @typedef {import('../chart/schema.js').Note} Note */

/**
 * @typedef {{
 *   positionMs: number,
 *   selectedNote: Note | null,
 *   gridDenominator: number,
 *   isPlaying: boolean,
 * }} EditorState
 */

export const GRID_DENOMINATORS = [4, 8, 16, 32, 64, 6, 12, 24, 48]

/**
 * @param {Chart} chart
 * @param {EditorState} state
 * @param {0 | 1} lane
 */
export function addNote(chart, state, lane) {
  let timeMs = getNearestGridTime(
    state.positionMs,
    state.gridDenominator,
    chart.globalTiming,
    chart.timingRanges,
  )

  while (chart.notes.some((note) => note.timeMs === timeMs && note.lane === lane)) {
    const nextTimeMs = getNextGridTime(
      timeMs,
      state.gridDenominator,
      chart.globalTiming,
      chart.timingRanges,
    )
    if (nextTimeMs === null) break
    timeMs = nextTimeMs
  }

  /** @type {Note} */
  const note = { timeMs, lane }
  return {
    chart: {
      ...chart,
      notes: [...chart.notes, note].sort(
        (left, right) => left.timeMs - right.timeMs || left.lane - right.lane,
      ),
    },
    state: { ...state, positionMs: timeMs, selectedNote: note },
  }
}

/** @param {Chart} chart @param {EditorState} state */
export function deleteSelectedNote(chart, state) {
  if (state.selectedNote === null) return { chart, state }
  const selected = state.selectedNote
  return {
    chart: {
      ...chart,
      notes: chart.notes.filter(
        (note) => note.timeMs !== selected.timeMs || note.lane !== selected.lane,
      ),
    },
    state: { ...state, selectedNote: null },
  }
}

/** @param {Chart} chart @param {EditorState} state */
export function selectNextNote(chart, state) {
  const note = chart.notes.find((candidate) => candidate.timeMs > state.positionMs)
  return note === undefined
    ? state
    : { ...state, positionMs: note.timeMs, selectedNote: note }
}

/** @param {Chart} chart @param {EditorState} state */
export function selectPreviousNote(chart, state) {
  for (let index = chart.notes.length - 1; index >= 0; index -= 1) {
    const note = chart.notes[index]
    if (note.timeMs < state.positionMs) {
      return { ...state, positionMs: note.timeMs, selectedNote: note }
    }
  }

  return state
}

/** @param {Chart} chart @param {EditorState} state @param {1 | -1} direction */
export function moveByGrid(chart, state, direction) {
  const getGridTime = direction === 1 ? getNextGridTime : getPreviousGridTime
  const timeMs = getGridTime(
    state.positionMs,
    state.gridDenominator,
    chart.globalTiming,
    chart.timingRanges,
  )
  return timeMs === null
    ? state
    : { ...state, positionMs: timeMs, selectedNote: null }
}