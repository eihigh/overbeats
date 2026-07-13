import './styles.css'

import { getEffectiveTiming, getPreviousGridTime } from './chart/timing.js'
import {
  GRID_DENOMINATORS,
  addNote,
  deleteSelectedNote,
  moveByGrid,
  selectNextNote,
  selectPreviousNote,
} from './editor/commands.js'
import { validateChart } from './chart/schema.js'

const STORAGE_KEY = 'overbeats.chart.v1'
const SUPPORTED_VIEWPORT = window.matchMedia('(min-width: 1024px)')
const LEFT_CODES = new Set(['KeyA', 'KeyS', 'KeyD', 'KeyF'])
const RIGHT_CODES = new Set(['KeyJ', 'KeyK', 'KeyL', 'Semicolon'])

/** @type {import('./chart/schema.js').Chart} */
let chart = loadChart()
/** @type {import('./editor/commands.js').EditorState} */
let editorState = {
  positionMs: 0,
  selectedNote: null,
  gridDenominator: 16,
  isPlaying: false,
}
let playbackOriginMs = 0
let playbackStartedAt = 0

const canvas = /** @type {HTMLCanvasElement} */ (getElement('#highway'))
const optionalContext = canvas.getContext('2d')
if (optionalContext === null) throw new Error('Canvas 2D is unavailable')
const context = optionalContext

const positionOutput = getElement('#position-output')
const playIcon = getElement('#play-icon')
const activeSource = getElement('#active-source')
const activeBpm = getElement('#active-bpm')
const gridOutput = getElement('#grid-output')
const selectionOutput = getElement('#selection-output')
const rangeError = getElement('#range-error')
const gridControl = getElement('#grid-control')

for (const [index, denominator] of GRID_DENOMINATORS.entries()) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = `${index + 1} · 1/${denominator}`
  button.dataset.denominator = String(denominator)
  button.addEventListener('click', () => setGrid(denominator))
  gridControl.append(button)
}

getElement('#play-button').addEventListener('click', togglePlayback)
getElement('#apply-range').addEventListener('click', applyRange)
for (const button of document.querySelectorAll('[data-lane]')) {
  button.addEventListener('click', () => {
    const lane = Number(/** @type {HTMLElement} */ (button).dataset.lane)
    if (lane === 0 || lane === 1) insertNote(lane)
  })
}

getInput('#global-bpm').value = String(chart.globalTiming.bpm)
getInput('#global-anchor').value = String(chart.globalTiming.anchorMs)
const range = chart.timingRanges[0]
if (range !== undefined) setRangeInputs(range)

getInput('#global-bpm').addEventListener('change', updateGlobalTiming)
getInput('#global-anchor').addEventListener('change', updateGlobalTiming)
window.addEventListener('keydown', handleKeyboard)
window.addEventListener('resize', render)

setGrid(editorState.gridDenominator)
requestAnimationFrame(frame)

/** @param {number} now */
function frame(now) {
  if (editorState.isPlaying) {
    editorState.positionMs = Math.max(
      0,
      Math.round(playbackOriginMs + now - playbackStartedAt),
    )
  }
  render()
  requestAnimationFrame(frame)
}

function render() {
  const rect = canvas.getBoundingClientRect()
  const ratio = window.devicePixelRatio || 1
  const width = Math.max(1, Math.round(rect.width * ratio))
  const height = Math.max(1, Math.round(rect.height * ratio))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  drawHighway(context, rect.width, rect.height)

  const timing = getEffectiveTiming(
    editorState.positionMs,
    chart.globalTiming,
    chart.timingRanges,
  )
  const isRange = timing !== chart.globalTiming
  positionOutput.textContent = formatTime(editorState.positionMs)
  playIcon.textContent = editorState.isPlaying ? 'Ⅱ' : '▶'
  activeSource.textContent = isRange ? 'RANGE' : 'GLOBAL'
  activeSource.style.color = isRange ? 'var(--coral)' : 'var(--acid)'
  activeBpm.textContent = `${formatNumber(timing.bpm)} BPM`
  selectionOutput.textContent = editorState.selectedNote === null
    ? 'NO NOTE SELECTED'
    : `${editorState.selectedNote.lane === 0 ? 'LEFT' : 'RIGHT'} / ${formatTime(editorState.selectedNote.timeMs)}`
}

