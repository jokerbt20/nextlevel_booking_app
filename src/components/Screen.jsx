import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { useExit } from '../lib/exit'
import { color } from '../theme'

/**
 * A full-height screen on top of the one you came from. The screen underneath
 * stays mounted, which is what keeps its scroll position, search and calendar
 * month exactly where they were when you come back.
 *
 * `push` slides in from the side (go deeper); `modal` comes up from the bottom
 * (a task with its own Cancel). It covers the tab bar, so an unsaved form can
 * not be lost to a stray tap on a tab.
 */
export default function Screen({ kind = 'push', label, level = 1, children }) {
  const ref = useRef(null)
  useExit(ref, kind)
  return createPortal(
    <div
      ref={ref}
      className={kind === 'modal' ? 'layer layer-modal anim-modal' : 'layer layer-push anim-screen'}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      style={{ ...styles.screen, zIndex: 40 + level }}
    >
      <div style={styles.column}>{children}</div>
    </div>,
    document.body,
  )
}

const styles = {
  screen: { position: 'fixed', inset: 0, background: color.bg, overflowY: 'auto', overscrollBehavior: 'contain' },
  column: { maxWidth: 720, minHeight: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column' },
}
