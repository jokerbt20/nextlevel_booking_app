import { useLayoutEffect } from 'react'

/**
 * Shrinks one line of text until it fits its box, for people who set large text
 * on the phone. `measure(el)` returns [room, needed] in pixels.
 */
export function useFit(ref, base, measure, deps) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      el.style.fontSize = `${base}px`
      const [room, needed] = measure(el)
      if (needed > room && room > 0) el.style.fontSize = `${(base * Math.max(0.6, room / needed) * 0.99).toFixed(2)}px`
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(el.parentElement)
    let alive = true
    document.fonts?.ready.then(() => alive && fit())
    return () => {
      alive = false
      observer.disconnect()
    }
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
}
