import { useEffect } from 'react'

/**
 * Forms holding something typed but not saved. Anything that would close them
 * (Cancel, the back button, a tapped notification) asks first.
 */
const dirty = new Set()

export function useUnsaved(isDirty) {
  useEffect(() => {
    if (!isDirty) return
    const token = {}
    dirty.add(token)
    return () => dirty.delete(token)
  }, [isDirty])
}

/** True when nothing would be lost, or the person agreed to lose it. */
export const confirmLeave = () =>
  dirty.size === 0 || confirm('Leave without saving? What you changed here will be lost.')
