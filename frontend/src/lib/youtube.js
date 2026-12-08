
// Only a video ID crosses into the iframe URL; never embed an arbitrary exercise link.
export function youtubeId(value) {
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null
    const host = url.hostname.toLowerCase()
    const parts = url.pathname.split('/').filter(Boolean)
    const id = host === 'youtu.be' && parts.length === 1 ? parts[0]
      : ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(host)
        ? url.pathname === '/watch' ? url.searchParams.get('v')
          : ['embed', 'shorts', 'live'].includes(parts[0]) && parts.length === 2 ? parts[1] : null
        : null
    return /^[\w-]{11}$/.test(id || '') ? id : null
  } catch { return null }
}

// Where a pasted link starts (N11, backlog #1015): `t=90`, `t=90s`, `t=1m30s`, `t=1h2m3s` or
// `start=90`, in the query or after #. Whole seconds, at most a day; 0 when there is none, it is
// malformed, or the link is not a YouTube video. Only a number crosses into the player's URL.
const MAX_START = 86400
export function youtubeStart(value) {
  if (!youtubeId(value)) return 0
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value)
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
    const raw = url.searchParams.get('t') ?? url.searchParams.get('start') ?? hash.get('t') ?? hash.get('start')
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(String(raw ?? '').trim())
    if (!raw || !m) return 0
    const sec = (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0)
    return sec > 0 && sec <= MAX_START ? sec : 0
  } catch { return 0 }
}

export function youtubeLinks(notes = '') {
  return [...new Map((String(notes).match(/https?:\/\/[^\s<>";]+/g) || [])
    .map(url => [youtubeId(url), url]).filter(([id]) => id)).values()]
}

// "Watch on YouTube" on every exercise: a plain search for the exercise's English catalogue name
// plus "form" (a custom exercise searches its own name). No API, no key, nothing embedded: the
// address is only built here, and only opened after a tap (in the YouTube app where the phone
// has it). Null when there is no name to search for.
export function youtubeSearchUrl(ex) {
  if (!ex || ex.missing) return null
  const name = String(ex?.n || '').replace(/\s+/g, ' ').trim().slice(0, 100)
  if (!name) return null
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(name + ' form').replace(/%20/g, '+')
}
