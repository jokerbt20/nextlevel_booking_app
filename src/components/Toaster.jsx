import { useEffect, useState } from 'react'
import { onToast } from '../lib/toast'
import { color, font, radius } from '../theme'
import Icon from './Icon'

export default function Toaster() {
  const [item, setItem] = useState(null)
  useEffect(() => onToast(setItem), [])
  useEffect(() => {
    if (!item) return
    // Longer messages stay longer: about reading speed, never under 4 seconds.
    const t = setTimeout(() => setItem(null), Math.max(4000, item.message.length * 70))
    return () => clearTimeout(t)
  }, [item])

  return (
    <div style={styles.wrap} role="status" aria-live="polite">
      {item && (
        <button key={item.id} type="button" className="anim-scrim" style={styles.toast} onClick={() => setItem(null)}>
          <Icon name={item.tone === 'success' ? 'check' : 'exclamation'} size={18} strokeWidth={2.2} />
          <span style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-line' }}>{item.message}</span>
        </button>
      )}
    </div>
  )
}

const styles = {
  wrap: {
    position: 'fixed',
    left: 16,
    right: 16,
    bottom: 'calc(var(--inset-bottom) + 84px)',
    zIndex: 200,
    display: 'flex',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  toast: {
    ...font.subhead,
    pointerEvents: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    maxWidth: 480,
    minHeight: 48,
    padding: '12px 16px',
    border: 'none',
    borderRadius: radius.md,
    background: color.text,
    color: color.bg,
    textAlign: 'left',
  },
}
