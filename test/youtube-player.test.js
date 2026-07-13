import { describe, expect, it, vi } from 'vitest'

import { wrapYouTubePlayer } from '../src/youtube/player.js'

describe('YouTube player adapter', () => {
  it('converts between milliseconds and YouTube seconds', () => {
    const rawPlayer = createRawPlayer()
    rawPlayer.getCurrentTime.mockReturnValue(12.3456)
    rawPlayer.getDuration.mockReturnValue(123.4567)
    const player = wrapYouTubePlayer(rawPlayer)

    player.seekToMs(2_500)

    expect(rawPlayer.seekTo).toHaveBeenCalledWith(2.5, true)
    expect(player.getCurrentTimeMs()).toBe(12_346)
    expect(player.getDurationMs()).toBe(123_457)
  })

  it('forwards playback, cue, and destroy commands', () => {
    const rawPlayer = createRawPlayer()
    const player = wrapYouTubePlayer(rawPlayer)

    player.cue('dQw4w9WgXcQ')
    player.play()
    player.pause()
    player.destroy()

    expect(rawPlayer.cueVideoById).toHaveBeenCalledWith('dQw4w9WgXcQ')
    expect(rawPlayer.playVideo).toHaveBeenCalledOnce()
    expect(rawPlayer.pauseVideo).toHaveBeenCalledOnce()
    expect(rawPlayer.destroy).toHaveBeenCalledOnce()
  })
})

function createRawPlayer() {
  return {
    playVideo: vi.fn(),
    pauseVideo: vi.fn(),
    cueVideoById: vi.fn(),
    seekTo: vi.fn(),
    getCurrentTime: vi.fn(() => 0),
    getDuration: vi.fn(() => 0),
    destroy: vi.fn(),
  }
}