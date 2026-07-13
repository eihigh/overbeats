/**
 * @typedef {{ bpm: number, anchorMs: number }} Timing
 * @typedef {Timing & { startMs: number, endMs: number }} TimingRange
 * @typedef {{ startMs: number, endMs: number, timing: Timing }} TimingSegment
 */

/**
 * Returns quarter-note boundaries in the half-open playback span
 * `(previousTimeMs, currentTimeMs]`.
 *
 * @param {number} previousTimeMs
 * @param {number} currentTimeMs
 * @param {Timing} globalTiming
 * @param {readonly TimingRange[]} timingRanges
 */
export function getMetronomeBeatTimes(
  previousTimeMs,
  currentTimeMs,
  globalTiming,
  timingRanges,
) {
  if (currentTimeMs <= previousTimeMs) return []

  return getTimingSegments(globalTiming, timingRanges).flatMap((segment) => {
    const endMs = Math.min(currentTimeMs, segment.endMs)
    if (endMs < segment.startMs || endMs <= previousTimeMs) return []

    const intervalMs = 60_000 / segment.timing.bpm
    const firstIndex = Math.max(
      Math.floor((previousTimeMs - segment.timing.anchorMs) / intervalMs) + 1,
      Math.ceil((segment.startMs - segment.timing.anchorMs) / intervalMs),
      Math.ceil(-segment.timing.anchorMs / intervalMs),
    )
    /** @type {number[]} */
    const beats = []

    for (
      let beatMs = segment.timing.anchorMs + firstIndex * intervalMs;
      beatMs <= endMs && beatMs < segment.endMs;
      beatMs += intervalMs
    ) {
      if (beatMs >= segment.startMs) beats.push(Math.round(beatMs))
    }
    return beats
  })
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
      segments.push({ startMs: cursorMs, endMs: range.startMs, timing: globalTiming })
    }
    segments.push({ startMs: range.startMs, endMs: range.endMs, timing: range })
    cursorMs = range.endMs
  }

  segments.push({
    startMs: cursorMs,
    endMs: Number.POSITIVE_INFINITY,
    timing: globalTiming,
  })
  return segments
}