import { describe, expect, it } from 'vitest'

import {
  createJudgeState,
  getInputJudgment,
  judgeInput,
  sweepMisses,
} from '../src/game/judge.js'

describe('judge', () => {
  it.each([
    [44, 'PERFECT'],
    [45, 'PERFECT'],
    [46, 'GREAT'],
    [89, 'GREAT'],
    [90, 'GREAT'],
    [91, 'GOOD'],
    [139, 'GOOD'],
    [140, 'GOOD'],
    [141, null],
  ])('classifies a %d ms absolute delta as %s', (deltaMs, expected) => {
    expect(getInputJudgment(deltaMs)).toBe(expected)
  })

  it('chooses the nearest same-lane note and prefers the earlier note on a tie', () => {
    /** @type {import('../src/chart/schema.js').Note[]} */
    const notes = [
      { timeMs: 900, lane: 0 },
      { timeMs: 1_100, lane: 0 },
      { timeMs: 1_000, lane: 1 },
    ]

    const result = judgeInput(notes, createJudgeState(), 0, 1_000)

    expect(result.result).toMatchObject({ timeMs: 900, lane: 0, judgment: 'GOOD' })
  })

  it('assigns dense same-lane inputs to separate notes exactly once', () => {
    /** @type {import('../src/chart/schema.js').Note[]} */
    const notes = [
      { timeMs: 1_000, lane: 0 },
      { timeMs: 1_040, lane: 0 },
    ]
    const first = judgeInput(notes, createJudgeState(), 0, 1_000)
    const second = judgeInput(notes, first.state, 0, 1_040)
    const empty = judgeInput(notes, second.state, 0, 1_040)

    expect(first.result?.timeMs).toBe(1_000)
    expect(second.result?.timeMs).toBe(1_040)
    expect(second.state.results).toHaveLength(2)
    expect(empty.result).toBeNull()
  })

  it('marks a note missed only after the 140 ms boundary', () => {
    /** @type {import('../src/chart/schema.js').Note[]} */
    const notes = [{ timeMs: 1_000, lane: 0 }]
    const onBoundary = sweepMisses(notes, createJudgeState(), 1_140)
    const afterBoundary = sweepMisses(notes, onBoundary, 1_141)

    expect(onBoundary.results).toHaveLength(0)
    expect(afterBoundary.results[0]).toMatchObject({ judgment: 'MISS', deltaMs: 141 })
  })

  it('updates score, combo, maximum combo, and counts', () => {
    /** @type {import('../src/chart/schema.js').Note[]} */
    const notes = [
      { timeMs: 1_000, lane: 0 },
      { timeMs: 2_000, lane: 0 },
      { timeMs: 3_000, lane: 0 },
      { timeMs: 4_000, lane: 0 },
    ]
    let state = createJudgeState()
    state = judgeInput(notes, state, 0, 1_000).state
    state = judgeInput(notes, state, 0, 2_090).state
    state = sweepMisses(notes, state, 3_141)
    state = judgeInput(notes, state, 0, 4_140).state

    expect(state.score).toBe(2_000)
    expect(state.combo).toBe(1)
    expect(state.maxCombo).toBe(2)
    expect(state.counts).toEqual({ PERFECT: 1, GREAT: 1, GOOD: 1, MISS: 1 })
    expect(state.results).toHaveLength(notes.length)
  })

  it('does not change state for an empty hit', () => {
    const state = createJudgeState()
    const result = judgeInput([{ timeMs: 1_000, lane: 1 }], state, 0, 1_000)

    expect(result.result).toBeNull()
    expect(result.state).toBe(state)
  })
})