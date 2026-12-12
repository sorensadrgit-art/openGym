// The upload address (R14, ADR 0017), started by the app shell (App.jsx): a look a few seconds
// after start and whenever the app comes back to the screen, at most once every two minutes
// (lib/activity-inbox.js CHECK_GAP_MS). Nothing at all unless the server offers uploads and
// someone is signed in; the code that collects (lib/activity-inbox-run.js) loads only then.
import { useEffect } from 'react'

export function useActivityInbox(enabled) {
  useEffect(() => {
    if (!enabled) return
    let gone = false
    const go = () => {
      if (gone || (typeof document !== 'undefined' && document.hidden)) return
      import('./activity-inbox-run.js').then(m => { if (!gone) return m.checkInbox() }).catch(() => {})
    }
    const first = setTimeout(go, 5000)
    const vis = () => { if (!document.hidden) go() }
    document.addEventListener('visibilitychange', vis)
    return () => { gone = true; clearTimeout(first); document.removeEventListener('visibilitychange', vis) }
  }, [enabled])
}
