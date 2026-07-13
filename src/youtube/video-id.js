const VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/

/** @param {string} input @returns {string | null} */
export function parseYouTubeVideoId(input) {
  const value = input.trim()
  if (VIDEO_ID_PATTERN.test(value)) return value

  let url
  try {
    url = new URL(value)
  } catch {
    return null
  }

  const hostname = url.hostname.toLowerCase().replace(/^www\./, '')
  let videoId = null
  if (hostname === 'youtu.be') {
    videoId = url.pathname.split('/')[1] ?? null
  } else if (hostname === 'youtube.com' || hostname === 'm.youtube.com') {
    if (url.pathname === '/watch') videoId = url.searchParams.get('v')
    else {
      const [, route, routeId] = url.pathname.split('/')
      if (route === 'embed' || route === 'shorts' || route === 'live') {
        videoId = routeId ?? null
      }
    }
  }

  return videoId !== null && VIDEO_ID_PATTERN.test(videoId) ? videoId : null
}