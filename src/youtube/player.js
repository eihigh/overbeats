export const YOUTUBE_PLAYER_STATE = {
  ended: 0,
  playing: 1,
  paused: 2,
  buffering: 3,
  cued: 5,
}

/**
 * @typedef {{
 *   playVideo: () => void,
 *   pauseVideo: () => void,
 *   cueVideoById: (videoId: string) => void,
 *   seekTo: (seconds: number, allowSeekAhead: boolean) => void,
 *   getCurrentTime: () => number,
 *   getDuration: () => number,
 *   destroy: () => void,
 * }} RawYouTubePlayer
 * @typedef {{
 *   play: () => void,
 *   pause: () => void,
 *   cue: (videoId: string) => void,
 *   seekToMs: (timeMs: number) => void,
 *   getCurrentTimeMs: () => number,
 *   getDurationMs: () => number,
 *   destroy: () => void,
 * }} YouTubePlayer
 * @typedef {{
 *   Player: new (element: string | HTMLElement, options: object) => RawYouTubePlayer,
 * }} YouTubeApi
 * @typedef {Window & {
 *   YT?: YouTubeApi,
 *   onYouTubeIframeAPIReady?: () => void,
 * }} YouTubeWindow
 */

/** @type {Promise<YouTubeApi> | null} */
let apiPromise = null

/** @param {RawYouTubePlayer} player @returns {YouTubePlayer} */
export function wrapYouTubePlayer(player) {
  return {
    play: () => player.playVideo(),
    pause: () => player.pauseVideo(),
    cue: (videoId) => player.cueVideoById(videoId),
    seekToMs: (timeMs) => player.seekTo(Math.max(0, timeMs) / 1_000, true),
    getCurrentTimeMs: () => Math.max(0, Math.round(player.getCurrentTime() * 1_000)),
    getDurationMs: () => {
      const duration = player.getDuration()
      return Number.isFinite(duration) ? Math.max(0, Math.round(duration * 1_000)) : 0
    },
    destroy: () => player.destroy(),
  }
}

/** @returns {Promise<YouTubeApi>} */
export function loadYouTubeIframeApi() {
  const scope = /** @type {YouTubeWindow} */ (window)
  if (scope.YT?.Player !== undefined) return Promise.resolve(scope.YT)
  if (apiPromise !== null) return apiPromise

  const promise = new Promise((resolve, reject) => {
    const previousReady = scope.onYouTubeIframeAPIReady
    scope.onYouTubeIframeAPIReady = () => {
      try {
        previousReady?.()
      } finally {
        if (scope.YT?.Player === undefined) {
          reject(new Error('YouTube IFrame API did not initialize'))
        } else {
          resolve(scope.YT)
        }
      }
    }

    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]')
    const script = existingScript instanceof HTMLScriptElement
      ? existingScript
      : document.createElement('script')
    if (existingScript !== script) {
      script.src = 'https://www.youtube.com/iframe_api'
      document.head.append(script)
    }
    script.addEventListener('error', () => reject(new Error('YouTube IFrame API failed to load')), { once: true })
  })
  apiPromise = promise.catch((error) => {
    apiPromise = null
    throw error
  })
  return apiPromise
}

/**
 * @param {string | HTMLElement} element
 * @param {{
 *   onStateChange?: (state: number) => void,
 *   onPlaybackRateChange?: (rate: number) => void,
 *   onError?: (code: number) => void,
 * }} [handlers]
 * @returns {Promise<YouTubePlayer>}
 */
export async function createYouTubePlayer(element, handlers = {}) {
  const api = await loadYouTubeIframeApi()
  return new Promise((resolve) => {
    new api.Player(element, {
      width: '100%',
      height: '100%',
      playerVars: {
        controls: 1,
        playsinline: 1,
        rel: 0,
      },
      events: {
        onReady: (/** @type {{ target: RawYouTubePlayer }} */ event) => resolve(wrapYouTubePlayer(event.target)),
        onStateChange: (/** @type {{ data: number }} */ event) => handlers.onStateChange?.(event.data),
        onPlaybackRateChange: (/** @type {{ data: number }} */ event) => handlers.onPlaybackRateChange?.(event.data),
        onError: (/** @type {{ data: number }} */ event) => handlers.onError?.(event.data),
      },
    })
  })
}