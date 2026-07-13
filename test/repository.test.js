import { describe, expect, it } from 'vitest'

import {
  createChartLibrary,
  deleteChart,
  duplicateChart,
  getActiveChart,
  loadChartLibrary,
  saveChartToLibrary,
  selectChart,
} from '../src/chart/repository.js'

describe('chart repository', () => {
  it('migrates a valid legacy chart into a versioned library', () => {
    const chart = createChart('legacy')
    const library = loadChartLibrary(null, JSON.stringify(chart), () => createChart('new'), 10)

    expect(getActiveChart(library)).toEqual(chart)
    expect(library.charts[0].updatedAt).toBe(10)
  })

  it('saves and selects multiple charts', () => {
    const first = createChart('first')
    const second = createChart('second')
    let library = createChartLibrary(first, 1)
    library = saveChartToLibrary(library, second, 2)
    library = selectChart(library, first.id)

    expect(library.charts).toHaveLength(2)
    expect(getActiveChart(library).id).toBe(first.id)
  })

  it('duplicates a chart with a distinct id and title', () => {
    const source = createChart('source')
    const library = duplicateChart(createChartLibrary(source, 1), source.id, 'copy-id', 2)

    expect(getActiveChart(library)).toMatchObject({ id: 'copy-id', title: 'source copy' })
    expect(library.charts).toHaveLength(2)
  })

  it('deletes a chart and selects a remaining chart', () => {
    const first = createChart('first')
    const second = createChart('second')
    let library = saveChartToLibrary(createChartLibrary(first, 1), second, 2)
    library = deleteChart(library, second.id)

    expect(library.charts.map(({ chart }) => chart.id)).toEqual([first.id])
    expect(library.activeChartId).toBe(first.id)
  })

  it('does not delete the final chart', () => {
    const chart = createChart('only')
    const library = createChartLibrary(chart, 1)

    expect(deleteChart(library, chart.id)).toBe(library)
  })
})

/** @param {string} title */
function createChart(title) {
  return {
    version: /** @type {const} */ (1),
    id: `${title}-id`,
    title,
    artist: '',
    charter: '',
    youtubeVideoId: '',
    globalTiming: { bpm: 180, anchorMs: 0 },
    timingRanges: [],
    notes: [],
  }
}