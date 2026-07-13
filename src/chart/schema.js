/**
 * @typedef {{ bpm: number, anchorMs: number }} Timing
 * @typedef {Timing & { startMs: number, endMs: number }} TimingRange
 * @typedef {{ timeMs: number, lane: 0 | 1 }} Note
 * @typedef {{
 *   version: 1,
 *   id: string,
 *   title: string,
 *   artist: string,
 *   charter: string,
 *   youtubeVideoId: string,
 *   globalTiming: Timing,
 *   timingRanges: TimingRange[],
 *   notes: Note[],
 * }} Chart
 */

/**
 * @param {unknown} input
 * @returns {{ ok: true, chart: Chart } | { ok: false, errors: string[] }}
 */
export function validateChart(input) {
  /** @type {string[]} */
  const errors = []

  if (!isRecord(input)) {
    return { ok: false, errors: ['Chart must be an object'] }
  }

  if (input.version !== 1) errors.push('version must be 1')
  for (const field of ['id', 'title', 'artist', 'charter', 'youtubeVideoId']) {
    if (typeof input[field] !== 'string') errors.push(`${field} must be a string`)
  }

  validateTiming(input.globalTiming, 'globalTiming', errors)

  if (!Array.isArray(input.timingRanges)) {
    errors.push('timingRanges must be an array')
  } else {
    for (const [index, range] of input.timingRanges.entries()) {
      const path = `timingRanges[${index}]`
      validateTiming(range, path, errors)
      if (!isRecord(range)) continue
      if (!isNonNegativeInteger(range.startMs)) {
        errors.push(`${path}.startMs must be a non-negative integer`)
      }
      if (!Number.isInteger(range.endMs) ||
          typeof range.endMs !== 'number' ||
          !isNonNegativeInteger(range.startMs) ||
          range.endMs <= range.startMs) {
        errors.push(`${path}.endMs must be an integer after startMs`)
      }
    }

    const sortedRanges = input.timingRanges
      .filter(isTimingRange)
      .slice()
      .sort((left, right) => left.startMs - right.startMs)
    for (let index = 1; index < sortedRanges.length; index += 1) {
      if (sortedRanges[index].startMs < sortedRanges[index - 1].endMs) {
        errors.push('timingRanges must not overlap')
        break
      }
    }
  }

  if (!Array.isArray(input.notes)) {
    errors.push('notes must be an array')
  } else {
    const noteKeys = new Set()
    for (const [index, note] of input.notes.entries()) {
      const path = `notes[${index}]`
      if (!isRecord(note)) {
        errors.push(`${path} must be an object`)
        continue
      }
      if (!isNonNegativeInteger(note.timeMs)) {
        errors.push(`${path}.timeMs must be a non-negative integer`)
      }
      if (note.lane !== 0 && note.lane !== 1) {
        errors.push(`${path}.lane must be 0 or 1`)
      }

      const key = `${note.timeMs}:${note.lane}`
      if (noteKeys.has(key)) errors.push(`duplicate note at ${key}`)
      noteKeys.add(key)
    }
  }

  return errors.length === 0
    ? { ok: true, chart: /** @type {Chart} */ (input) }
    : { ok: false, errors }
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {string[]} errors
 */
function validateTiming(value, path, errors) {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object`)
    return
  }
  if (typeof value.bpm !== 'number' || !Number.isFinite(value.bpm) || value.bpm <= 0) {
    errors.push(`${path}.bpm must be positive`)
  }
  if (!Number.isInteger(value.anchorMs)) {
    errors.push(`${path}.anchorMs must be an integer`)
  }
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * @param {unknown} value
 * @returns {value is number}
 */
function isNonNegativeInteger(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown> & { startMs: number, endMs: number }}
 */
function isTimingRange(value) {
  return isRecord(value) &&
    isNonNegativeInteger(value.startMs) &&
    typeof value.endMs === 'number' &&
    Number.isInteger(value.endMs) &&
    value.endMs > value.startMs
}