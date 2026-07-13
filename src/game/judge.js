export const JUDGMENT_WINDOWS_MS = {
  perfect: 45,
  great: 90,
  good: 140,
}

export const JUDGMENT_SCORES = {
  PERFECT: 1_000,
  GREAT: 700,
  GOOD: 300,
  MISS: 0,
}

/**
 * @typedef {'PERFECT' | 'GREAT' | 'GOOD' | 'MISS'} Judgment
 * @typedef {{ timeMs: number, lane: 0 | 1, judgment: Judgment, deltaMs: number }} JudgeResult
 * @typedef {{
 *   results: JudgeResult[],
 *   score: number,
 *   combo: number,
 *   maxCombo: number,
 *   counts: Record<Judgment, number>,
 * }} JudgeState
 */

/** @returns {JudgeState} */
export function createJudgeState() {
  return {
    results: [],
    score: 0,
    combo: 0,
    maxCombo: 0,
    counts: { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 },
  }
}

/** @param {number} absoluteDeltaMs @returns {Exclude<Judgment, 'MISS'> | null} */
export function getInputJudgment(absoluteDeltaMs) {
  if (absoluteDeltaMs <= JUDGMENT_WINDOWS_MS.perfect) return 'PERFECT'
  if (absoluteDeltaMs <= JUDGMENT_WINDOWS_MS.great) return 'GREAT'
  if (absoluteDeltaMs <= JUDGMENT_WINDOWS_MS.good) return 'GOOD'
  return null
}

/**
 * @param {import('../chart/schema.js').Note[]} notes
 * @param {JudgeState} state
 * @param {0 | 1} lane
 * @param {number} inputTimeMs
 * @returns {{ state: JudgeState, result: JudgeResult | null }}
 */
export function judgeInput(notes, state, lane, inputTimeMs) {
  const candidate = notes
    .filter((note) => note.lane === lane && !isJudged(state, note))
    .map((note) => ({ note, deltaMs: inputTimeMs - note.timeMs }))
    .filter(({ deltaMs }) => Math.abs(deltaMs) <= JUDGMENT_WINDOWS_MS.good)
    .sort((left, right) =>
      Math.abs(left.deltaMs) - Math.abs(right.deltaMs) ||
      left.note.timeMs - right.note.timeMs,
    )[0]

  if (candidate === undefined) return { state, result: null }
  const judgment = getInputJudgment(Math.abs(candidate.deltaMs))
  if (judgment === null) return { state, result: null }
  const result = { ...candidate.note, judgment, deltaMs: candidate.deltaMs }
  return { state: applyResult(state, result), result }
}

/**
 * @param {import('../chart/schema.js').Note[]} notes
 * @param {JudgeState} state
 * @param {number} currentTimeMs
 * @returns {JudgeState}
 */
export function sweepMisses(notes, state, currentTimeMs) {
  let nextState = state
  const missedNotes = notes
    .filter((note) =>
      !isJudged(nextState, note) &&
      currentTimeMs > note.timeMs + JUDGMENT_WINDOWS_MS.good,
    )
    .sort((left, right) => left.timeMs - right.timeMs || left.lane - right.lane)
  for (const note of missedNotes) {
    nextState = applyResult(nextState, {
      ...note,
      judgment: 'MISS',
      deltaMs: currentTimeMs - note.timeMs,
    })
  }
  return nextState
}

/** @param {JudgeState} state @param {JudgeResult} result @returns {JudgeState} */
function applyResult(state, result) {
  const combo = result.judgment === 'MISS' ? 0 : state.combo + 1
  return {
    results: [...state.results, result],
    score: state.score + JUDGMENT_SCORES[result.judgment],
    combo,
    maxCombo: Math.max(state.maxCombo, combo),
    counts: {
      ...state.counts,
      [result.judgment]: state.counts[result.judgment] + 1,
    },
  }
}

/** @param {JudgeState} state @param {import('../chart/schema.js').Note} note */
function isJudged(state, note) {
  return state.results.some((result) =>
    result.timeMs === note.timeMs && result.lane === note.lane,
  )
}