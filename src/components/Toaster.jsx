import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useExit } from '../lib/exit'
import { onToast } from '../lib/toast'
import { color, font } from '../theme'
import Icon from './Icon'

/** Short messages drop from the top edge, clear of the buttons being pressed. */
export default function Toaster() {
  const [item, setItem] = useState(null)
  useEffect(() => onToast(setItem), [])
  useEffect(() => {
    if (!item) return
    // Longer messages stay longer: about reading speed, never under 4 seconds.
    const t = setTimeout(() => setItem(null), Math.max(4000, item.message.length * 70))
    return () => clearTimeout(t)
  }, [item])

  // In <body>, because the page itself moves back when a screen opens over it.
  return createPortal(
    <div style={styles.wrap} role="status" aria-live="polite">
      {item && <Island key={item.id} item={item} onClose={() => setItem(null)} />}
    </div>,
    document.body,
  )
}

function Island({ item, onClose }) {
  const ref = useRef(null)
  useExit(ref, 'island')
  const good = item.tone === 'success'
  return (
    <button ref={ref} type="button" className="anim-island" style={styles.toast} onClick={onClose}>
      <Icon name={good ? 'check' : 'exclamation'} size={20} strokeWidth={2.4} style={{ color: good ? color.success : color.warning }} />
      <span style={{ minWidth: 0, whiteSpace: 'pre-line' }}>{item.message}</span>
    </button>
  )
}

const styles = {
  wrap: {
    position: 'fixed',
    left: 12,
    right: 12,
    top: 'calc(var(--inset-top) + 6px)',
    zIndex: 200,
    display: 'grid',
    justifyItems: 'center',
    pointerEvents: 'none',
  },
  toast: {
    ...font.subhead,
    gridArea: '1 / 1',
    pointerEvents: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    maxWidth: 480,
    minHeight: 50,
    padding: '12px 20px 12px 16px',
    border: 'none',
    borderRadius: 25,
    background: 'var(--island)',
    boxShadow: 'var(--glass-edge), 0 12px 40px rgba(0, 0, 0, 0.7)',
    color: color.text,
    fontWeight: 500,
    textAlign: 'left',
  },
}
