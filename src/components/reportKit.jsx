import { useRef } from 'react'
import { useFit } from '../lib/fit'
import { toDateKey } from '../utils/format'
import { color, font, radius, size } from '../theme'
import { Chip, ChipScroller } from './ui'

/* ── Period filter ─────────────────────────────────────────────────────────── */

export const PERIODS = [
  { key: 'month', label: 'This month' },
  { key: 'last', label: 'Last month' },
  { key: 'quarter', label: '3 months' },
  { key: 'year', label: 'This year' },
  { key: 'twelve', label: '12 months' },
]

/**
 * [from, to] as local date keys for a period. Periods run to the end of the
 * current month or year, so parties already booked ahead in it count as pipeline.
 */
export function periodRange(key) {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const k = (d) => toDateKey(d.toISOString())
  const endOfMonth = (yy, mm) => new Date(yy, mm + 1, 0)
  switch (key) {
    case 'last':
      return [k(new Date(y, m - 1, 1)), k(endOfMonth(y, m - 1))]
    case 'quarter':
      return [k(new Date(y, m - 2, 1)), k(endOfMonth(y, m))]
    case 'year':
      return [k(new Date(y, 0, 1)), k(new Date(y, 11, 31))]
    case 'twelve':
      return [k(new Date(y, m - 11, 1)), k(endOfMonth(y, m))]
    default:
      return [k(new Date(y, m, 1)), k(endOfMonth(y, m))]
  }
}

export function periodCaption(key) {
  const [from, to] = periodRange(key)
  const f = (s) => new Date(`${s}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  return `${f(from)} to ${f(to)}, ${to.slice(0, 4)}`
}

/** One row of period chips, above every chart it filters (never inside one). */
export function PeriodChips({ value, onChange }) {
  return <OptionChips label="Period" options={PERIODS} value={value} onChange={onChange} />
}

/** A one-of-many choice on a single sideways row. */
export function OptionChips({ label, options, value, onChange }) {
  return (
    <ChipScroller label={label} value={value}>
      {options.map((o) => (
        <Chip key={o.key} role="radio" active={o.key === value} count={o.count} alert={o.alert} onClick={() => onChange(o.key)}>
          {o.label}
        </Chip>
      ))}
    </ChipScroller>
  )
}

/* ── Figures ───────────────────────────────────────────────────────────────── */

/**
 * The one number a report is opened for, set large on the page itself. `share`
 * is the margin: it is drawn as how much of the money that came in was kept.
 */
export function Headline({ label, value, tone, share, shareLabel = 'margin', caption, children }) {
  const figure = useRef(null)
  useFit(figure, size.display, (el) => [el.clientWidth, el.scrollWidth], [value])
  return (
    <div>
      <p style={styles.label}>{label}</p>
      <p ref={figure} style={{ ...styles.value, ...(tone ? { color: tone } : {}) }}>{value}</p>
      {share != null && (
        <div style={styles.share} role="img" aria-label={`${Math.round(share)}% ${shareLabel}`}>
          <div style={{ flex: 1 }}>
            <Bar pct={Math.abs(share)} fill={share < 0 ? color.danger : 'var(--chart-profit)'} />
          </div>
          <span style={styles.shareText}>
            {Math.round(share)}% {shareLabel}
          </span>
        </div>
      )}
      {children && <div style={styles.sub}>{children}</div>}
      {caption && <p style={styles.caption}>{caption}</p>}
    </div>
  )
}

/** Supporting figures, two to a row, split by hairlines. */
export function Figures({ items }) {
  return (
    <dl style={styles.figures}>
      {items.map((it) => (
        <div key={it.label} style={styles.figure}>
          <dt style={font.footnote}>{it.label}</dt>
          <dd style={{ ...font.title3, ...(it.ink ? { color: it.ink } : {}) }}>{it.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A horizontal bar. `pct` is 0 to 100 of the track. */
export function Bar({ pct, fill, height = 8 }) {
  const w = Math.max(0, Math.min(100, pct || 0))
  return (
    <div style={{ ...styles.track, height }}>
      <span className="grow" style={{ display: 'block', width: `${w}%`, height: '100%', background: fill, borderRadius: radius.pill }} />
    </div>
  )
}

const styles = {
  label: { ...font.subhead, fontWeight: 600 },
  value: { ...font.display, fontSize: undefined, whiteSpace: 'nowrap', overflow: 'hidden' },
  share: { display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 },
  shareText: { fontSize: size.callout, fontWeight: 600, whiteSpace: 'nowrap' },
  sub: { ...font.subhead, color: color.text, marginTop: 8 },
  caption: { ...font.footnote, marginTop: 4 },

  figures: { display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 16 },
  figure: { borderTop: `1px solid ${color.border}`, padding: '10px 0' },

  track: { background: 'var(--track)', overflow: 'hidden', width: '100%', borderRadius: radius.pill },
}