/** @param {CanvasRenderingContext2D} drawing @param {number} width @param {number} height */
function drawHighway(drawing, width, height) {
  drawing.clearRect(0, 0, width, height)
  drawing.fillStyle = '#11120f'
  drawing.fillRect(0, 0, width, height)
  drawing.fillStyle = '#191a16'
  drawing.fillRect(0, 0, width / 2, height)
  drawing.strokeStyle = '#3a3c35'
  drawing.lineWidth = 1
  const centerX = snapStrokeCoordinate(width / 2, drawing)
  drawing.beginPath()
  drawing.moveTo(centerX, 0)
  drawing.lineTo(centerX, height)
  drawing.stroke()

  const judgmentY = height * 0.82
  const windowMs = 4_000
  let gridMs = getPreviousGridTime(
    editorState.positionMs + windowMs,
    4,
    chart.globalTiming,
    chart.timingRanges,
  )
  drawing.font = '10px SFMono-Regular, monospace'
  drawing.textAlign = 'right'
  let lastLabelY = Number.NEGATIVE_INFINITY
  while (gridMs !== null && gridMs >= editorState.positionMs - 800) {
    const y = judgmentY - ((gridMs - editorState.positionMs) / windowMs) * judgmentY
    const lineY = snapStrokeCoordinate(y, drawing)
    drawing.strokeStyle = '#292b25'
    drawing.beginPath()
    drawing.moveTo(0, lineY)
    drawing.lineTo(width, lineY)
    drawing.stroke()
    if (y >= 32 && y - lastLabelY >= 20) {
      drawing.fillStyle = '#62645b'
      drawing.fillText(formatTime(gridMs), width - 9, y - 5)
      lastLabelY = y
    }
    gridMs = getPreviousGridTime(
      gridMs,
      4,
      chart.globalTiming,
      chart.timingRanges,
    )
  }

  for (const note of chart.notes) {
    const deltaMs = note.timeMs - editorState.positionMs
    if (deltaMs < -800 || deltaMs > windowMs) continue
    const y = judgmentY - (deltaMs / windowMs) * judgmentY
    const laneWidth = width / 2
    const x = note.lane * laneWidth + 10
    const selected = editorState.selectedNote?.timeMs === note.timeMs &&
      editorState.selectedNote.lane === note.lane
    const noteHeight = selected ? 9 : 7
    const noteTop = snapFillCoordinate(y - noteHeight / 2, drawing)
    drawing.fillStyle = selected ? '#f1f0e7' : note.lane === 0 ? '#d8ff3e' : '#63dbe8'
    drawing.fillRect(x, noteTop, laneWidth - 20, noteHeight)
  }

  const judgmentTop = snapFillCoordinate(judgmentY - 1.5, drawing)
  drawing.fillStyle = '#ff654d'
  drawing.fillRect(0, judgmentTop, width, 3)
}

/** @param {number} coordinate @param {CanvasRenderingContext2D} drawing */
function snapStrokeCoordinate(coordinate, drawing) {
  const scale = drawing.getTransform().d
  return (Math.round(coordinate * scale - scale / 2) + scale / 2) / scale
}

/** @param {number} coordinate @param {CanvasRenderingContext2D} drawing */
function snapFillCoordinate(coordinate, drawing) {
  const scale = drawing.getTransform().d
  return Math.round(coordinate * scale) / scale
}

/** @param {KeyboardEvent} event */
function handleKeyboard(event) {
  if (!SUPPORTED_VIEWPORT.matches) return
  const target = /** @type {HTMLElement | null} */ (event.target)
  if (target?.matches('input, textarea, select')) return

  if (event.code === 'Space') {
    event.preventDefault()
    togglePlayback()
    return
  }
  if (editorState.isPlaying) return

  if (LEFT_CODES.has(event.code)) insertNote(0)
  else if (RIGHT_CODES.has(event.code)) insertNote(1)
  else if (event.code === 'ArrowUp') updateState(moveByGrid(chart, editorState, 1))
  else if (event.code === 'ArrowDown') updateState(moveByGrid(chart, editorState, -1))
  else if (event.code === 'Enter') updateState(selectNextNote(chart, editorState))
  else if (event.code === 'Backspace') {
    event.preventDefault()
    if (editorState.selectedNote === null) {
      updateState(selectPreviousNote(chart, editorState))
    } else {
      const result = deleteSelectedNote(chart, editorState)
      chart = result.chart
      updateState(result.state)
      saveChart()
    }
  } else if (event.code.startsWith('Digit')) {
    const index = Number(event.code.slice(5)) - 1
    const denominator = GRID_DENOMINATORS[index]
    if (denominator !== undefined) setGrid(denominator)
  }
}

