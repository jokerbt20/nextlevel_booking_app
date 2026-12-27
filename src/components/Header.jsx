import { useEffect, useRef, useState } from 'react'
import { color, font } from '../theme'
import Icon from './Icon'

/**
 * The top bar: title on the left, actions on the right, one row. It stays put
 * and gains a hairline once something has scrolled under it.
 *
 * Tab screens get the large title. Screens opened from another screen get a
 * back arrow (`onBack`) or, for a task you can abandon, a cross (`onClose`).
 */
export default function Header({ title, onBack, backLabel = 'Back', onClose, closeLabel = 'Cancel', right }) {
  const sentinel = useRef(null)
  const [scrolled, setScrolled] = useState(false)
  const isRoot = !onBack && !onClose

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting))
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div ref={sentinel} style={styles.sentinel} aria-hidden="true" />
      <header style={{ ...styles.bar, borderBottom: `1px solid ${scrolled ? 'var(--separator)' : 'transparent'}` }}>
        {onBack && (
          <button type="button" onClick={onBack} style={styles.lead} aria-label={`Back to ${backLabel}`}>
            <Icon name="chevronLeft" size={24} strokeWidth={2.2} />
          </button>
        )}
        {onClose && (
          <button type="button" onClick={onClose} style={styles.lead} aria-label={closeLabel}>
            <Icon name="xmark" size={22} strokeWidth={2.2} />
          </button>
        )}
        <h1 style={isRoot ? styles.rootTitle : styles.title}>{title}</h1>
        <div style={styles.actions}>{right}</div>
      </header>
    </>
  )
}

/** A text or icon button for the top bar, tinted with the accent. */
export function BarButton({ children, label, ...rest }) {
  return (
    <button type="button" aria-label={label} style={styles.barButton} {...rest}>
      {children}
    </button>
  )
}

const styles = {
  sentinel: { height: 1, marginBottom: -1, flexShrink: 0 },
  bar: {
    position: 'sticky',
    top: 0,
    zIndex: 20,
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    minHeight: 'calc(var(--inset-top) + 56px)',
    padding: 'var(--inset-top) 6px 0 6px',
    background: color.bg,
  },
  rootTitle: { ...font.title1, flex: 1, minWidth: 0, paddingLeft: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  title: { ...font.title3, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  lead: {
    width: 48,
    height: 48,
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'none',
    border: 'none',
    color: color.text,
  },
  actions: { display: 'flex', alignItems: 'center', flexShrink: 0 },
  barButton: {
    minHeight: 48,
    minWidth: 48,
    padding: '0 10px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'none',
    border: 'none',
    color: color.primary,
    fontSize: font.headline.fontSize,
    fontWeight: 600,
  },
}
