export const MEDIA_CLOCK_POLL_MS = 250
export const MEDIA_CLOCK_DRIFT_MS = 50

/**
 * @typedef {{
 *   mediaTimeMs: number,
 *   sampledAtMs: number,
 *   lastPollAtMs: number,
 *   isPlaying: boolean,
 * }} MediaClock
 */

/** @param {number} mediaTimeMs @param {number} nowMs @param {boolean} isPlaying @returns {MediaClock} */
export function createMediaClock(mediaTimeMs, nowMs, isPlaying) {
  return {
    mediaTimeMs,
    sampledAtMs: nowMs,
    lastPollAtMs: nowMs,
    isPlaying,
  }
}

/** @param {MediaClock} clock @param {number} nowMs */
export function readMediaClock(clock, nowMs) {
  return clock.mediaTimeMs + (clock.isPlaying ? nowMs - clock.sampledAtMs : 0)
}

/** @param {MediaClock} clock @param {number} nowMs */
export function shouldPollMediaClock(clock, nowMs) {
  return nowMs - clock.lastPollAtMs >= MEDIA_CLOCK_POLL_MS
}

/**
 * @param {MediaClock} clock
 * @param {number} sampledMediaTimeMs
 * @param {number} nowMs
 * @returns {MediaClock}
 */
export function reconcileMediaClock(clock, sampledMediaTimeMs, nowMs) {
  const driftMs = sampledMediaTimeMs - readMediaClock(clock, nowMs)
  if (Math.abs(driftMs) > MEDIA_CLOCK_DRIFT_MS) {
    return createMediaClock(sampledMediaTimeMs, nowMs, clock.isPlaying)
  }
  return { ...clock, lastPollAtMs: nowMs }
}