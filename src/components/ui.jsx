import { cloneElement, isValidElement, useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useBackHandler } from '../lib/backStack'
import { reducedMotion, useExit } from '../lib/exit'
import { useFit } from '../lib/fit'
import { color, font, inkOn, radius, size } from '../theme'
import Icon from './Icon'

/* ── Structure ─────────────────────────────────────────────────────────────── */

/**
 * A titled group: the title sits on the page, its rows in one rounded card. A
 * card never holds another card. `icon` and `hue` mark the parts of a long form.
 */
export function Section({ title, icon, hue, action, footer, children, style, ...rest }) {
  return (
    <section className="section" {...rest}>
      {(title || action) && (
        <div style={styles.sectionHead}>
          {icon && (
            <span style={{ ...styles.sectionIcon, color: hue, background: `color-mix(in srgb, ${hue} 18%, transparent)` }}>
              <Icon name={icon} size={19} strokeWidth={2.1} />
            </span>
          )}
          <h2 style={styles.sectionTitle}>{title}</h2>
          {action && <div style={styles.sectionAction}>{action}</div>}
        </div>
      )}
      <div className="section-body" style={style}>
        {children}
      </div>
      {footer && <p style={styles.sectionFooter}>{footer}</p>}
    </section>
  )
}

/** Label on the left, value on the right. */
export function Row({ label, value, bold, color: valueColor }) {
  return (
    <div className="ios-row" style={styles.row}>
      <span style={styles.rowLabel}>{label}</span>
      <span
        style={{
          ...styles.rowValue,
          ...(bold ? styles.rowValueBold : {}),
          ...(valueColor ? { color: valueColor } : {}),
        }}
      >
        {value}
      </span>
    </div>
  )
}

/**
 * A tappable row that opens something: icon, title, optional detail, chevron.
 * `destructive` is the red row that ends a screen.
 */
export function ListRow({ icon, title, detail, onClick, disabled, destructive }) {
  return (
    <button
      type="button"
      className="ios-row cell-button bleed"
      disabled={disabled}
      onClick={onClick}
      style={{ ...styles.listRow, ...(destructive ? { color: color.danger } : {}), ...(disabled ? styles.off : {}) }}
    >
      {icon && <Icon name={icon} size={22} strokeWidth={1.9} style={{ color: destructive ? color.danger : color.muted }} />}
      <span style={styles.listTitle}>{title}</span>
      {detail != null && <span style={styles.listDetail}>{detail}</span>}
      {!destructive && <Icon name="chevronRight" size={16} strokeWidth={2.2} style={{ color: color.faint }} />}
    </button>
  )
}

/** Figures that sum up the list below them, in one line rather than three cards. */
export function Summary({ items }) {
  return (
    <div style={styles.summary}>
      {items.map((it) => (
        <span key={it.label} style={styles.summaryItem}>
          <b style={{ ...styles.summaryValue, color: it.tone ? color[it.tone] : color.text }}>{it.value}</b> {it.label}
        </span>
      ))}
    </div>
  )
}

/** A person's or staff member's initial on the colour the owner gave them. */
export function Avatar({ name, hex }) {
  return (
    <span aria-hidden="true" style={{ ...styles.avatar, background: hex || color.muted, color: inkOn(hex) }}>
      {(name ?? '?').slice(0, 1).toUpperCase()}
    </span>
  )
}

/** Previous month, the month, next month. */
export function MonthBar({ label, hint, onPrev, onNext, onLabel, labelDisabled, prevLabel, nextLabel }) {
  return (
    <div style={styles.monthBar}>
      <button type="button" style={styles.monthStep} onClick={onPrev} aria-label={prevLabel}>
        <Icon name="chevronLeft" size={22} strokeWidth={2.2} />
      </button>
      <button type="button" style={styles.monthLabel} onClick={onLabel} disabled={labelDisabled}>
        <span style={font.title3}>{label}</span>
        {hint && <span style={{ ...font.caption, color: color.primary }}>{hint}</span>}
      </button>
      <button type="button" style={styles.monthStep} onClick={onNext} aria-label={nextLabel}>
        <Icon name="chevronRight" size={22} strokeWidth={2.2} />
      </button>
    </div>
  )
}

