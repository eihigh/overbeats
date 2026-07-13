import { validateChart } from './schema.js'

/**
 * @typedef {{ chart: import('./schema.js').Chart, updatedAt: number }} ChartEntry
 * @typedef {{ version: 1, activeChartId: string, charts: ChartEntry[] }} ChartLibrary
 */

/** @param {import('./schema.js').Chart} chart @param {number} now */
export function createChartLibrary(chart, now) {
  return /** @type {ChartLibrary} */ ({
    version: 1,
    activeChartId: chart.id,
    charts: [{ chart, updatedAt: now }],
  })
}

/**
 * @param {string | null} storedLibrary
 * @param {string | null} storedLegacyChart
 * @param {() => import('./schema.js').Chart} createChart
 * @param {number} now
 * @returns {ChartLibrary}
 */
export function loadChartLibrary(
  storedLibrary,
  storedLegacyChart,
  createChart,
  now,
) {
  const parsedLibrary = parseLibrary(storedLibrary)
  if (parsedLibrary !== null) return parsedLibrary

  if (storedLegacyChart !== null) {
    try {
      const validation = validateChart(JSON.parse(storedLegacyChart))
      if (validation.ok) return createChartLibrary(validation.chart, now)
    } catch {
      // Fall through to a new chart.
    }
  }
  return createChartLibrary(createChart(), now)
}

/** @param {ChartLibrary} library */
export function getActiveChart(library) {
  return library.charts.find(({ chart }) => chart.id === library.activeChartId)?.chart ??
    library.charts[0].chart
}

/** @param {ChartLibrary} library @param {string} chartId */
export function selectChart(library, chartId) {
  if (!library.charts.some(({ chart }) => chart.id === chartId)) return library
  return { ...library, activeChartId: chartId }
}

/** @param {ChartLibrary} library @param {import('./schema.js').Chart} chart @param {number} now */
export function saveChartToLibrary(library, chart, now) {
  const existingIndex = library.charts.findIndex(({ chart: item }) => item.id === chart.id)
  const charts = [...library.charts]
  const entry = { chart, updatedAt: now }
  if (existingIndex === -1) charts.push(entry)
  else charts[existingIndex] = entry
  return { version: /** @type {const} */ (1), activeChartId: chart.id, charts }
}

/**
 * @param {ChartLibrary} library
 * @param {string} chartId
 * @param {string} newId
 * @param {number} now
 */
export function duplicateChart(library, chartId, newId, now) {
  const source = library.charts.find(({ chart }) => chart.id === chartId)
  if (source === undefined) return library
  const copy = structuredClone(source.chart)
  copy.id = newId
  copy.title = `${copy.title} copy`
  return saveChartToLibrary(library, copy, now)
}

/** @param {ChartLibrary} library @param {string} chartId */
export function deleteChart(library, chartId) {
  if (library.charts.length <= 1) return library
  const charts = library.charts.filter(({ chart }) => chart.id !== chartId)
  if (charts.length === library.charts.length) return library
  const activeChartId = library.activeChartId === chartId
    ? charts[0].chart.id
    : library.activeChartId
  return { ...library, activeChartId, charts }
}

/** @param {string | null} stored @returns {ChartLibrary | null} */
function parseLibrary(stored) {
  if (stored === null) return null
  try {
    const parsed = JSON.parse(stored)
    if (typeof parsed !== 'object' || parsed === null || parsed.version !== 1 ||
        typeof parsed.activeChartId !== 'string' || !Array.isArray(parsed.charts) ||
        parsed.charts.length === 0) return null
    for (const entry of parsed.charts) {
      if (typeof entry !== 'object' || entry === null ||
          typeof entry.updatedAt !== 'number' || !validateChart(entry.chart).ok) return null
    }
    const entries = /** @type {ChartEntry[]} */ (parsed.charts)
    if (!entries.some((entry) => entry.chart.id === parsed.activeChartId)) return null
    return /** @type {ChartLibrary} */ (parsed)
  } catch {
    return null
  }
}