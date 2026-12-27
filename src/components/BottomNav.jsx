import { color, font, radius } from '../theme'
import Icon from './Icon'

/**
 * The tab bar: a glass capsule over the content, which fades out beneath it.
 * Tabs only navigate; nothing here performs an action. The count is something
 * that needs doing (Reports: products running low).
 *
 * Pages leave NAV_SPACE at their end, so the last row always clears it.
 */
export const NAV_SPACE = 'calc(max(var(--inset-bottom), 12px) + 84px)'

export default function BottomNav({ tab, setTab, items }) {
  const index = Math.max(0, items.findIndex((i) => i.key === tab))
  return (
    <nav style={styles.wrap} aria-label="Sections">
      <div className="glass" style={{ ...styles.bar, maxWidth: items.length * 92 + 8 }} role="tablist">
        <span
          className="thumb"
          aria-hidden="true"
          style={{ ...styles.thumb, width: `calc((100% - 8px) / ${items.length})`, transform: `translateX(${index * 100}%)` }}
        />
        {items.map((item) => {
          const active = tab === item.key
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.key)}
              aria-label={item.badge ? `${item.label}, ${item.badgeLabel ?? item.badge}` : undefined}
              style={{ ...styles.button, color: active ? color.text : color.muted }}
            >
              <span key={active ? 'on' : 'off'} className={active ? 'pop' : undefined} style={styles.glyph}>
                <Icon name={active ? item.iconActive : item.icon} size={24} strokeWidth={2} />
                {item.badge > 0 && <span style={styles.badge}>{item.badge > 99 ? '99+' : item.badge}</span>}
              </span>
              <span style={{ ...styles.label, fontWeight: active ? 650 : 500 }}>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

const styles = {
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    display: 'flex',
    justifyContent: 'center',
    padding: '32px 16px max(var(--inset-bottom), 12px)',
    background: 'linear-gradient(transparent, rgba(0, 0, 0, 0.82) 62%, #000)',
    pointerEvents: 'none',
  },
  bar: { position: 'relative', display: 'flex', width: '100%', padding: 4, borderRadius: 34, pointerEvents: 'auto' },
  thumb: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 30, background: 'rgba(255, 255, 255, 0.13)' },
  button: {
    position: 'relative',
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 56,
    background: 'transparent',
    border: 'none',
  },
  glyph: { position: 'relative', display: 'flex' },
  label: { ...font.caption, lineHeight: '15px', color: 'inherit', whiteSpace: 'nowrap' },
  badge: {
    ...font.caption,
    position: 'absolute',
    top: -7,
    left: 14,
    minWidth: 18,
    padding: '0 5px',
    borderRadius: radius.pill,
    background: color.warning,
    color: color.onPrimary,
    fontWeight: 700,
    lineHeight: '18px',
    textAlign: 'center',
  },
}
