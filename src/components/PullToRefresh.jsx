import { useEffect, useRef, useState } from 'react'
import { buzzTick } from '../lib/haptics'
import { canRefresh, refreshAll } from '../lib/refresh'
import Icon from './Icon'

const TRIGGER = 72
const REST = 56

/**
 * Pull the top of a tab down to load it again. The listeners sit on the
 * scroller itself, so a sheet or screen opened over it never triggers this.
 */
export default function PullToRefresh({ scroller }) {
  const bubble = useRef(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    let start = null
    let pull = 0
    let running = false

    const draw = (y, settle) => {
      const b = bubble.current
      if (!b) return
      b.style.transition = settle ? 'transform 0.32s var(--ease-drawer), opacity 0.2s ease' : 'none'
      b.style.transform = `translate(-50%, ${y}px) rotate(${y * 3}deg)`
      b.style.opacity = String(Math.min(1, y / 40))
    }
    const down = (e) => {
      start = !running && el.scrollTop <= 0 && e.touches.length === 1 && canRefresh()
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false }
        : null
      pull = 0
    }
    const move = (e) => {
      if (!start) return
      const dx = e.touches[0].clientX - start.x
      const dy = e.touches[0].clientY - start.y
      if (!start.on) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        // Sideways belongs to the chips, upwards to the list.
        if (dy <= Math.abs(dx) || el.scrollTop > 0) {
          start = null
          return
        }
        start.on = true
      }
      if (e.cancelable) e.preventDefault()
      const next = Math.max(0, Math.min(110, dy * 0.5))
      if (next >= TRIGGER && pull < TRIGGER) buzzTick()
      pull = next
      draw(pull)
    }
    const up = async () => {
      if (!start?.on) return
      start = null
      if (pull < TRIGGER) return draw(0, true)
      running = true
      setBusy(true)
      draw(REST, true)
      await Promise.all([refreshAll(), new Promise((r) => setTimeout(r, 500))])
      running = false
      setBusy(false)
      draw(0, true)
    }
    const cancel = () => {
      if (start?.on) draw(0, true)
      start = null
    }

    el.addEventListener('touchstart', down, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', up)
    el.addEventListener('touchcancel', cancel)
    return () => {
      el.removeEventListener('touchstart', down)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', up)
      el.removeEventListener('touchcancel', cancel)
    }
  }, [scroller])

  return (
    <div ref={bubble} style={styles.bubble} role="status" aria-label={busy ? 'Refreshing' : undefined}>
      <Icon name="refresh" size={20} strokeWidth={2.4} className={busy ? 'spin' : undefined} />
    </div>
  )
}

const styles = {
  bubble: {
    position: 'absolute',
    zIndex: 25,
    top: 'calc(var(--inset-top) - 4px)',
    left: '50%',
    transform: 'translate(-50%, 0)',
    opacity: 0,
    width: 40,
    height: 40,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    background: 'var(--island)',
    boxShadow: 'var(--glass-edge), 0 6px 20px rgba(0, 0, 0, 0.6)',
    pointerEvents: 'none',
  },
}
