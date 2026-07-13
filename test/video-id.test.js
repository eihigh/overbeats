import { describe, expect, it } from 'vitest'

import { parseYouTubeVideoId } from '../src/youtube/video-id.js'

describe('parseYouTubeVideoId', () => {
  const videoId = 'dQw4w9WgXcQ'

  it('accepts a bare video ID', () => {
    expect(parseYouTubeVideoId(`  ${videoId}  `)).toBe(videoId)
  })

  it.each([
    `https://www.youtube.com/watch?v=${videoId}`,
    `https://m.youtube.com/watch?v=${videoId}&feature=share`,
    `https://youtu.be/${videoId}?t=12`,
    `https://www.youtube.com/embed/${videoId}`,
    `https://youtube.com/shorts/${videoId}`,
    `https://youtube.com/live/${videoId}`,
  ])('extracts the video ID from %s', (url) => {
    expect(parseYouTubeVideoId(url)).toBe(videoId)
  })

  it.each([
    '',
    'not-a-video-id',
    'https://example.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com/watch?v=too-short',
    'https://notyoutube.com/embed/dQw4w9WgXcQ',
  ])('rejects invalid input %s', (input) => {
    expect(parseYouTubeVideoId(input)).toBeNull()
  })
})