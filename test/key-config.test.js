import { describe, expect, it } from 'vitest'

import {
  createDefaultKeyConfig,
  getLaneForCode,
  parseKeyConfig,
  setKeyBinding,
} from '../src/input/key-config.js'

describe('key config', () => {
  it('maps physical KeyboardEvent codes to lanes', () => {
    const config = createDefaultKeyConfig()

    expect(getLaneForCode(config, 'KeyA')).toBe(0)
    expect(getLaneForCode(config, 'Semicolon')).toBe(1)
    expect(getLaneForCode(config, 'KeyQ')).toBeNull()
  })

  it('replaces a slot with a physical code', () => {
    const result = setKeyBinding(createDefaultKeyConfig(), 'left', 0, 'KeyQ')

    expect(result.error).toBeNull()
    expect(result.config.left).toEqual(['KeyQ', 'KeyS', 'KeyD', 'KeyF'])
  })

  it('rejects a code assigned to either lane', () => {
    const config = createDefaultKeyConfig()

    expect(setKeyBinding(config, 'left', 0, 'KeyJ')).toEqual({
      config,
      error: 'J IS ALREADY ASSIGNED',
    })
  })

  it('rejects controls reserved by the editor and play mode', () => {
    const config = createDefaultKeyConfig()

    expect(setKeyBinding(config, 'right', 0, 'Space')).toEqual({
      config,
      error: 'Space IS RESERVED',
    })
  })

  it('loads valid stored settings and falls back for invalid settings', () => {
    const stored = JSON.stringify({
      left: ['KeyQ', 'KeyW'],
      right: ['KeyO', 'KeyP'],
    })

    expect(parseKeyConfig(stored).left).toEqual(['KeyQ', 'KeyW'])
    expect(parseKeyConfig('{')).toEqual(createDefaultKeyConfig())
    expect(parseKeyConfig(JSON.stringify({ left: ['KeyA'], right: ['KeyA'] })))
      .toEqual(createDefaultKeyConfig())
  })
})