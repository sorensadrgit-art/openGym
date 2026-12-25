// The age band that decides for whoever is using the app now (lib/age-policy.js effectiveBand):
// the account's while signed in, this device's otherwise. null: not answered yet, or the account's
// profile has not arrived on this device yet. bandPendingOf tells the two apart: only the first
// is asked.
import { useStore } from '../store/useStore.js'
import { bandPending, effectiveBand } from './age-policy.js'

export const bandPendingOf = st => bandPending({ state: st?.S?.ageBand, signedIn: !!st?.user, held: st?.sync?.held, own: st?.sync?.heldOwn })

export const ageBandOf = st => (bandPendingOf(st) ? null : effectiveBand({ state: st?.S?.ageBand, device: st?.ageDevice, signedIn: !!st?.user }))

export const useAgeBand = () => useStore(ageBandOf)

export const useBandPending = () => useStore(bandPendingOf)
