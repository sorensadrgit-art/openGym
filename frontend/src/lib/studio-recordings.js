// KineLab Motion keeps what it records on this device, apart from the app's own state: the measured
// movement in localStorage, the camera video in IndexedDB (kinelab/src/sessions/). "Reset
// everything" deletes both for the profile in use. Other profiles on the device keep theirs, and
// the studio's settings stay.
//
// The namespace is kinelab/src/ironvane-profile.mjs's, copied: that file watches the page it is
// loaded in and sends it away when the profile changes (parity test: studio-recordings.test.js).
export function studioProfile(store = localStorage) {
  try {
    if (store.getItem('gym_guest') === '1') return 'guest'
    const owner = store.getItem('gym_owner')
    const user = JSON.parse(store.getItem('gym_user') || 'null')
    if (owner && user?.id != null && String(user.id) === owner) return 'user:' + encodeURIComponent(owner)
  } catch { /* private window */ }
  return 'visitor'
}

const VIDEOS = 'session_videos'

// Emptied rather than deleted: deleting a database waits for every tab that has it open.
function clearVideos(name) {
  if (typeof indexedDB === 'undefined') return Promise.resolve()
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name)
    let absent = false
    // Nothing was ever recorded: opening it must not leave an empty one behind.
    req.onupgradeneeded = () => { absent = true; req.transaction.abort() }
    // InvalidStateError: a private window without IndexedDB, where no video was ever stored.
    req.onerror = () => (absent || req.error?.name === 'InvalidStateError' ? resolve() : reject(req.error))
    req.onsuccess = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(VIDEOS)) { db.close(); resolve(); return }
      try {
        const tx = db.transaction(VIDEOS, 'readwrite')
        tx.objectStore(VIDEOS).clear()
        tx.oncomplete = () => { db.close(); resolve() }
        tx.onabort = tx.onerror = () => { db.close(); reject(tx.error) }
      } catch (e) { db.close(); reject(e) }
    }
  })
}

/** Deletes the active profile's KineLab recordings on this device. Rejects if a video could not go. */
export async function forgetStudioRecordings() {
  const base = 'iv-motion:' + studioProfile() + ':'
  const mine = k => k === base + 'kinelab_sessions_index_v1' || k.startsWith(base + 'kinelab_session_data_')
  // A studio open in another tab closes on this, rather than save what it is recording.
  localStorage.setItem(base + 'kinelab_reset', String(Date.now()))
  localStorage.removeItem(base + 'kinelab_reset')
  const keys = []
  for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i))
  keys.filter(k => k && mine(k)).forEach(k => localStorage.removeItem(k))
  await clearVideos(base + 'kinelab_motion_media_v1')
}