/** A tinted panel for the one thing on a screen that needs reading first. */
export function Callout({ tone = 'warning', icon = 'exclamation', children, style, ...rest }) {
  const [ink, wash] = TONES[tone]
  return (
    <div data-callout="" style={{ ...styles.callout, background: wash, ...style }} {...rest}>
      {icon && <Icon name={icon} size={20} strokeWidth={2} style={{ color: ink, marginTop: 1 }} />}
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  )
}

/** Why something could not be done, next to where it was tried. */
export function InlineError({ children, style }) {
  if (!children) return null
  return (
    <p role="alert" style={{ ...styles.inlineError, ...style }}>
      {children}
    </p>
  )
}

/* ── Controls ──────────────────────────────────────────────────────────────── */

export function Field({ label, hint, error, children }) {
  const id = useId()
  // A single text field takes the label itself; a row of chips becomes a group.
  const isInput = isValidElement(children) && (children.type === Input || children.type === TextArea)
  return (
    <div data-error={error ? '' : undefined} style={{ flex: 1, minWidth: 0 }} role={isInput ? undefined : 'group'} aria-labelledby={isInput ? undefined : id}>
      {label &&
        (isInput ? (
          <label htmlFor={id} style={styles.label}>{label}</label>
        ) : (
          <span id={id} style={styles.label}>{label}</span>
        ))}
      {isInput ? cloneElement(children, { id }) : children}
      {error ? (
        <p style={styles.fieldError} role="alert">{error}</p>
      ) : hint ? (
        <p style={styles.fieldHint}>{hint}</p>
      ) : null}
    </div>
  )
}

export function Input({ style, invalid, icon, ...rest }) {
  const input = (
    <input
      className="field"
      aria-invalid={invalid || undefined}
      style={{ ...styles.input, ...(icon ? { paddingLeft: 44 } : {}), ...(invalid ? styles.inputInvalid : {}), ...style }}
      {...rest}
    />
  )
  if (!icon) return input
  return (
    <div style={styles.searchWrap}>
      {input}
      <Icon name={icon} size={19} strokeWidth={2} style={styles.searchIcon} />
    </div>
  )
}

export function TextArea({ style, ...rest }) {
  return (
    <textarea
      className="field"
      style={{ ...styles.input, minHeight: 96, resize: 'vertical', lineHeight: 1.4, ...style }}
      {...rest}
    />
  )
}

/** Search, at the top of a list. */
export function SearchField({ value, onChange, placeholder = 'Search', style }) {
  return (
    <div style={{ ...styles.searchWrap, ...style }}>
      <Icon name="search" size={17} strokeWidth={2.2} style={styles.searchIcon} />
      <input
        className="field"
        type="search"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        style={{ ...styles.searchInput, ...(value ? {} : { paddingRight: 16 }) }}
      />
      {value && (
        <button type="button" style={styles.searchClear} onClick={() => onChange('')} aria-label="Clear search">
          <Icon name="xmarkCircle" size={18} style={{ color: color.faint }} />
        </button>
      )}
    </div>
  )
}

/**
 * A choice in a set. Selected is always the same solid ink, on every screen.
 * `count` is how many things are behind it; `hex` is a package colour, which
 * shows as a dot and fills the chip when selected.
 */
export function Chip({ active, disabled, count, alert, hex, children, style, ...rest }) {
  const on = active ? (hex ? { background: hex, color: inkOn(hex) } : styles.chipActive) : {}
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={rest.role ? undefined : !!active}
      aria-checked={rest.role === 'radio' ? !!active : undefined}
      style={{ ...styles.chip, ...on, ...(disabled ? styles.chipDisabled : {}), ...style }}
      {...rest}
    >
      {hex && !active && <span style={{ ...styles.chipDot, background: hex }} />}
      {children}
      {count != null && (
        <span style={{ ...styles.chipCount, ...(alert && !active ? { color: color.warning, fontWeight: 700 } : {}) }}>{count}</span>
      )}
    </button>
  )
}

export function ChipRow({ children, style }) {
  return <div style={{ ...styles.chipRow, ...style }}>{children}</div>
}

