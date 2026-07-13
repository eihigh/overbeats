import { describe, expect, it } from 'vitest'

import {
  HISTORY_LIMIT,
  commitHistory,
  createHistory,
  redoHistory,
  undoHistory,
} from '../src/editor/history.js'

describe('editor history', () => {
  it('undoes and redoes snapshots', () => {
    let history = createHistory()
    history = commitHistory(history, 'first')
    history = commitHistory(history, 'second')

    const undone = undoHistory(history, 'current')
    expect(undone?.snapshot).toBe('second')
    expect(undone?.history.future).toEqual(['current'])

    const redone = redoHistory(undone?.history ?? history, 'second')
    expect(redone?.snapshot).toBe('current')
  })

  it('clears redo snapshots after a new commit', () => {
    const history = { past: ['first'], future: ['redo'] }
    expect(commitHistory(history, 'second')).toEqual({
      past: ['first', 'second'],
      future: [],
    })
  })

  it('keeps only the newest one hundred snapshots', () => {
    let history = createHistory()
    for (let index = 0; index <= HISTORY_LIMIT; index += 1) {
      history = commitHistory(history, index)
    }

    expect(history.past).toHaveLength(HISTORY_LIMIT)
    expect(history.past[0]).toBe(1)
    expect(history.past.at(-1)).toBe(HISTORY_LIMIT)
  })

  it('returns null when no movement is possible', () => {
    const history = createHistory()
    expect(undoHistory(history, 'current')).toBeNull()
    expect(redoHistory(history, 'current')).toBeNull()
  })
})