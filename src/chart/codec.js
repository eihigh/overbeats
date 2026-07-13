import { validateChart } from './schema.js'

/**
 * @param {string} json
 * @returns {ReturnType<typeof validateChart>}
 */
export function parseChartJson(json) {
  try {
    return validateChart(JSON.parse(json))
  } catch {
    return { ok: false, errors: ['Invalid JSON'] }
  }
}

/** @param {import('./schema.js').Chart} chart */
export function serializeChart(chart) {
  const canonicalChart = {
    ...chart,
    timingRanges: [...chart.timingRanges].sort(
      (left, right) => left.startMs - right.startMs,
    ),
    notes: [...chart.notes].sort(
      (left, right) => left.timeMs - right.timeMs || left.lane - right.lane,
    ),
  }

  return `${JSON.stringify(canonicalChart, null, 2)}\n`
}