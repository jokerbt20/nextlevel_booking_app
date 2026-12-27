/**
 * One-line messages that do not block the screen: a save that failed, a note
 * from the server. Anything that must be answered still uses confirm().
 */
let listener = null

export function toast(message, tone = 'danger') {
  listener?.({ id: Date.now() + Math.random(), message: String(message), tone })
}

export function onToast(fn) {
  listener = fn
  return () => {
    if (listener === fn) listener = null
  }
}
