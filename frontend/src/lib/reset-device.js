// "Reset everything", the part outside the app's own state: what this device keeps beside it. The
// dialog in views/Settings.jsx lists each of these, so one added here is added there too.
import { loadConfig } from './webdav.js'
import { forgetWebdav, webdavView } from './webdav-run.js'
import { loadLink, nutritionProfileKey, unlink as unlinkNutrition } from './sister-nutrition.js'
import { forgetStudioRecordings } from './studio-recordings.js'

/** Whether the WebDAV settings here are another profile's: those are not this one's to delete. */
export const webdavIsForeign = () => webdavView()?.foreign === true

/** Resolves true when all of it is gone, false when something could not be deleted. */
export async function forgetDeviceData() {
  const foreign = webdavIsForeign()
  // Signed in with no key to look under: the link cannot be reached, so it is not said to be gone.
  const unreachable = !nutritionProfileKey() && !!localStorage.getItem('gym_user')
  const done = await Promise.allSettled([
    foreign ? null : forgetWebdav(),
    unlinkNutrition(),
    forgetStudioRecordings(),
  ])
  // Which of the plan's folders were open, by name (lib/routine-folders.js).
  localStorage.removeItem('og_plan_folders')
  // These two swallow a storage that refuses, so what is left is looked at.
  return done.every(r => r.status === 'fulfilled') && !unreachable && !loadLink() && (foreign || !loadConfig())
}
