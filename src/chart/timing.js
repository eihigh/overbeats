/**
 * @typedef {{ bpm: number, anchorMs: number }} Timing
 * @typedef {Timing & { startMs: number, endMs: number }} TimingRange
 * @typedef {{ startMs: number, endMs: number, timing: Timing }} TimingSegment
 */

/**
 * @param {number} timeMs
 * @param {Timing} globalTiming
 * @param {readonly TimingRange[]} timingRanges
 * @returns {Timing}
 */
export function getEffectiveTiming(timeMs, globalTiming, timingRanges) {
  return timingRanges.find(
    (range) => range.startMs <= timeMs && timeMs < range.endMs,
  ) ?? globalTiming
}

/**
 * @param {number} bpm
 * @param {number} denominator
 */
export function getGridIntervalMs(bpm, denominator) {
  if (bpm <= 0 || denominator <= 0) {
    throw new RangeError('BPM and denominator must be positive')
  }

  return (60_000 / bpm) * (4 / denominator)
}

/**
 * @param {number} timeMs
 * @param {number} denominator
 * @param {Timing} globalTiming
 * @param {readonly TimingRange[]} timingRanges
 */
export function getNearestGridTime(
  timeMs,
  denominator,
  globalTiming,
  timingRanges,
) {
  const candidates = getGridCandidates(
    timeMs,
    denominator,
    globalTiming,
    timingRanges,
  )

  return candidates.reduce((nearest, candidate) => {
    const distance = Math.abs(candidate - timeMs)
    const nearestDistance = Math.abs(nearest - timeMs)
    return distance < nearestDistance ||
      (distance === nearestDistance && candidate > nearest)
      ? candidate
      : nearest
  })
}

/**
 * @param {number} timeMs
 * @param {number} denominator
 * @param {Timing} globalTiming
 * @param {readonly TimingRange[]} timingRanges
 */
export function getPreviousGridTime(
  timeMs,
  denominator,
  globalTiming,
  timingRanges,
) {
  return getGridCandidates(
    timeMs,
    denominator,
    globalTiming,
    timingRanges,
  ).filter((candidate) => candidate < timeMs).at(-1) ?? null
}

/**
 * @param {number} timeMs
 * @param {number} denominator
 * @param {Timing} globalTiming
 * @param {readonly TimingRange[]} timingRanges
 */
export function getNextGridTime(
  timeMs,
  denominator,
  globalTiming,
  timingRanges,
) {
  return getGridCandidates(
    timeMs,
    denominator,
    globalTiming,
    timingRanges,
  ).find((candidate) => candidate > timeMs) ?? null
}

/**
 * @param {number} timeMs
 * @param {number} denominator
 * @param {Timing} globalTiming
 * @param {readonly TimingRange[]} timingRanges
 */
function getGridCandidates(
  timeMs,
  denominator,
  globalTiming,
  timingRanges,
) {
  const candidates = getTimingSegments(globalTiming, timingRanges).flatMap(
    (segment) => getSegmentCandidates(timeMs, denominator, segment),
  )

  return [...new Set(candidates)].sort((left, right) => left - right)
}

/**
 * @param {Timing} globalTiming
 * @param {readonly TimingRange[]} timingRanges
 * @returns {TimingSegment[]}
 */
function getTimingSegments(globalTiming, timingRanges) {
  /** @type {TimingSegment[]} */
  const segments = []
  let cursorMs = 0

  for (const range of [...timingRanges].sort(
    (left, right) => left.startMs - right.startMs,
  )) {
    if (cursorMs < range.startMs) {
      segments.push({
        startMs: cursorMs,
        endMs: range.startMs,
        timing: globalTiming,
      })
    }

    segments.push({
      startMs: range.startMs,
      endMs: range.endMs,
      timing: range,
    })
    cursorMs = range.endMs
  }

  segments.push({
    startMs: cursorMs,
    endMs: Number.POSITIVE_INFINITY,
    timing: globalTiming,
  })

  return segments
}

/**
 * @param {number} timeMs
 * @param {number} denominator
 * @param {TimingSegment} segment
 */
function getSegmentCandidates(timeMs, denominator, segment) {
  const intervalMs = getGridIntervalMs(segment.timing.bpm, denominator)
  const minimumIndex = Math.ceil(
    (segment.startMs - segment.timing.anchorMs) / intervalMs,
  )
  const maximumIndex = Number.isFinite(segment.endMs)
    ? Math.ceil((segment.endMs - segment.timing.anchorMs) / intervalMs) - 1
    : Number.POSITIVE_INFINITY
  const positionIndex = (timeMs - segment.timing.anchorMs) / intervalMs
  const floorIndex = Math.floor(positionIndex)
  const ceilIndex = Math.ceil(positionIndex)
  const indexes = new Set([
    minimumIndex,
    floorIndex - 1,
    floorIndex,
    ceilIndex,
    ceilIndex + 1,
  ])

  if (Number.isFinite(maximumIndex)) {
    indexes.add(maximumIndex)
  }

  return [...indexes]
    .map((index) => Math.min(maximumIndex, Math.max(minimumIndex, index)))
    .map((index) => Math.round(segment.timing.anchorMs + index * intervalMs))
    .filter(
      (candidate) =>
        candidate >= segment.startMs && candidate < segment.endMs,
    )
}