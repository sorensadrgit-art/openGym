// The same phone may be used by several IronVane profiles. Keep each library
// in its own namespace. This is local browser storage, not encrypted storage.
function currentProfile() {
  try {
    if (localStorage.getItem('gym_guest') === '1') return 'guest'
    // gym_owner can outlive a sign-out while an unsynced workout is pending.
    const owner = localStorage.getItem('gym_owner')
    const user = JSON.parse(localStorage.getItem('gym_user') || 'null')
    if (owner && user?.id != null && String(user.id) === owner) return 'user:' + encodeURIComponent(owner)
  } catch { /* Storage can be unavailable in a private window. */ }
  return 'visitor'
}
const profile = currentProfile()
export const studioKey = name => 'iv-motion:' + profile + ':' + name

// "Reset everything" (src/lib/studio-recordings.js) leaves the time here. A studio opened before it
// closes, and saves nothing more: closing finishes the recording in progress, which would come back.
const RESET_KEY = studioKey('kinelab_reset')
const lastReset = () => { try { return localStorage.getItem(RESET_KEY) } catch { return null } }
const resetAtStart = lastReset()
export const wasReset = () => lastReset() !== resetAtStart

let expired = false
function current() {
  return !expired && currentProfile() === profile && !wasReset()
}

export function requireProfile() {
  if (!current()) throw new Error('The active IronVane profile has changed.')
}

// Loaded by both studio entry points. An export can finish after the active
// profile changed in another tab, so the download path also checks synchronously.
if (typeof window !== 'undefined') {
  function checkProfile(event) {
    if (event.type === 'storage' && event.key !== null && !['gym_owner', 'gym_user', 'gym_guest', RESET_KEY].includes(event.key)) return
    if (current() && event.key !== null) return
    expired = true
    location.replace('../#/addons')
  }
  window.addEventListener('pageshow', checkProfile)
  window.addEventListener('storage', checkProfile)
}
