import { useEffect, useRef, useState } from 'react'
import { color, font, radius, size } from '../theme'
import Icon from './Icon'

/**
 * The top bar: title on the left, actions on the right in one glass capsule.
 * Once something scrolls under it, the large title shrinks and the content
 * fades out behind it.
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
      <header className="edge-top" data-scrolled={scrolled} style={styles.bar}>
        {onBack && (
          <button type="button" onClick={onBack} className="glass pressable" style={styles.lead} aria-label={`Back to ${backLabel}`}>
            <Icon name="chevronLeft" size={22} strokeWidth={2.4} />
          </button>
        )}
        {onClose && (
          <button type="button" onClick={onClose} className="glass pressable" style={styles.lead} aria-label={closeLabel}>
            <Icon name="xmark" size={20} strokeWidth={2.4} />
          </button>
        )}
        <h1 data-root={isRoot || undefined} style={isRoot ? styles.rootTitle : styles.title}>{title}</h1>
        {right && <div className="glass" style={styles.actions}>{right}</div>}
      </header>
    </>
  )
}

/** A text or icon button for the top bar. */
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
    gap: 12,
    minHeight: 'calc(var(--inset-top) + 64px)',
    padding: 'var(--inset-top) 16px 0',
  },
  rootTitle: { ...font.title1, fontSize: size.root, lineHeight: '40px', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  title: { ...font.title3, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  lead: {
    width: 46,
    height: 46,
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    borderRadius: radius.pill,
    color: color.text,
  },
  actions: { display: 'flex', alignItems: 'center', flexShrink: 0, borderRadius: radius.pill, padding: '0 2px' },
  barButton: {
    minHeight: 46,
    minWidth: 44,
    padding: '0 10px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'none',
    border: 'none',
    borderRadius: radius.pill,
    color: color.text,
    fontSize: font.headline.fontSize,
    fontWeight: 600,
  },
}
