import { describe, it, expect } from 'vitest'
import { youtubeId, youtubeLinks, youtubeStart } from './youtube.js'

describe('YouTube exercise links', () => {
  it('accepts only known hosts and complete video IDs', () => {
    for (const url of ['https://youtu.be/99QhMQoxmOk', 'youtube.com/watch?v=99QhMQoxmOk', 'https://m.youtube.com/shorts/99QhMQoxmOk', 'https://www.youtube-nocookie.com/embed/99QhMQoxmOk']) {
      expect(youtubeId(url)).toBe('99QhMQoxmOk')
    }
    for (const url of ['https://youtube.com.evil.test/watch?v=99QhMQoxmOk', 'javascript:alert(1)', 'https://user@youtube.com/watch?v=99QhMQoxmOk', 'https://youtube.com:8443/watch?v=99QhMQoxmOk', 'https://youtube.com/playlist?list=99QhMQoxmOk', 'https://youtu.be/x', null]) expect(youtubeId(url)).toBeNull()
  })
  it('extracts and deduplicates video references without treating other links as embeds', () => {
    expect(youtubeLinks('Squat: https://www.youtube.com/watch?v=99QhMQoxmOk; same: https://youtu.be/99QhMQoxmOk\nOther: https://example.org')).toEqual(['https://youtu.be/99QhMQoxmOk'])
  })
})

// N11 (backlog #1015): the moment a pasted link starts at, kept as whole seconds.
describe('youtubeStart', () => {
  it('reads t= and start= in seconds or in hours, minutes and seconds', () => {
    expect(youtubeStart('https://youtu.be/99QhMQoxmOk?t=90')).toBe(90)
    expect(youtubeStart('https://www.youtube.com/watch?v=99QhMQoxmOk&t=90s')).toBe(90)
    expect(youtubeStart('https://www.youtube.com/watch?v=99QhMQoxmOk&t=1m30s')).toBe(90)
    expect(youtubeStart('https://www.youtube.com/watch?v=99QhMQoxmOk&t=1h2m3s')).toBe(3723)
    expect(youtubeStart('https://www.youtube.com/embed/99QhMQoxmOk?start=45')).toBe(45)
    expect(youtubeStart('youtube.com/watch?v=99QhMQoxmOk#t=2m')).toBe(120)
  })
  it('is 0 without a start, with a broken one, or for a link that is not a video', () => {
    expect(youtubeStart('https://youtu.be/99QhMQoxmOk')).toBe(0)
    expect(youtubeStart('https://youtu.be/99QhMQoxmOk?t=abc')).toBe(0)
    expect(youtubeStart('https://youtu.be/99QhMQoxmOk?t=-5')).toBe(0)
    expect(youtubeStart('https://youtu.be/99QhMQoxmOk?t=999999')).toBe(0)
    expect(youtubeStart('https://example.com/?t=30')).toBe(0)
    expect(youtubeStart(null)).toBe(0)
  })
})