/** @param {0 | 1} lane */
function insertNote(lane) {
  if (editorState.isPlaying) return
  const result = addNote(chart, editorState, lane)
  chart = result.chart
  updateState(result.state)
  saveChart()
}

function togglePlayback() {
  if (editorState.isPlaying) {
    editorState.isPlaying = false
  } else {
    playbackOriginMs = editorState.positionMs
    playbackStartedAt = performance.now()
    editorState.isPlaying = true
    editorState.selectedNote = null
  }
}

function updateGlobalTiming() {
  const bpm = Number(getInput('#global-bpm').value)
  const anchorMs = Number(getInput('#global-anchor').value)
  if (!Number.isFinite(bpm) || bpm <= 0 || !Number.isInteger(anchorMs)) return
  chart = { ...chart, globalTiming: { bpm, anchorMs } }
  saveChart()
}

function applyRange() {
  const timingRange = {
    startMs: Number(getInput('#range-start').value),
    endMs: Number(getInput('#range-end').value),
    bpm: Number(getInput('#range-bpm').value),
    anchorMs: Number(getInput('#range-anchor').value),
  }
  const candidate = { ...chart, timingRanges: [timingRange] }
  const validation = validateChart(candidate)
  if (!validation.ok) {
    rangeError.textContent = validation.errors.find((error) => error.includes('timingRanges')) ?? 'INVALID RANGE VALUES'
    return
  }
  rangeError.textContent = ''
  chart = candidate
  saveChart()
}

/** @param {import('./chart/schema.js').TimingRange} timingRange */
function setRangeInputs(timingRange) {
  getInput('#range-start').value = String(timingRange.startMs)
  getInput('#range-end').value = String(timingRange.endMs)
  getInput('#range-bpm').value = String(timingRange.bpm)
  getInput('#range-anchor').value = String(timingRange.anchorMs)
}

/** @param {number} denominator */
function setGrid(denominator) {
  editorState.gridDenominator = denominator
  gridOutput.textContent = `1 / ${denominator}`
  for (const button of gridControl.querySelectorAll('button')) {
    button.classList.toggle('active', button.dataset.denominator === String(denominator))
  }
}

/** @param {import('./editor/commands.js').EditorState} state */
function updateState(state) {
  editorState = state
}

function saveChart() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chart))
  const output = getElement('#save-state')
  output.textContent = 'LOCAL / SAVED'
}

function loadChart() {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored !== null) {
    try {
      const validation = validateChart(JSON.parse(stored))
      if (validation.ok) return validation.chart
    } catch {
      localStorage.removeItem(STORAGE_KEY)
    }
  }

  return /** @type {import('./chart/schema.js').Chart} */ ({
    version: 1,
    id: crypto.randomUUID(),
    title: 'Untitled velocity',
    artist: '',
    charter: '',
    youtubeVideoId: '',
    globalTiming: { bpm: 180, anchorMs: 0 },
    timingRanges: [
      { startMs: 10_000, endMs: 20_000, bpm: 220, anchorMs: 10_000 },
    ],
    notes: [],
  })
}

/** @param {number} timeMs */
function formatTime(timeMs) {
  const minutes = Math.floor(timeMs / 60_000)
  const seconds = Math.floor((timeMs % 60_000) / 1_000)
  const milliseconds = timeMs % 1_000
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`
}

/** @param {number} value */
function formatNumber(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

/** @param {string} selector */
function getElement(selector) {
  const element = document.querySelector(selector)
  if (!(element instanceof HTMLElement)) throw new Error(`Missing ${selector}`)
  return element
}

/** @param {string} selector */
function getInput(selector) {
  const element = document.querySelector(selector)
  if (!(element instanceof HTMLInputElement)) throw new Error(`Missing ${selector}`)
  return element
}