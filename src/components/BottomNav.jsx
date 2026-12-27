import { color, font, radius } from '../theme'
import Icon from './Icon'

/**
 * The tab bar. It sits under the content rather than floating over it, so no row
 * is ever half hidden. Tabs only navigate; nothing here performs an action. The
 * count is something that needs doing (Reports: products running low).
 */
export default function BottomNav({ tab, setTab, items }) {
  return (
    <nav style={styles.wrap} aria-label="Sections">
      <div style={styles.bar} role="tablist">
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
              style={{ ...styles.button, color: active ? color.primaryDark : color.muted }}
            >
              <span style={{ ...styles.glyph, background: active ? color.primarySoft : 'transparent' }}>
                <Icon name={active ? item.iconActive : item.icon} size={24} strokeWidth={2} />
                {item.badge > 0 && <span style={styles.badge}>{item.badge > 99 ? '99+' : item.badge}</span>}
              </span>
              <span style={{ ...styles.label, fontWeight: active ? 700 : 500 }}>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

const styles = {
  wrap: {
    flexShrink: 0,
    background: color.bg,
    borderTop: `1px solid ${color.border}`,
    paddingBottom: 'var(--inset-bottom)',
  },
  bar: { display: 'flex', maxWidth: 560, margin: '0 auto' },
  button: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 60,
    background: 'transparent',
    border: 'none',
  },
  glyph: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 56,
    height: 30,
    borderRadius: radius.pill,
  },
  label: { ...font.caption, color: 'inherit' },
  badge: {
    ...font.caption,
    position: 'absolute',
    top: -4,
    left: '58%',
    minWidth: 18,
    padding: '0 5px',
    borderRadius: radius.pill,
    background: color.warning,
    color: color.onPrimary,
    fontWeight: 700,
    lineHeight: '18px',
    textAlign: 'center',
    boxShadow: '0 0 0 2px var(--bg)',
  },
}
