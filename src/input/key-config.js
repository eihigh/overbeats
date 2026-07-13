/** @typedef {{ left: string[], right: string[] }} KeyConfig */

export const DEFAULT_KEY_CONFIG = Object.freeze({
  left: Object.freeze(['KeyA', 'KeyS', 'KeyD', 'KeyF']),
  right: Object.freeze(['KeyJ', 'KeyK', 'KeyL', 'Semicolon']),
})

const RESERVED_CODES = new Set([
  'Space',
  'Escape',
  'ArrowUp',
  'ArrowDown',
  'Enter',
  'Backspace',
])

/** @returns {KeyConfig} */
export function createDefaultKeyConfig() {
  return {
    left: [...DEFAULT_KEY_CONFIG.left],
    right: [...DEFAULT_KEY_CONFIG.right],
  }
}

/**
 * @param {string | null} stored
 * @returns {KeyConfig}
 */
export function parseKeyConfig(stored) {
  if (stored === null) return createDefaultKeyConfig()
  try {
    const parsed = JSON.parse(stored)
    return isKeyConfig(parsed) ? parsed : createDefaultKeyConfig()
  } catch {
    return createDefaultKeyConfig()
  }
}

/**
 * @param {KeyConfig} config
 * @param {'left' | 'right'} lane
 * @param {number} index
 * @param {string} code
 * @returns {{ config: KeyConfig, error: string | null }}
 */
export function setKeyBinding(config, lane, index, code) {
  if (code === '' || index < 0 || index >= config[lane].length) {
    return { config, error: 'INVALID KEY' }
  }
  if (RESERVED_CODES.has(code)) {
    return { config, error: `${formatKeyCode(code)} IS RESERVED` }
  }

  const assignedCodes = [...config.left, ...config.right]
  const currentCode = config[lane][index]
  if (code !== currentCode && assignedCodes.includes(code)) {
    return { config, error: `${formatKeyCode(code)} IS ALREADY ASSIGNED` }
  }

  const nextLane = [...config[lane]]
  nextLane[index] = code
  return {
    config: { ...config, [lane]: nextLane },
    error: null,
  }
}

/** @param {KeyConfig} config @param {string} code @returns {0 | 1 | null} */
export function getLaneForCode(config, code) {
  if (config.left.includes(code)) return 0
  if (config.right.includes(code)) return 1
  return null
}

/** @param {string} code */
export function formatKeyCode(code) {
  if (code.startsWith('Key')) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  return code === 'Semicolon' ? ';' : code
}

/** @param {unknown} value @returns {value is KeyConfig} */
function isKeyConfig(value) {
  if (typeof value !== 'object' || value === null) return false
  const candidate = /** @type {{ left?: unknown, right?: unknown }} */ (value)
  if (!isCodeList(candidate.left) || !isCodeList(candidate.right)) return false
  return new Set([...candidate.left, ...candidate.right]).size ===
    candidate.left.length + candidate.right.length
}

/** @param {unknown} value @returns {value is string[]} */
function isCodeList(value) {
  return Array.isArray(value) && value.length > 0 &&
    value.every((code) => typeof code === 'string' && code !== '')
}