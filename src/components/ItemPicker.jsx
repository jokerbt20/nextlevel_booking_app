import { useMemo, useState } from 'react'
import { formatCurrency } from '../utils/format'
import { color, font, size } from '../theme'
import Icon from './Icon'
import { Button, Chip, ChipScroller, SearchField, Sheet, Stepper } from './ui'

/** Items with no category still need a tab, and "Друго" beats a blank one. */
const UNCATEGORISED = 'Друго'

/**
 * Pick food and drinks for a booking, grouped by category.
 *
 * A port of the web admin's ItemPickerDialog, and for the same reason it exists
 * there: listing every product flat with a stepper on each means scrolling past
 * twenty-odd rows to find one beer. Here the categories are tabs, tapping a row
 * adds one, and what has been chosen collects in a running list at the foot so
 * the whole order is visible without scrolling back up.
 *
 * Edits are held in a local draft and only handed back on confirm, so backing
 * out of the sheet cannot half-change an order.
 */
export default function ItemPicker({
  title,
  subtitle,
  items,
  quantities = {},
  showPrice = true,
  confirmLabel = 'Done',
  onConfirm,
  onClose,
}) {
  const [draft, setDraft] = useState(quantities)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')

  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items])

  const categories = useMemo(() => {
    const names = new Set()
    for (const item of items) names.add(item.categoryName?.trim() || UNCATEGORISED)
    return [...names].sort((a, b) => a.localeCompare(b))
  }, [items])

  // A search is a search of everything — narrowing it to the open tab would
  // hide the very row someone is hunting for.
  const term = search.trim().toLowerCase()
  const visible = items.filter((item) => {
    if (term) return item.name.toLowerCase().includes(term)
    if (!category) return true
    return (item.categoryName?.trim() || UNCATEGORISED) === category
  })

  function setQty(key, next) {
    setDraft((prev) => {
      const copy = { ...prev }
      if (next <= 0) delete copy[key]
      else copy[key] = next
      return copy
    })
  }

  const chosen = Object.entries(draft)
    .filter(([, qty]) => qty > 0)
    .map(([key, qty]) => ({ key, qty, item: byKey.get(key) }))
    .filter((c) => !!c.item)

  const total = chosen.reduce((sum, c) => sum + c.item.price * c.qty, 0)
  const totalItems = chosen.reduce((sum, c) => sum + c.qty, 0)

  // How many are chosen behind each tab, so picks made in one category stay
  // visible while browsing another.
  const countByCategory = new Map()
  for (const c of chosen) {
    const name = c.item.categoryName?.trim() || UNCATEGORISED
    countByCategory.set(name, (countByCategory.get(name) ?? 0) + c.qty)
  }

  return (
    <Sheet
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <div style={styles.footer}>
          <Button variant="neutral" style={{ flex: 1 }} onClick={onClose}>
            Cancel
          </Button>
          <Button style={{ flex: 2 }} onClick={() => onConfirm(draft)}>
            {totalItems > 0 ? `Add ${totalItems}` : confirmLabel}
          </Button>
        </div>
      }
    >
      {/* ── Category tabs ─────────────────────────────────────────── */}
      <ChipScroller label="Category" value={term ? 'search' : category}>
        <Chip
          role="radio"
          active={!category && !term}
          count={totalItems || undefined}
          onClick={() => {
            setCategory('')
            setSearch('')
          }}
        >
          All
        </Chip>
        {categories.map((name) => (
          <Chip
          role="radio"
            key={name}
            active={category === name && !term}
            count={countByCategory.get(name) || undefined}
            onClick={() => {
              setCategory(name)
              setSearch('')
            }}
          >
            {name}
          </Chip>
        ))}
      </ChipScroller>

      <SearchField value={search} onChange={setSearch} placeholder="Search items" style={{ margin: '12px 0 4px' }} />

      {/* ── The list ──────────────────────────────────────────────── */}
      <div className="cell-list">
        {visible.length === 0 && <p style={styles.empty}>No items here.</p>}
        {visible.map((item) => {
          const qty = draft[item.key] ?? 0
          return (
            <div key={item.key} style={styles.row}>
              {/* Tapping the row itself adds one — the fastest path for the
                  common case of "one more of that". */}
              <button type="button" style={styles.rowTap} onClick={() => setQty(item.key, qty + 1)}>
                <span style={{ ...font.body, fontWeight: qty > 0 ? 600 : 400 }}>{item.name}</span>
                <span style={styles.rowMeta}>
                  {showPrice ? formatCurrency(item.price) : ''}
                  {showPrice && item.stockNote ? ' · ' : ''}
                  {item.stockNote ?? ''}
                </span>
              </button>
              <Stepper value={qty} onChange={(n) => setQty(item.key, n)} />
            </div>
          )
        })}
      </div>

      {/* ── Running order ─────────────────────────────────────────── */}
      <div style={styles.basket}>
        <p style={styles.basketTitle}>Chosen</p>
        {chosen.length === 0 ? (
          <p style={styles.basketEmpty}>Nothing chosen yet.</p>
        ) : (
          <>
            {chosen.map(({ item, qty, key }) => (
              <div key={key} style={styles.basketRow}>
                <span style={styles.basketQty}>{qty}×</span>
                <span style={styles.basketName}>{item.name}</span>
                {showPrice && <span style={styles.basketPrice}>{formatCurrency(item.price * qty)}</span>}
                <button
                  type="button"
                  style={styles.remove}
                  aria-label={`Remove ${item.name}`}
                  onClick={() => setQty(key, 0)}
                >
                  <Icon name="xmark" size={18} strokeWidth={2.2} />
                </button>
              </div>
            ))}
            {showPrice && (
              <div style={styles.basketTotal}>
                <span style={{ color: color.muted }}>Total</span>
                <span style={{ fontWeight: 700, color: color.text }}>{formatCurrency(total)}</span>
              </div>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}

const styles = {
  footer: { display: 'flex', gap: 8, marginTop: 12 },
  empty: { ...font.subhead, textAlign: 'center', padding: '32px 0' },
  row: { display: 'flex', alignItems: 'center', gap: 12, minHeight: 64 },
  rowTap: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    textAlign: 'left',
    background: 'none',
    border: 'none',
    padding: '8px 0',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    color: color.text,
  },
  rowMeta: { ...font.footnote },

  basket: { marginTop: 8, paddingTop: 16, borderTop: `1px solid ${color.border}` },
  basketTitle: { ...font.title3 },
  basketEmpty: { ...font.subhead },
  basketRow: { display: 'flex', alignItems: 'center', gap: 8, minHeight: 48, marginRight: -14 },
  basketQty: { minWidth: 28, fontSize: size.body, fontWeight: 600, color: color.muted, flexShrink: 0 },
  basketName: { ...font.body, flex: 1, minWidth: 0 },
  basketPrice: { ...font.subhead, flexShrink: 0 },
  remove: {
    width: 48,
    height: 48,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'none',
    border: 'none',
    color: color.muted,
    flexShrink: 0,
  },
  basketTotal: { display: 'flex', justifyContent: 'space-between', borderTop: `1px solid ${color.border}`, padding: '12px 0', fontSize: size.body },
}
