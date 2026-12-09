// A form over numbers kept in the store (the food, step and sleep targets): each field the person
// has changed holds what they typed, and the others show what is stored now. A sync from another
// device that lands mid-edit then neither wipes what is being typed nor leaves an untouched field
// showing an old number, and Save writes what the person sees. `clear` (after a save) hands every
// field back to the store.
import { useState } from 'react'

/**
 * `stored`: { field: text } as the store has it now. Returns `values` (what each field shows),
 * `edit(patch)` to keep typed text for one field or more, and `clear()`.
 */
export function useDraftFields(stored) {
  const [draft, setDraft] = useState({})
  return {
    values: { ...stored, ...draft },
    edit: patch => setDraft(d => ({ ...d, ...patch })),
    clear: () => setDraft({}),
  }
}
