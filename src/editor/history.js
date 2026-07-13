/**
 * @template Snapshot
 * @typedef {{ past: Snapshot[], future: Snapshot[] }} History
 */

export const HISTORY_LIMIT = 100

/** @template Snapshot @returns {History<Snapshot>} */
export function createHistory() {
  return { past: [], future: [] }
}

/**
 * @template Snapshot
 * @param {History<Snapshot>} history
 * @param {Snapshot} snapshot
 * @returns {History<Snapshot>}
 */
export function commitHistory(history, snapshot) {
  return {
    past: [...history.past, snapshot].slice(-HISTORY_LIMIT),
    future: [],
  }
}

/**
 * @template Snapshot
 * @param {History<Snapshot>} history
 * @param {Snapshot} current
 * @returns {{ history: History<Snapshot>, snapshot: Snapshot } | null}
 */
export function undoHistory(history, current) {
  const snapshot = history.past.at(-1)
  if (snapshot === undefined) return null

  return {
    history: {
      past: history.past.slice(0, -1),
      future: [current, ...history.future].slice(0, HISTORY_LIMIT),
    },
    snapshot,
  }
}

/**
 * @template Snapshot
 * @param {History<Snapshot>} history
 * @param {Snapshot} current
 * @returns {{ history: History<Snapshot>, snapshot: Snapshot } | null}
 */
export function redoHistory(history, current) {
  const snapshot = history.future[0]
  if (snapshot === undefined) return null

  return {
    history: {
      past: [...history.past, current].slice(-HISTORY_LIMIT),
      future: history.future.slice(1),
    },
    snapshot,
  }
}