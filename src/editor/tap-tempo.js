export const TAP_RESET_MS = 2_000
export const TAP_LIMIT = 8

/** @param {number[]} tapTimes @param {number} timeMs */
export function addTempoTap(tapTimes, timeMs) {
  const lastTap = tapTimes[tapTimes.length - 1]
  if (lastTap === undefined || timeMs - lastTap >= TAP_RESET_MS) return [timeMs]
  return [...tapTimes, timeMs].slice(-TAP_LIMIT)
}

/** @param {number[]} tapTimes @returns {number | null} */
export function calculateTapBpm(tapTimes) {
  if (tapTimes.length < 2) return null
  const intervals = tapTimes
    .slice(1)
    .map((timeMs, index) => timeMs - tapTimes[index])
    .sort((left, right) => left - right)
  const middle = Math.floor(intervals.length / 2)
  const median = intervals.length % 2 === 1
    ? intervals[middle]
    : (intervals[middle - 1] + intervals[middle]) / 2
  if (median <= 0) return null
  return Math.round((60_000 / median) * 100) / 100
}