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
import {
  commitHistory,
  createHistory,
  redoHistory,
  undoHistory,
} from './editor/history.js'
import { addTempoTap, calculateTapBpm } from './editor/tap-tempo.js'
import { getMetronomeBeatTimes } from './editor/metronome.js'
import {
  createDefaultKeyConfig,
  formatKeyCode,
  getLaneForCode,
  parseKeyConfig,
  setKeyBinding,
} from './input/key-config.js'
import { parseChartJson, serializeChart } from './chart/codec.js'
import { validateChart } from './chart/schema.js'
import {
  deleteChart,
  duplicateChart,
  getActiveChart,
  loadChartLibrary,
  saveChartToLibrary,
  selectChart,
} from './chart/repository.js'
import {
  createJudgeState,
  judgeInput,
  sweepMisses,
} from './game/judge.js'
import { parseYouTubeVideoId } from './youtube/video-id.js'
import {
  createMediaClock,
  readMediaClock,
  reconcileMediaClock,
  shouldPollMediaClock,
} from './youtube/clock.js'
import {
  YOUTUBE_PLAYER_STATE,
  createYouTubePlayer,
} from './youtube/player.js'

const STORAGE_KEY = 'overbeats.chart.v1'
const LIBRARY_STORAGE_KEY = 'overbeats.library.v1'
const VIDEO_LAYOUT_STORAGE_KEY = 'overbeats.video-layout.v1'
const KEY_CONFIG_STORAGE_KEY = 'overbeats.keys.v1'
const SUPPORTED_VIEWPORT = window.matchMedia('(min-width: 1024px)')

/**
 * @typedef {{
 *   chart: import('./chart/schema.js').Chart,
 *   state: import('./editor/commands.js').EditorState,
 * }} EditorSnapshot
 */

let chartLibrary = loadChartLibrary(
  localStorage.getItem(LIBRARY_STORAGE_KEY),
  localStorage.getItem(STORAGE_KEY),
  createSampleChart,
  Date.now(),
)
/** @type {import('./chart/schema.js').Chart} */
let chart = getActiveChart(chartLibrary)
/** @type {import('./editor/commands.js').EditorState} */
let editorState = {
  positionMs: 0,
  selectedNote: null,
  gridDenominator: 16,
  isPlaying: false,
}
/** @type {{ past: EditorSnapshot[], future: EditorSnapshot[] }} */
let history = createHistory()
/** @type {'editor' | 'play'} */
let appMode = 'editor'
/** @type {import('./game/judge.js').JudgeState} */
let judgeState = createJudgeState()
/** @type {import('./game/judge.js').JudgeResult | null} */
let latestJudgment = null
let hiSpeed = 1
let playbackOriginMs = 0
let playbackStartedAt = 0
/** @type {import('./youtube/player.js').YouTubePlayer | null} */
let youtubePlayer = null
/** @type {Promise<import('./youtube/player.js').YouTubePlayer> | null} */
let youtubePlayerPromise = null
/** @type {import('./youtube/clock.js').MediaClock | null} */
let youtubeClock = null
let videoLoadRequest = 0
/** @type {number[]} */
let tapTimes = []
/** @type {number | null} */
let tapBpm = null
let metronomeEnabled = false
/** @type {number | null} */
let previousMetronomePositionMs = null
/** @type {AudioContext | null} */
let metronomeAudioContext = null
let keyConfig = parseKeyConfig(localStorage.getItem(KEY_CONFIG_STORAGE_KEY))
/** @type {{ lane: 'left' | 'right', index: number } | null} */
let capturedBinding = null
let videoSeparated = localStorage.getItem(VIDEO_LAYOUT_STORAGE_KEY) === 'separate'
let videoDurationMs = 0
let nextVideoDurationPollAt = 0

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
const chartDataMessage = getElement('#chart-data-message')
const gridControl = getElement('#grid-control')
const chartFileInput = getInput('#chart-file')
const undoButton = getButton('#undo-button')
const redoButton = getButton('#redo-button')
const tapPad = getButton('#tap-pad')
const applyTapBpmButton = getButton('#apply-tap-bpm')
const videoSourceInput = getInput('#video-source')
const modeButton = getButton('#mode-button')
const metronomeButton = getButton('#metronome-button')
const retryVideoButton = getButton('#retry-video')
const keyConfigMessage = getElement('#key-config-message')
const libraryView = getElement('#library-view')
const libraryList = getElement('#library-list')
const playerFrame = getElement('#player-frame')
const mediaPanel = getElement('.media-panel')
const highwayWrap = getElement('.highway-wrap')
const videoLayoutButton = getButton('#video-layout-button')
const highwayBody = getElement('#highway-body')
const videoSeek = getElement('#video-seek')
const videoSeekInput = getInput('#video-seek-input')
const videoDurationOutput = getElement('#video-duration')

for (const [index, denominator] of GRID_DENOMINATORS.entries()) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = `${index + 1} · 1/${denominator}`
  button.dataset.denominator = String(denominator)
  button.addEventListener('click', () => setGrid(denominator))
  gridControl.append(button)
}

