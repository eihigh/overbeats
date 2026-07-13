import { describe, expect, it } from 'vitest'

import {
  TAP_LIMIT,
  addTempoTap,
  calculateTapBpm,
} from '../src/editor/tap-tempo.js'

describe('tap tempo', () => {
  it('calculates 120 BPM from 500 ms taps', () => {
    expect(calculateTapBpm([0, 500, 1_000, 1_500])).toBe(120)
  })

  it('uses the median interval to resist an outlier', () => {
    expect(calculateTapBpm([0, 500, 1_000, 1_900, 2_400, 2_900])).toBe(120)
  })

  it('resets after a two second pause', () => {
    expect(addTempoTap([0, 500], 2_500)).toEqual([2_500])
  })

  it('keeps only the latest eight taps', () => {
    /** @type {number[]} */
    let taps = []
    for (let index = 0; index < 10; index += 1) {
      taps = addTempoTap(taps, index * 500)
    }
    expect(taps).toHaveLength(TAP_LIMIT)
    expect(taps[0]).toBe(1_000)
  })

  it('requires two increasing taps', () => {
    expect(calculateTapBpm([500])).toBeNull()
    expect(calculateTapBpm([500, 500])).toBeNull()
  })
})