/** Chips on one line that scrolls sideways, always keeping the chosen one in view. */
export function ChipScroller({ label, value, children }) {
  const row = useRef(null)
  const seen = useRef(false)
  useEffect(() => {
    const el = row.current
    const on = el?.querySelector('[aria-checked="true"], [aria-pressed="true"]')
    if (!on) return
    const target = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2
    el.scrollTo({ left: Math.max(0, target), behavior: seen.current && !reducedMotion() ? 'smooth' : 'auto' })
    seen.current = true
  }, [value])
  return (
    <div ref={row} className="no-scrollbar bleed" style={styles.chipScroller} role="radiogroup" aria-label={label}>
      {children}
    </div>
  )
}

/** Two to five views of the same thing; more than that go on two rows with `columns`. */
export function Segmented({ options, value, onChange, style, columns }) {
  const index = options.findIndex((o) => o.key === value)
  const perRow = columns ?? options.length
  const row = useRef(null)
  // With large text on the phone, all labels shrink together rather than collide.
  useFit(row, size.callout, widestLabel, [options.map((o) => o.label).join()])
  return (
    <div ref={row} role="tablist" style={{ ...styles.segmented, ...(columns ? { display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, borderRadius: radius.lg } : {}), ...style }}>
      {index >= 0 && (
        <span
          className="thumb"
          aria-hidden="true"
          style={{
            ...styles.segmentThumb,
            width: `calc((100% - 6px) / ${perRow})`,
            transform: `translate(${(index % perRow) * 100}%, ${Math.floor(index / perRow) * 100}%)`,
            ...(columns ? { bottom: 'auto', height: `calc((100% - 6px) / ${Math.ceil(options.length / columns)})` } : {}),
          }}
        />
      )}
      {options.map((o) => {
        const active = o.key === value
        return (
          <button
            key={o.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.key)}
            style={{ ...styles.segment, ...(active ? { color: color.text } : {}) }}
          >
            <span>{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** [room, needed] for whichever label is tightest in its share of the row. */
function widestLabel(row) {
  const buttons = [...row.querySelectorAll('button')]
  return [buttons[0].clientWidth - 12, Math.max(...buttons.map((b) => b.firstElementChild.offsetWidth))]
}

/** − 3 + quantity control. `readOnly` renders just the number. */
export function Stepper({ value, onChange, min = 0, max = Infinity, readOnly }) {
  if (readOnly) return <span style={styles.stepperValue}>{value}</span>
  const canDec = value > min
  const canAdd = value < max
  return (
    <div style={styles.stepper}>
      <button
        type="button"
        aria-label="Decrease"
        disabled={!canDec}
        onClick={() => onChange(value - 1)}
        style={{ ...styles.stepperButton, ...(canDec ? {} : styles.stepperOff) }}
      >
        <Icon name="minus" size={16} strokeWidth={2.4} />
      </button>
      <span
        aria-live="polite"
        style={{ ...styles.stepperValue, color: value > 0 ? color.text : color.muted }}
      >
        <span key={value} className="tick">{value}</span>
      </span>
      <button
        type="button"
        aria-label="Increase"
        disabled={!canAdd}
        onClick={() => onChange(value + 1)}
        style={{ ...styles.stepperButton, ...(canAdd ? { color: color.primary } : styles.stepperOff) }}
      >
        <Icon name="plus" size={16} strokeWidth={2.4} />
      </button>
    </div>
  )
}

// One filled style, for the one most likely action. Everything else is tinted
// or plain, so a screen never has two buttons shouting at once.
const BUTTON_VARIANT = {
  primary: { background: color.cta, color: color.onPrimary },
  tinted: { background: color.surfaceMuted, color: color.text },
  success: { background: color.successSoft, color: color.success },
  danger: { background: color.dangerSoft, color: color.danger },
  neutral: { background: color.surfaceMuted, color: color.text },
  ghost: { background: 'transparent', color: color.primary },
  // On a tinted panel, where a grey fill would look disabled.
  quiet: { background: 'color-mix(in srgb, var(--label) 9%, transparent)', color: color.text },
}

export function Button({ variant = 'primary', size, full, disabled, children, style, ...rest }) {
  return (
    <button
      className="pressable"
      disabled={disabled}
      style={{
        ...styles.button,
        ...(size === 'small' ? styles.buttonSmall : {}),
        ...BUTTON_VARIANT[variant],
        ...(full ? { width: '100%' } : {}),
        ...(disabled ? styles.off : {}),
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  )
}

const TONES = {
  slate: [color.muted, color.surfaceMuted],
  success: [color.success, color.successSoft],
  warning: [color.warning, color.warningSoft],
  danger: [color.danger, color.dangerSoft],
  primary: [color.primaryDark, color.primarySoft],
}

export function Badge({ tone = 'slate', children, style }) {
  const [ink, wash] = TONES[tone] ?? TONES.slate
  return <span style={{ ...styles.badge, color: ink, background: wash, ...style }}>{children}</span>
}

/** A package name with the colour the owner gave it on the web admin. */
export function PackageName({ name, accent, style }) {
  return (
    <span style={{ ...styles.packageName, ...style }}>
      <span style={{ ...styles.packageDot, background: accent || color.faint }} />
      {name ?? 'No package'}
    </span>
  )
}

/* ── Overlays ──────────────────────────────────────────────────────────────── */

/**
 * Bottom sheet. Taps on the scrim close it; taps inside do not.
 *
 * Every sheet in the app goes through here, so registering the back handler in
 * one place is what makes the hardware back button dismiss any of them.
 *
 * Rendered into <body> through a portal: a sheet opened from deep inside a
 * screen must cover the viewport, and any transformed ancestor (an entrance
 * animation, a modal) would otherwise pin it to the bottom of that screen.
 */
export function Sheet({ title, subtitle, onClose, children, footer }) {
  useBackHandler(onClose)
  const scrim = useRef(null)
  const panel = useRef(null)
  useExit(scrim, 'sheet')
  const drag = useDragToClose(panel, onClose)
  return createPortal(
    <div ref={scrim} className="scrim anim-scrim" style={styles.scrim} onClick={onClose}>
      <div
        ref={panel}
        className="sheet anim-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        style={styles.sheet}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={styles.sheetHead} {...drag}>
          <span style={styles.sheetHandle} aria-hidden="true" />
          <div style={{ flex: 1, minWidth: 0 }}>
            {title && <p style={styles.sheetTitle}>{title}</p>}
            {subtitle && <p style={styles.sheetSubtitle}>{subtitle}</p>}
          </div>
          <button type="button" style={styles.sheetClose} onClick={onClose} aria-label="Close">
            <Icon name="xmark" size={20} strokeWidth={2.2} />
          </button>
        </div>
        <div style={styles.sheetBody}>{children}</div>
        {footer}
      </div>
    </div>,
    document.body,
  )
}

/** Pull the top of a sheet down to put it away. A short pull springs back. */
function useDragToClose(panel, onClose) {
  const from = useRef(null)
  const move = (y) => {
    panel.current.style.transform = y > 0 ? `translateY(${y}px)` : ''
  }
  const end = (e) => {
    if (!from.current) return
    const y = e.clientY - from.current.y
    const speed = y / Math.max(1, e.timeStamp - from.current.t)
    from.current = null
    const el = panel.current
    const settle = () => {
      el.style.transition = 'transform 0.32s var(--ease-drawer)'
      el.style.transform = ''
    }
    if (e.type === 'pointerup' && (y > 120 || (y > 24 && speed > 0.5))) {
      onClose()
      // A sheet that chose to stay open comes back up.
      setTimeout(settle, 60)
    } else settle()
  }
  return {
    onPointerDown: (e) => {
      if (e.target.closest('button')) return
      from.current = { y: e.clientY, t: e.timeStamp }
      panel.current.style.transition = 'none'
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: (e) => from.current && move(e.clientY - from.current.y),
    onPointerUp: end,
    onPointerCancel: end,
  }
}

/* ── Feedback ──────────────────────────────────────────────────────────────── */

export function EmptyState({ icon = 'calendar', title, detail, action }) {
  return (
    <div style={styles.empty}>
      <div style={styles.emptyIcon}>
        <Icon name={icon} size={32} strokeWidth={1.6} />
      </div>
      <p style={styles.emptyTitle}>{title}</p>
      {detail && <p style={styles.emptyDetail}>{detail}</p>}
      {action && <div style={{ marginTop: 18 }}>{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }) {
  return (
    <EmptyState
      icon="exclamation"
      title="This didn’t load"
      detail={message}
      action={
        onRetry && (
          <Button variant="tinted" size="small" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  )
}

/** Placeholder rows in the shape of the list that is on its way. */
export function SkeletonList({ count = 4 }) {
  return (
    <div className="cell-list" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" style={{ ...styles.skeletonRow, animationDelay: `${i * 90}ms` }}>
          <span style={{ ...styles.skeletonBar, width: 38, height: 16 }} />
          <span style={{ flex: 1 }}>
            <span style={{ ...styles.skeletonBar, width: `${62 - (i % 3) * 9}%`, height: 15 }} />
            <span style={{ ...styles.skeletonBar, width: `${44 + (i % 2) * 10}%`, height: 12, marginTop: 9 }} />
          </span>
          <span style={{ ...styles.skeletonBar, width: 64, height: 15 }} />
        </div>
      ))}
    </div>
  )
}

const styles = {
  sectionHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 28, margin: '0 4px 8px' },
  sectionIcon: { width: 32, height: 32, borderRadius: radius.sm, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  sectionTitle: { ...font.title3, flex: 1, minWidth: 0 },
  sectionAction: { flexShrink: 0, whiteSpace: 'nowrap' },
  sectionFooter: { ...font.footnote, padding: '8px 4px 0' },

  row: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, padding: '12px 0' },
  rowLabel: { ...font.body, color: color.muted, flexShrink: 0 },
  rowValue: { ...font.body, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' },
  rowValueBold: { fontWeight: 600 },

  listRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    width: 'calc(100% + 32px)',
    minHeight: 58,
    padding: '8px 16px',
    background: 'transparent',
    border: 'none',
    textAlign: 'left',
    color: color.text,
  },
  listTitle: { flex: 1, minWidth: 0, fontSize: size.body, fontWeight: 500 },
  listDetail: { fontSize: size.callout, color: color.muted, flexShrink: 0 },
  off: { opacity: 0.45 },

  summary: { display: 'flex', flexWrap: 'wrap', gap: '4px 20px' },
  summaryItem: { ...font.subhead },
  summaryValue: { fontSize: size.title, fontWeight: 700 },

  avatar: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    fontSize: size.body,
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  monthBar: { display: 'flex', alignItems: 'center', margin: '0 -12px' },
  monthStep: {
    width: 48,
    height: 48,
    flexShrink: 0,
    border: 'none',
    background: 'none',
    color: color.primary,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    border: 'none',
    background: 'none',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },

  callout: { display: 'flex', gap: 12, padding: 16, borderRadius: radius.lg },
  inlineError: { ...font.subhead, color: color.danger, background: color.dangerSoft, borderRadius: radius.md, padding: '12px 14px' },

  label: { ...font.overline, display: 'block', marginBottom: 6 },
  input: {
    width: '100%',
    minHeight: 48,
    background: color.surfaceMuted,
    color: color.text,
    borderRadius: radius.md,
    padding: '12px 14px',
    fontSize: size.body,
    border: 'none',
  },
  inputInvalid: { background: color.dangerSoft, boxShadow: `inset 0 0 0 1.5px ${color.danger}` },
  fieldHint: { ...font.footnote, marginTop: 6 },
  fieldError: { ...font.footnote, color: color.danger, marginTop: 6, fontWeight: 600 },

  searchWrap: { position: 'relative', display: 'flex', alignItems: 'center' },
  searchIcon: { position: 'absolute', left: 14, color: color.muted, pointerEvents: 'none' },
  searchInput: {
    width: '100%',
    minHeight: 48,
    background: color.surfaceMuted,
    color: color.text,
    border: 'none',
    borderRadius: radius.pill,
    padding: '8px 48px 8px 42px',
    fontSize: size.body,
    WebkitAppearance: 'none',
    appearance: 'none',
  },
  searchClear: {
    position: 'absolute',
    right: 0,
    width: 48,
    height: 48,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'none',
    border: 'none',
  },

  chipRow: { display: 'flex', gap: 8, flexWrap: 'wrap' },
  chipScroller: { position: 'relative', display: 'flex', gap: 8, overflowX: 'auto', padding: '0 16px' },
  chip: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 44,
    padding: '0 16px',
    borderRadius: radius.pill,
    background: color.surfaceMuted,
    border: 'none',
    color: color.text,
    fontWeight: 600,
    fontSize: size.callout,
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  chipActive: { background: color.text, color: color.bg },
  chipDisabled: { color: color.muted, textDecoration: 'line-through', opacity: 0.7 },
  chipDot: { width: 10, height: 10, borderRadius: radius.pill, flexShrink: 0 },
  chipCount: { fontWeight: 500, opacity: 0.8 },

  segmented: { position: 'relative', display: 'flex', background: color.surfaceMuted, padding: 3, borderRadius: radius.pill },
  segmentThumb: { position: 'absolute', top: 3, bottom: 3, left: 3, borderRadius: radius.pill, background: 'var(--segment-thumb)', boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)' },
  segment: {
    position: 'relative',
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    padding: '0 2px',
    borderRadius: radius.pill,
    background: 'transparent',
    border: 'none',
    color: color.muted,
    fontWeight: 600,
    fontSize: 'inherit',
    whiteSpace: 'nowrap',
  },

  stepper: { display: 'flex', alignItems: 'center', flexShrink: 0, background: color.surfaceMuted, borderRadius: radius.pill },
  stepperButton: {
    width: 44,
    height: 44,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'transparent',
    border: 'none',
    color: color.text,
  },
  stepperOff: { color: color.faint },
  stepperValue: { minWidth: 24, textAlign: 'center', fontWeight: 700, fontSize: size.body },

  button: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    border: 'none',
    borderRadius: radius.pill,
    padding: '0 20px',
    fontWeight: 600,
    fontSize: size.body,
  },
  buttonSmall: { minHeight: 44, padding: '0 16px', fontSize: size.callout },

  badge: {
    ...font.caption,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: '3px 8px',
    borderRadius: radius.sm,
    fontWeight: 600,
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  packageName: { display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' },
  packageDot: { width: 9, height: 9, borderRadius: radius.pill, flexShrink: 0 },

  scrim: {
    position: 'fixed',
    inset: 0,
    background: 'var(--scrim)',
    zIndex: 100,
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  sheet: {
    background: color.surface,
    width: '100%',
    maxWidth: 560,
    maxHeight: 'calc(100% - var(--inset-top) - 24px)',
    display: 'flex',
    flexDirection: 'column',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: '0 16px calc(var(--inset-bottom) + 16px)',
  },
  sheetHandle: { position: 'absolute', top: 8, left: '50%', marginLeft: -19, width: 38, height: 5, borderRadius: radius.pill, background: 'var(--grabber)' },
  // Nothing else uses this area, so a drag here can only mean the sheet.
  sheetHead: { position: 'relative', display: 'flex', alignItems: 'flex-start', gap: 12, margin: '0 -16px', padding: '20px 16px 0', touchAction: 'none', flexShrink: 0 },
  sheetTitle: { ...font.title2, fontSize: size.sheet, lineHeight: '28px', paddingTop: 6 },
  sheetSubtitle: { ...font.subhead, marginTop: 2 },
  sheetClose: {
    width: 44,
    height: 44,
    background: color.surfaceMuted,
    border: 'none',
    borderRadius: radius.pill,
    color: color.text,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // The side padding leaves room for a focus ring inside the scroll area.
  sheetBody: { overflowY: 'auto', margin: '12px -16px 0', padding: '0 16px', flex: 1, minHeight: 0 },

  empty: { textAlign: 'center', padding: '56px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center' },
  emptyIcon: { color: color.faint, marginBottom: 12 },
  emptyTitle: { ...font.title3 },
  emptyDetail: { ...font.subhead, marginTop: 4, maxWidth: 300 },

  skeletonRow: { display: 'flex', alignItems: 'center', gap: 14, minHeight: 68 },
  skeletonBar: { display: 'block', background: color.surfaceMuted, borderRadius: radius.sm },
}