getElement('#play-button').addEventListener('click', togglePlayback)
getButton('#library-button').addEventListener('click', openLibrary)
getButton('#close-library').addEventListener('click', closeLibrary)
getButton('#new-chart').addEventListener('click', createNewChart)
getButton('#library-import').addEventListener('click', () => chartFileInput.click())
window.addEventListener('hashchange', applyHashRoute)
modeButton.addEventListener('click', toggleAppMode)
metronomeButton.addEventListener('click', toggleMetronome)
getButton('#resume-play').addEventListener('click', resumePlay)
getButton('#exit-play').addEventListener('click', exitPlayMode)
getButton('#retry-play').addEventListener('click', retryPlay)
getButton('#result-exit-play').addEventListener('click', exitPlayMode)
getElement('#video-form').addEventListener('submit', loadYouTubeVideo)
retryVideoButton.addEventListener('click', retryYouTubeVideo)
videoLayoutButton.addEventListener('click', toggleVideoLayout)
videoSeekInput.addEventListener('input', seekFromVideoRange)
getButton('#reset-keys').addEventListener('click', resetKeyConfig)
undoButton.addEventListener('click', undo)
redoButton.addEventListener('click', redo)
getElement('#apply-range').addEventListener('click', applyRange)
tapPad.addEventListener('keydown', handleTapTempo)
applyTapBpmButton.addEventListener('click', applyTapTempo)
getElement('#export-chart').addEventListener('click', exportChart)
getElement('#import-chart').addEventListener('click', () => chartFileInput.click())
chartFileInput.addEventListener('change', importChart)
highwayWrap.addEventListener('wheel', handleEditorWheel, { passive: false })
for (const button of document.querySelectorAll('[data-lane]')) {
  button.addEventListener('click', () => {
    const lane = Number(/** @type {HTMLElement} */ (button).dataset.lane)
    if (lane === 0 || lane === 1) insertNote(lane)
  })
}

syncChartInputs()
renderKeyConfig()
applyVideoLayout()
persistLibrary()
applyHashRoute()
if (chart.youtubeVideoId !== '') void cueYouTubeVideo(chart.youtubeVideoId)

getInput('#global-bpm').addEventListener('change', updateGlobalTiming)
getInput('#global-anchor').addEventListener('change', updateGlobalTiming)
window.addEventListener('keydown', handleKeyboard)
window.addEventListener('resize', render)
window.addEventListener('blur', handleWindowBlur)
document.addEventListener('visibilitychange', handleVisibilityChange)

setGrid(editorState.gridDenominator)
requestAnimationFrame(frame)

/** @param {number} now */
function frame(now) {
  updateVideoDuration(now)
  if (editorState.isPlaying) {
    if (youtubePlayer === null || chart.youtubeVideoId === '') {
      editorState.positionMs = Math.max(0, Math.round(playbackOriginMs + now - playbackStartedAt))
    } else {
      if (youtubeClock === null) resetYouTubeClock(true, now)
      if (youtubeClock !== null && shouldPollMediaClock(youtubeClock, now)) {
        youtubeClock = reconcileMediaClock(youtubeClock, youtubePlayer.getCurrentTimeMs(), now)
      }
      if (youtubeClock !== null) {
        editorState.positionMs = Math.max(0, Math.round(readMediaClock(youtubeClock, now)))
      }
    }
  }
  if (appMode === 'play') {
    judgeState = sweepMisses(chart.notes, judgeState, editorState.positionMs)
    if (
      editorState.isPlaying &&
      chart.notes.length > 0 &&
      judgeState.results.length === chart.notes.length &&
      getElement('#result-view').hidden
    ) showResult()
  }
  updateMetronome()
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
  if (videoDurationMs > 0) videoSeekInput.value = String(Math.min(editorState.positionMs, videoDurationMs))
  playIcon.textContent = editorState.isPlaying ? 'Ⅱ' : '▶'
  activeSource.textContent = isRange ? 'RANGE' : 'GLOBAL'
  activeSource.style.color = isRange ? 'var(--coral)' : 'var(--acid)'
  activeBpm.textContent = `${formatNumber(timing.bpm)} BPM`
  selectionOutput.textContent = editorState.selectedNote === null
    ? 'NO NOTE SELECTED'
    : `${editorState.selectedNote.lane === 0 ? 'LEFT' : 'RIGHT'} / ${formatTime(editorState.selectedNote.timeMs)}`
  undoButton.disabled = editorState.isPlaying || history.past.length === 0
  redoButton.disabled = editorState.isPlaying || history.future.length === 0
  if (appMode === 'play') renderPlayHud()
}

/** @param {CanvasRenderingContext2D} drawing @param {number} width @param {number} height */
function drawHighway(drawing, width, height) {
  drawing.clearRect(0, 0, width, height)
  const showVideoBehindChart = !videoSeparated && chart.youtubeVideoId !== ''
  drawing.fillStyle = showVideoBehindChart ? 'rgba(17, 18, 15, 0.58)' : '#11120f'
  drawing.fillRect(0, 0, width, height)
  drawing.fillStyle = showVideoBehindChart ? 'rgba(25, 26, 22, 0.2)' : '#191a16'
  drawing.fillRect(0, 0, width / 2, height)
  drawing.strokeStyle = '#3a3c35'
  drawing.lineWidth = 1
  const centerX = snapStrokeCoordinate(width / 2, drawing)
  drawing.beginPath()
  drawing.moveTo(centerX, 0)
  drawing.lineTo(centerX, height)
  drawing.stroke()

  const judgmentY = height * 0.82
  const windowMs = appMode === 'play' ? 4_000 / hiSpeed : 4_000
  if (appMode === 'play') {
    const timing = getEffectiveTiming(editorState.positionMs, chart.globalTiming, chart.timingRanges)
    const beatMs = 60_000 / timing.bpm
    const phase = ((editorState.positionMs - timing.anchorMs) % beatMs + beatMs) % beatMs
    const pulse = Math.max(0, 1 - Math.min(phase, beatMs - phase) / (beatMs / 2))
    drawing.fillStyle = `rgba(216, 255, 62, ${0.025 + pulse * 0.055})`
    drawing.fillRect(0, 0, width, height)
  }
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
    if (appMode === 'play' && judgeState.results.some((result) =>
      result.timeMs === note.timeMs && result.lane === note.lane,
    )) continue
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
  if (capturedBinding !== null) {
    captureKeyBinding(event)
    return
  }
  const target = /** @type {HTMLElement | null} */ (event.target)
  if (target?.matches('input, textarea, select')) return

  if (event.code === 'KeyZ' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    if (event.shiftKey) redo()
    else undo()
    return
  }

  if (event.code === 'Space') {
    event.preventDefault()
    togglePlayback()
    return
  }
  if (appMode === 'play') {
    if (event.code === 'Escape') {
      event.preventDefault()
      openPauseMenu()
    } else if (event.code === 'ArrowUp') {
      event.preventDefault()
      hiSpeed = Math.min(4, hiSpeed + 0.25)
    } else if (event.code === 'ArrowDown') {
      event.preventDefault()
      hiSpeed = Math.max(0.5, hiSpeed - 0.25)
    } else {
      const lane = getLaneForCode(keyConfig, event.code)
      if (lane !== null) handlePlayInput(lane)
    }
    return
  }
  if (editorState.isPlaying) return

  const lane = getLaneForCode(keyConfig, event.code)
  if (lane !== null) insertNote(lane)
  else if (event.code === 'ArrowUp') updateState(moveByGrid(chart, editorState, 1))
  else if (event.code === 'ArrowDown') updateState(moveByGrid(chart, editorState, -1))
  else if (event.code === 'Enter') updateState(selectNextNote(chart, editorState))
  else if (event.code === 'Backspace') {
    event.preventDefault()
    if (editorState.selectedNote === null) {
      updateState(selectPreviousNote(chart, editorState))
    } else {
      recordHistory()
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

/** @param {WheelEvent} event */
function handleEditorWheel(event) {
  if (appMode !== 'editor' || editorState.isPlaying || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return
  event.preventDefault()

  const deltaPixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE
    ? event.deltaY * 16
    : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
      ? event.deltaY * highwayWrap.clientHeight
      : event.deltaY
  const visibleTimelineHeight = Math.max(1, highwayWrap.clientHeight * 0.82)
  const deltaMs = Math.round(deltaPixels * 4_000 / visibleTimelineHeight)
  updateState({
    ...editorState,
    positionMs: Math.max(0, editorState.positionMs + deltaMs),
    selectedNote: null,
  })
}

function renderKeyConfig() {
  renderKeySlots('left', '#left-key-slots')
  renderKeySlots('right', '#right-key-slots')
  const leftLabel = keyConfig.left.map(formatKeyCode).join(' ')
  const rightLabel = keyConfig.right.map(formatKeyCode).join(' ')
  getElement('#left-key-hint').textContent = leftLabel
  getElement('#right-key-hint').textContent = rightLabel
  getElement('#left-lane-label').textContent = `LEFT · ${leftLabel}`
  getElement('#right-lane-label').textContent = `${rightLabel} · RIGHT`
}

/** @param {'left' | 'right'} lane @param {string} selector */
function renderKeySlots(lane, selector) {
  const container = getElement(selector)
  container.replaceChildren(...keyConfig[lane].map((code, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = capturedBinding?.lane === lane && capturedBinding.index === index
      ? 'PRESS'
      : formatKeyCode(code)
    button.title = `${lane.toUpperCase()} ${index + 1}: ${code}`
    button.classList.toggle(
      'capturing',
      capturedBinding?.lane === lane && capturedBinding.index === index,
    )
    button.addEventListener('click', () => {
      capturedBinding = { lane, index }
      keyConfigMessage.textContent = 'PRESS A PHYSICAL KEY / ESC TO CANCEL'
      keyConfigMessage.classList.remove('error')
      renderKeyConfig()
    })
    return button
  }))
}

/** @param {KeyboardEvent} event */
function captureKeyBinding(event) {
  const binding = capturedBinding
  if (binding === null) return
  event.preventDefault()
  if (event.code === 'Escape') {
    capturedBinding = null
    keyConfigMessage.textContent = 'CAPTURE CANCELLED'
    renderKeyConfig()
    return
  }

  const result = setKeyBinding(
    keyConfig,
    binding.lane,
    binding.index,
    event.code,
  )
  capturedBinding = null
  keyConfigMessage.textContent = result.error ?? `${formatKeyCode(event.code)} ASSIGNED`
  keyConfigMessage.classList.toggle('error', result.error !== null)
  if (result.error === null) {
    keyConfig = result.config
    localStorage.setItem(KEY_CONFIG_STORAGE_KEY, JSON.stringify(keyConfig))
  }
  renderKeyConfig()
}

function resetKeyConfig() {
  capturedBinding = null
  keyConfig = createDefaultKeyConfig()
  localStorage.setItem(KEY_CONFIG_STORAGE_KEY, JSON.stringify(keyConfig))
  keyConfigMessage.textContent = 'DEFAULT KEYS RESTORED'
  keyConfigMessage.classList.remove('error')
  renderKeyConfig()
}

function toggleVideoLayout() {
  videoSeparated = !videoSeparated
  localStorage.setItem(VIDEO_LAYOUT_STORAGE_KEY, videoSeparated ? 'separate' : 'overlay')
  applyVideoLayout()
}

function applyVideoLayout() {
  if (videoSeparated) mediaPanel.insertBefore(playerFrame, getElement('#video-form'))
  else highwayWrap.prepend(playerFrame)
  videoLayoutButton.textContent = videoSeparated ? 'OVERLAY VIDEO' : 'SEPARATE VIDEO'
  videoLayoutButton.setAttribute('aria-pressed', String(videoSeparated))
  document.querySelector('#app')?.classList.toggle('video-separated', videoSeparated)
}

function toggleAppMode() {
  if (appMode === 'play') {
    exitPlayMode()
    return
  }
  appMode = 'play'
  judgeState = createJudgeState()
  latestJudgment = null
  hiSpeed = 1
  editorState = { ...editorState, positionMs: 0, selectedNote: null, isPlaying: false }
  document.querySelector('#app')?.classList.add('play-mode')
  getElement('#play-hud').hidden = false
  getElement('#pause-menu').hidden = true
  getElement('#result-view').hidden = true
  modeButton.textContent = 'EXIT PLAY'
  modeButton.classList.add('play-active')
  getElement('.mode-label').textContent = 'PLAY / v0.1'
  getElement('#arrow-help').innerHTML = '<kbd>↑ ↓</kbd> HI-SPEED'
  if (youtubePlayer !== null && chart.youtubeVideoId !== '') {
    youtubePlayer.pause()
    youtubePlayer.seekToMs(0)
    resetYouTubeClock(false)
  }
  setHashRoute('play', chart.id)
  canvas.focus()
}

function exitPlayMode() {
  if (youtubePlayer !== null && chart.youtubeVideoId !== '') youtubePlayer.pause()
  editorState.isPlaying = false
  appMode = 'editor'
  document.querySelector('#app')?.classList.remove('play-mode')
  getElement('#play-hud').hidden = true
  getElement('#pause-menu').hidden = true
  getElement('#result-view').hidden = true
  modeButton.textContent = 'PLAY CHART'
  modeButton.classList.remove('play-active')
  getElement('.mode-label').textContent = 'CHART EDITOR / v0.1'
  getElement('#arrow-help').innerHTML = '<kbd>↑ ↓</kbd> STEP GRID'
  setHashRoute('editor', chart.id)
}

function openPauseMenu() {
  if (editorState.isPlaying) pausePlayback()
  getElement('#pause-menu').hidden = false
  getButton('#resume-play').focus()
}

function resumePlay() {
  getElement('#pause-menu').hidden = true
  if (!editorState.isPlaying) togglePlayback()
  canvas.focus()
}

function showResult() {
  pausePlayback()
  getElement('#result-score').textContent = String(judgeState.score)
  getElement('#result-perfect').textContent = String(judgeState.counts.PERFECT)
  getElement('#result-great').textContent = String(judgeState.counts.GREAT)
  getElement('#result-good').textContent = String(judgeState.counts.GOOD)
  getElement('#result-miss').textContent = String(judgeState.counts.MISS)
  getElement('#result-max-combo').textContent = String(judgeState.maxCombo)
  getElement('#result-view').hidden = false
  getButton('#retry-play').focus()
}

function pausePlayback() {
  editorState.isPlaying = false
  if (youtubePlayer !== null && chart.youtubeVideoId !== '') {
    youtubePlayer.pause()
    resetYouTubeClock(false)
  }
}

function retryPlay() {
  judgeState = createJudgeState()
  latestJudgment = null
  editorState.positionMs = 0
  getElement('#result-view').hidden = true
  togglePlayback()
  canvas.focus()
}

/** @param {0 | 1} lane */
function handlePlayInput(lane) {
  if (!editorState.isPlaying) return
  const judged = judgeInput(chart.notes, judgeState, lane, editorState.positionMs)
  judgeState = judged.state
  latestJudgment = judged.result
}

function renderPlayHud() {
  getElement('#judgment-output').textContent = latestJudgment?.judgment ?? 'READY'
  getElement('#combo-output').textContent = String(judgeState.combo)
  getElement('#score-output').textContent = String(judgeState.score)
  getElement('#speed-output').textContent = `${hiSpeed.toFixed(2)}x`
}

/** @param {0 | 1} lane */
function insertNote(lane) {
  if (editorState.isPlaying) return
  recordHistory()
  const result = addNote(chart, editorState, lane)
  chart = result.chart
  updateState(result.state)
  saveChart()
}

function togglePlayback() {
  previousMetronomePositionMs = null
  if (chart.youtubeVideoId !== '') {
    void toggleYouTubePlayback()
    return
  }
  if (editorState.isPlaying) {
    editorState.isPlaying = false
  } else {
    playbackOriginMs = editorState.positionMs
    playbackStartedAt = performance.now()
    editorState.isPlaying = true
    editorState.selectedNote = null
  }
}

async function toggleMetronome() {
  metronomeEnabled = !metronomeEnabled
  previousMetronomePositionMs = null
  metronomeButton.setAttribute('aria-pressed', String(metronomeEnabled))
  metronomeButton.innerHTML = metronomeEnabled
    ? '<span aria-hidden="true">&#9834;</span> METRONOME ON'
    : '<span aria-hidden="true">&#9834;</span> METRONOME OFF'

  if (!metronomeEnabled) return
  metronomeAudioContext ??= new AudioContext()
  await metronomeAudioContext.resume()
}

function updateMetronome() {
  const previousPositionMs = previousMetronomePositionMs
  previousMetronomePositionMs = editorState.positionMs
  if (!metronomeEnabled || !editorState.isPlaying || previousPositionMs === null) return

  const elapsedMs = editorState.positionMs - previousPositionMs
  if (elapsedMs <= 0 || elapsedMs > 250) return
  const beats = getMetronomeBeatTimes(
    previousPositionMs,
    editorState.positionMs,
    chart.globalTiming,
    chart.timingRanges,
  )
  for (const _beat of beats) playMetronomeClick()
}

function playMetronomeClick() {
  if (metronomeAudioContext === null) return
  const startTime = metronomeAudioContext.currentTime
  const oscillator = metronomeAudioContext.createOscillator()
  const gain = metronomeAudioContext.createGain()
  oscillator.type = 'square'
  oscillator.frequency.value = 1_320
  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.exponentialRampToValueAtTime(0.12, startTime + 0.002)
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045)
  oscillator.connect(gain).connect(metronomeAudioContext.destination)
  oscillator.start(startTime)
  oscillator.stop(startTime + 0.05)
}

async function toggleYouTubePlayback() {
  try {
    const player = await ensureYouTubePlayer()
    if (editorState.isPlaying) {
      player.pause()
    } else {
      player.seekToMs(editorState.positionMs)
      editorState.selectedNote = null
      player.play()
    }
  } catch {
    setVideoStatus('API ERROR', 'PLAYER UNAVAILABLE', true, true)
  }
}

/** @param {Event} event */
async function loadYouTubeVideo(event) {
  event.preventDefault()
  const videoId = parseYouTubeVideoId(videoSourceInput.value)
  if (videoId === null) {
    setVideoStatus('INVALID', 'ENTER A VALID YOUTUBE URL OR VIDEO ID', true)
    return
  }

  if (videoId !== chart.youtubeVideoId) {
    recordHistory()
    chart = { ...chart, youtubeVideoId: videoId }
    saveChart()
  }
  await cueYouTubeVideo(videoId)
}

/** @param {string} videoId */
async function cueYouTubeVideo(videoId) {
  const request = ++videoLoadRequest
  resetVideoDuration()
  videoSourceInput.value = videoId
  setVideoStatus('API LOADING', 'CONNECTING TO YOUTUBE', false)
  try {
    const player = await ensureYouTubePlayer()
    if (request !== videoLoadRequest) return
    player.cue(videoId)
    player.seekToMs(editorState.positionMs)
    resetYouTubeClock(false)
    setVideoStatus('VIDEO READY', videoId, false)
  } catch {
    if (request === videoLoadRequest) {
      setVideoStatus('API ERROR', 'CHECK CONNECTION AND RETRY', true, true)
    }
  }
}

function retryYouTubeVideo() {
  if (chart.youtubeVideoId !== '') void cueYouTubeVideo(chart.youtubeVideoId)
}

/** @returns {Promise<import('./youtube/player.js').YouTubePlayer>} */
function ensureYouTubePlayer() {
  if (youtubePlayer !== null) return Promise.resolve(youtubePlayer)
  if (youtubePlayerPromise !== null) return youtubePlayerPromise
  youtubePlayerPromise = createYouTubePlayer('youtube-player', {
    onStateChange: handleYouTubeState,
    onPlaybackRateChange: () => resetYouTubeClock(editorState.isPlaying),
    onError: handleYouTubeError,
  }).then((player) => {
    youtubePlayer = player
    return player
  }).catch((error) => {
    youtubePlayerPromise = null
    throw error
  })
  return youtubePlayerPromise
}

/** @param {number} state */
function handleYouTubeState(state) {
  if (state === YOUTUBE_PLAYER_STATE.playing) {
    editorState.isPlaying = true
    editorState.selectedNote = null
    resetYouTubeClock(true)
    setVideoStatus('PLAYING', chart.youtubeVideoId, false)
    return
  }
  if (state === YOUTUBE_PLAYER_STATE.buffering) {
    editorState.isPlaying = false
    resetYouTubeClock(false)
    setVideoStatus('BUFFERING', chart.youtubeVideoId, false)
    return
  }
  if (state === YOUTUBE_PLAYER_STATE.paused ||
      state === YOUTUBE_PLAYER_STATE.ended ||
      state === YOUTUBE_PLAYER_STATE.cued) {
    editorState.isPlaying = false
    if (youtubePlayer !== null) editorState.positionMs = youtubePlayer.getCurrentTimeMs()
    resetYouTubeClock(false)
    setVideoStatus(state === YOUTUBE_PLAYER_STATE.ended ? 'ENDED' : 'PAUSED', chart.youtubeVideoId, false)
  }
}

/** @param {number} code */
function handleYouTubeError(code) {
  editorState.isPlaying = false
  resetVideoDuration()
  resetYouTubeClock(false)
  setVideoStatus(
    'VIDEO ERROR',
    `YOUTUBE ERROR ${code} / RETRY OR LOAD ANOTHER VIDEO`,
    true,
    true,
  )
}

function handleWindowBlur() {
  if (appMode === 'play') pauseForInterruption()
}

function handleVisibilityChange() {
  if (document.hidden) pauseForInterruption()
}

function pauseForInterruption() {
  if (!editorState.isPlaying) return
  if (appMode === 'play') {
    openPauseMenu()
  } else {
    pausePlayback()
  }
}

/** @param {boolean} isPlaying @param {number} [now] */
function resetYouTubeClock(isPlaying, now = performance.now()) {
  const mediaTimeMs = youtubePlayer?.getCurrentTimeMs() ?? editorState.positionMs
  youtubeClock = createMediaClock(mediaTimeMs, now, isPlaying)
}

/** @param {number} now */
function updateVideoDuration(now) {
  if (youtubePlayer === null || chart.youtubeVideoId === '' || videoDurationMs > 0 || now < nextVideoDurationPollAt) return
  nextVideoDurationPollAt = now + 250
  const durationMs = youtubePlayer.getDurationMs()
  if (durationMs <= 0) return
  videoDurationMs = durationMs
  videoSeekInput.max = String(durationMs)
  videoDurationOutput.textContent = formatTime(durationMs)
  videoSeek.hidden = false
  highwayBody.classList.add('has-duration')
}

function resetVideoDuration() {
  videoDurationMs = 0
  nextVideoDurationPollAt = 0
  videoSeekInput.max = '0'
  videoSeekInput.value = '0'
  videoDurationOutput.textContent = '--:--.---'
  videoSeek.hidden = true
  highwayBody.classList.remove('has-duration')
}

function seekFromVideoRange() {
  if (appMode !== 'editor' || youtubePlayer === null || videoDurationMs <= 0) return
  const positionMs = Math.max(0, Math.min(videoDurationMs, Math.round(Number(videoSeekInput.value))))
  editorState = { ...editorState, positionMs, selectedNote: null }
  youtubePlayer.seekToMs(positionMs)
  resetYouTubeClock(editorState.isPlaying)
}

/**
 * @param {string} state
 * @param {string} message
 * @param {boolean} isError
 * @param {boolean} [isRetryable]
 */
function setVideoStatus(state, message, isError, isRetryable = false) {
  getElement('#video-state').textContent = state
  const output = getElement('#video-message')
  output.textContent = message
  output.classList.toggle('error', isError)
  retryVideoButton.hidden = !isRetryable || chart.youtubeVideoId === ''
}

function updateGlobalTiming() {
  const bpm = Number(getInput('#global-bpm').value)
  const anchorMs = Number(getInput('#global-anchor').value)
  if (!Number.isFinite(bpm) || bpm <= 0 || !Number.isInteger(anchorMs)) return
  if (bpm === chart.globalTiming.bpm && anchorMs === chart.globalTiming.anchorMs) return
  recordHistory()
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
  recordHistory()
  rangeError.textContent = ''
  chart = candidate
  saveChart()
}

/** @param {KeyboardEvent} event */
function handleTapTempo(event) {
  if (event.code !== 'Tab' || event.repeat) return
  event.preventDefault()
  tapTimes = addTempoTap(tapTimes, performance.now())
  tapBpm = calculateTapBpm(tapTimes)
  getElement('#tap-bpm').textContent = tapBpm === null ? '-- BPM' : `${formatNumber(tapBpm)} BPM`
  getElement('#tap-message').textContent = tapBpm === null
    ? 'TAP AGAIN'
    : `${tapTimes.length} TAPS / READY`
  applyTapBpmButton.disabled = tapBpm === null
}

function applyTapTempo() {
  if (tapBpm === null) return
  const target = getSelect('#tap-target').value
  if (target === 'range') {
    const range = chart.timingRanges[0]
    if (range === undefined) {
      getElement('#tap-message').textContent = 'NO RANGE TO UPDATE'
      return
    }
    recordHistory()
    chart = {
      ...chart,
      timingRanges: [{ ...range, bpm: tapBpm }, ...chart.timingRanges.slice(1)],
    }
  } else {
    recordHistory()
    chart = { ...chart, globalTiming: { ...chart.globalTiming, bpm: tapBpm } }
  }
  syncChartInputs()
  saveChart()
  getElement('#tap-message').textContent = `APPLIED TO ${target.toUpperCase()}`
}

function exportChart() {
  const blob = new Blob([serializeChart(chart)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const baseName = chart.title
    .trim()
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '') || 'overbeats-chart'
  link.href = url
  link.download = `${baseName}.json`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
  setChartDataMessage(`EXPORTED / ${chart.notes.length} NOTES`, false)
}

async function importChart() {
  const file = chartFileInput.files?.[0]
  if (file === undefined) return

  const result = parseChartJson(await file.text())
  chartFileInput.value = ''
  if (!result.ok) {
    setChartDataMessage(result.errors.slice(0, 2).join(' / '), true)
    return
  }

  const existing = chartLibrary.charts.find(({ chart }) => chart.id === result.chart.id)
  if (existing !== undefined && !window.confirm(`Replace "${existing.chart.title}"?`)) {
    setChartDataMessage('IMPORT CANCELLED', false)
    return
  }

  recordHistory()
  chart = result.chart
  editorState = {
    ...editorState,
    positionMs: 0,
    selectedNote: null,
    isPlaying: false,
  }
  syncChartInputs()
  saveChart()
  if (chart.youtubeVideoId !== '') void cueYouTubeVideo(chart.youtubeVideoId)
  setChartDataMessage(`IMPORTED / ${chart.notes.length} NOTES`, false)
  closeLibrary()
}

function syncChartInputs() {
  getElement('#chart-title').textContent = chart.title
  videoSourceInput.value = chart.youtubeVideoId
  getInput('#global-bpm').value = String(chart.globalTiming.bpm)
  getInput('#global-anchor').value = String(chart.globalTiming.anchorMs)
  const range = chart.timingRanges[0]
  if (range === undefined) {
    getElement('#range-state').textContent = 'NONE'
    setRangeInputs({
      startMs: 0,
      endMs: 1_000,
      bpm: chart.globalTiming.bpm,
      anchorMs: 0,
    })
  } else {
    getElement('#range-state').textContent = 'ACTIVE'
    setRangeInputs(range)
  }
}

/** @param {string} message @param {boolean} isError */
function setChartDataMessage(message, isError) {
  chartDataMessage.textContent = message
  chartDataMessage.classList.toggle('error', isError)
}

function undo() {
  if (editorState.isPlaying) return
  const result = undoHistory(history, createSnapshot())
  if (result === null) return
  history = result.history
  restoreSnapshot(result.snapshot)
}

function redo() {
  if (editorState.isPlaying) return
  const result = redoHistory(history, createSnapshot())
  if (result === null) return
  history = result.history
  restoreSnapshot(result.snapshot)
}

function recordHistory() {
  history = commitHistory(history, createSnapshot())
}

/** @returns {EditorSnapshot} */
function createSnapshot() {
  return structuredClone({ chart, state: editorState })
}

/** @param {EditorSnapshot} snapshot */
function restoreSnapshot(snapshot) {
  chart = snapshot.chart
  editorState = { ...snapshot.state, isPlaying: false }
  syncChartInputs()
  saveChart()
  if (chart.youtubeVideoId !== '') void cueYouTubeVideo(chart.youtubeVideoId)
  else if (youtubePlayer !== null) {
    youtubePlayer.pause()
    resetVideoDuration()
    resetYouTubeClock(false)
  }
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
  if (!editorState.isPlaying && youtubePlayer !== null) {
    youtubePlayer.seekToMs(editorState.positionMs)
    youtubeClock = createMediaClock(editorState.positionMs, performance.now(), false)
  }
}

function saveChart() {
  chartLibrary = saveChartToLibrary(chartLibrary, chart, Date.now())
  persistLibrary()
  const output = getElement('#save-state')
  output.textContent = 'LOCAL / SAVED'
}

function createDefaultChart() {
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

function createSampleChart() {
  const sample = createDefaultChart()
  sample.title = 'Overbeats sample'
  sample.timingRanges = []
  sample.notes = [
    { timeMs: 1_000, lane: 0 },
    { timeMs: 1_333, lane: 1 },
    { timeMs: 1_667, lane: 0 },
    { timeMs: 2_000, lane: 1 },
    { timeMs: 2_167, lane: 0 },
    { timeMs: 2_333, lane: 1 },
    { timeMs: 2_500, lane: 0 },
    { timeMs: 2_667, lane: 1 },
  ]
  return sample
}

function persistLibrary() {
  localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(chartLibrary))
  localStorage.removeItem(STORAGE_KEY)
}

function openLibrary() {
  if (editorState.isPlaying) pausePlayback()
  renderLibrary()
  libraryView.hidden = false
  if (location.hash !== '#library') location.hash = 'library'
}

function closeLibrary() {
  libraryView.hidden = true
  setHashRoute(appMode, chart.id)
  canvas.focus()
}

function renderLibrary() {
  const entries = [...chartLibrary.charts].sort(
    (left, right) => right.updatedAt - left.updatedAt,
  )
  libraryList.replaceChildren(...entries.map((entry) => {
    const card = document.createElement('article')
    card.className = 'chart-card'
    card.classList.toggle('active', entry.chart.id === chart.id)
    const heading = document.createElement('h3')
    heading.textContent = entry.chart.title
    const source = document.createElement('span')
    source.textContent = entry.chart.youtubeVideoId || 'NO VIDEO'
    const updated = document.createElement('time')
    updated.dateTime = new Date(entry.updatedAt).toISOString()
    updated.textContent = new Date(entry.updatedAt).toLocaleString()
    const meta = document.createElement('div')
    meta.className = 'chart-meta'
    meta.append(source, updated)
    const actions = document.createElement('div')
    actions.className = 'chart-actions'
    actions.append(
      createChartAction('EDIT', 'primary', () => activateLibraryChart(entry.chart.id, false)),
      createChartAction('PLAY', '', () => activateLibraryChart(entry.chart.id, true)),
      createChartAction('DUPLICATE', '', () => duplicateLibraryChart(entry.chart.id)),
      createChartAction('EXPORT', '', () => exportLibraryChart(entry.chart)),
      createChartAction('DELETE', 'danger', () => deleteLibraryChart(entry.chart.id)),
    )
    card.append(heading, meta, actions)
    return card
  }))
}

/** @param {string} label @param {string} className @param {() => void} action */
function createChartAction(label, className, action) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  button.className = className
  button.addEventListener('click', action)
  return button
}

function createNewChart() {
  chart = createDefaultChart()
  chartLibrary = saveChartToLibrary(chartLibrary, chart, Date.now())
  resetEditorForChart()
  saveChart()
  closeLibrary()
}

/** @param {string} chartId @param {boolean} startPlay */
function activateLibraryChart(chartId, startPlay) {
  chartLibrary = selectChart(chartLibrary, chartId)
  chart = getActiveChart(chartLibrary)
  resetEditorForChart()
  persistLibrary()
  closeLibrary()
  if (startPlay) toggleAppMode()
}

/** @param {string} chartId */
function duplicateLibraryChart(chartId) {
  chartLibrary = duplicateChart(chartLibrary, chartId, crypto.randomUUID(), Date.now())
  chart = getActiveChart(chartLibrary)
  resetEditorForChart()
  persistLibrary()
  renderLibrary()
}

/** @param {string} chartId */
function deleteLibraryChart(chartId) {
  const target = chartLibrary.charts.find(({ chart }) => chart.id === chartId)
  if (target === undefined || chartLibrary.charts.length <= 1) return
  if (!window.confirm(`Delete "${target.chart.title}"?`)) return
  chartLibrary = deleteChart(chartLibrary, chartId)
  chart = getActiveChart(chartLibrary)
  resetEditorForChart()
  persistLibrary()
  renderLibrary()
}

/** @param {import('./chart/schema.js').Chart} target */
function exportLibraryChart(target) {
  const currentChart = chart
  chart = target
  exportChart()
  chart = currentChart
}

function resetEditorForChart() {
  history = createHistory()
  editorState = {
    ...editorState,
    positionMs: 0,
    selectedNote: null,
    isPlaying: false,
  }
  syncChartInputs()
  if (chart.youtubeVideoId !== '') void cueYouTubeVideo(chart.youtubeVideoId)
  else if (youtubePlayer !== null) {
    youtubePlayer.pause()
    resetYouTubeClock(false)
    setVideoStatus('NO VIDEO', 'READY FOR SOURCE', false)
  }
}

function applyHashRoute() {
  if (location.hash === '#library') {
    openLibrary()
    return
  }

  const match = /^#(editor|play)\/(.+)$/.exec(location.hash)
  if (match === null) {
    setHashRoute(appMode, chart.id)
    return
  }
  const chartId = decodeURIComponent(match[2])
  const selected = chartLibrary.charts.find(({ chart }) => chart.id === chartId)
  if (selected === undefined) {
    setHashRoute(appMode, chart.id)
    return
  }
  libraryView.hidden = true
  if (chart.id !== chartId) {
    chartLibrary = selectChart(chartLibrary, chartId)
    chart = getActiveChart(chartLibrary)
    resetEditorForChart()
    persistLibrary()
  }
  const requestedMode = match[1]
  if (requestedMode === 'play' && appMode !== 'play') toggleAppMode()
  else if (requestedMode === 'editor' && appMode === 'play') exitPlayMode()
}

/** @param {string} route @param {string} chartId */
function setHashRoute(route, chartId) {
  const hash = `#${route}/${encodeURIComponent(chartId)}`
  if (location.hash !== hash) location.hash = hash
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
function getSelect(selector) {
  const element = document.querySelector(selector)
  if (!(element instanceof HTMLSelectElement)) throw new Error(`Missing ${selector}`)
  return element
}

/** @param {string} selector */
function getInput(selector) {
  const element = document.querySelector(selector)
  if (!(element instanceof HTMLInputElement)) throw new Error(`Missing ${selector}`)
  return element
}

/** @param {string} selector */
function getButton(selector) {
  const element = document.querySelector(selector)
  if (!(element instanceof HTMLButtonElement)) throw new Error(`Missing ${selector}`)
  return element
}