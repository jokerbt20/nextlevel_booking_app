import { useEffect, useState } from 'react'
import {
  deleteConsumptionLine,
  getAvailableProducts,
  getBookingConsumption,
  recordBookingConsumption,
} from '../api/consumption'
import { formatCurrency, formatQuantity } from '../utils/format'
import Header from '../components/Header'
import Icon from '../components/Icon'
import { useBackHandler } from '../lib/backStack'
import ItemPicker from '../components/ItemPicker'
import Screen from '../components/Screen'
import { toast } from '../lib/toast'
import { Button, Callout, ErrorState, Section, SkeletonList } from '../components/ui'
import { color, font, size } from '../theme'

/**
 * "Drinks & snacks" — what was actually consumed at this birthday, as opposed
 * to what was ordered when it was booked.
 *
 * The two sides post the same movement with a different billing mode, and that
 * mode is the only thing separating them:
 *
 *   Kids   → 'included'. Stock drops and the line costs what the supplier
 *            charged, but it earns nothing: the package price is already the
 *            revenue for it, so billing it again would double-count.
 *   Adults → 'extra'. Stock drops, the line costs the same, and it is sold at
 *            its list price on top.
 *
 * Recording nothing here is why the business report calls a booking's profit
 * overstated — the drinks came out of stock whether or not anyone typed them in.
 */
export default function ConsumptionScreen({ booking, onBack, onChanged }) {
  const [products, setProducts] = useState([])
  const [consumption, setConsumption] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [picker, setPicker] = useState(null) // 'included' | 'extra' while open

  async function load() {
    setError(null)
    try {
      const [available, recorded] = await Promise.all([
        getAvailableProducts(booking.id),
        getBookingConsumption(booking.id),
      ])
      setProducts(available)
      setConsumption(recorded)
    } catch (err) {
      if (consumption) toast(err.message)
      else setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [booking.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Back returns to the booking. The picker sheet registers after this one, so
  // while it is open back closes the sheet rather than leaving the screen.
  useBackHandler(onBack)

  // The picker keys on strings; the API wants product ids, so the key is the id.
  const pickable = products.map((p) => ({
    key: String(p.id),
    name: p.name,
    price: p.defaultSellPrice ?? 0,
    categoryName: p.categoryName,
    // "0 left" on a pizza is noise, not information — only stocked goods say.
    stockNote: p.isStockTracked
      ? `${formatQuantity(p.quantityOnHand, p.baseUnit)} ${p.quantityOnHand < 0 ? 'on the books' : 'left'}${p.isLowStock ? ', low' : ''}`
      : null,
  }))

  async function addMany(quantities, billingMode) {
    const lines = Object.entries(quantities)
      .filter(([, qty]) => qty > 0)
      .map(([key, qty]) => ({
        productId: Number(key),
        quantity: qty,
        billingMode,
        // Null lets the server price each line from the product's list price.
        unitSellPrice: null,
      }))
    if (lines.length === 0) return

    setBusy(true)
    try {
      const result = await recordBookingConsumption(booking.id, lines)
      await load()
      onChanged?.()
      // Overselling succeeds and warns rather than failing — surface it.
      if (result?.warnings?.length) toast(result.warnings.join('\n'))
    } catch (err) {
      toast(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(movementId, name) {
    if (!confirm(`Remove ${name}? The stock it took is returned.`)) return
    setBusy(true)
    try {
      await deleteConsumptionLine(booking.id, movementId)
      await load()
      onChanged?.()
    } catch (err) {
      toast(err.message)
    } finally {
      setBusy(false)
    }
  }

  const customer = [booking.customerName, booking.customerLastName].filter(Boolean).join(' ')

  if (isLoading || error) {
    return (
      <Screen level={2} label="Drinks & snacks">
        <Header title="Drinks & snacks" onBack={onBack} backLabel="Booking" />
        <div style={styles.container}>
          {isLoading ? <SkeletonList count={4} /> : <ErrorState message={error} onRetry={load} />}
        </div>
      </Screen>
    )
  }

  const lines = consumption?.lines ?? []
  const includedLines = lines.filter((l) => l.billingMode === 'included')
  // 'billed' pre-paid add-ons are never entered here, but older bookings may
  // carry them, so they sit with the adults' lines rather than disappearing.
  const chargedLines = lines.filter((l) => l.billingMode !== 'included')
  const chargedTotal = chargedLines.reduce((sum, l) => sum + (l.total ?? 0), 0)

  return (
    <Screen level={2} label="Drinks & snacks">
      <Header title="Drinks & snacks" onBack={onBack} backLabel="Booking" />
      <div style={styles.container}>
        <p style={styles.intro}>
          What was actually eaten and drunk at {customer || 'this party'}. Recording it takes the
          stock and keeps the profit figures right.
        </p>

        <Section
          title="Kids, included in the package"
          action={includedLines.length > 0 ? <span style={font.subhead}>{includedLines.length}</span> : null}
        >
          <p style={styles.hint}>Not charged to the customer, but still counted as a cost.</p>
          <Button variant="tinted" full disabled={busy} onClick={() => setPicker('included')}>
            <Icon name="plus" size={18} strokeWidth={2.4} /> Add for the kids
          </Button>
          <RecordedLines
            lines={includedLines}
            emptyText="Nothing recorded for the kids yet."
            showMoney={false}
            busy={busy}
            onRemove={remove}
          />
        </Section>

        <Section
          title="Adults, charged on the day"
          action={chargedLines.length > 0 ? <span style={font.headline}>{formatCurrency(chargedTotal)}</span> : null}
        >
          <p style={styles.hint}>Stock drops and the line is sold at its price.</p>
          <Button variant="tinted" full disabled={busy} onClick={() => setPicker('extra')}>
            <Icon name="plus" size={18} strokeWidth={2.4} /> Add for the adults
          </Button>
          <RecordedLines
            lines={chargedLines}
            emptyText="Nothing charged to the adults yet."
            showMoney
            busy={busy}
            onRemove={remove}
          />
        </Section>

        {consumption?.warnings?.length > 0 && (
          <Callout tone="warning">
            {consumption.warnings.map((w, i) => (
              <p key={i} style={font.subhead}>{w}</p>
            ))}
          </Callout>
        )}
      </div>

      {picker && (
        <ItemPicker
          title={picker === 'included' ? 'Add for the kids' : 'Add for the adults'}
          subtitle="Tap a row to add one, then adjust the quantity."
          items={pickable}
          quantities={{}}
          showPrice={picker === 'extra'}
          onClose={() => setPicker(null)}
          onConfirm={(quantities) => {
            const mode = picker
            setPicker(null)
            addMany(quantities, mode)
          }}
        />
      )}
    </Screen>
  )
}

function RecordedLines({ lines, emptyText, showMoney, busy, onRemove }) {
  if (lines.length === 0) return <p style={styles.empty}>{emptyText}</p>

  return (
    <div className="cell-list">
      {lines.map((line) => (
        <div key={line.movementId} style={styles.line}>
          {/* How many is the thing being checked at a glance, so it leads the row. */}
          <span style={styles.qty}>{formatQuantity(line.quantity)}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={styles.lineName}>{line.productName}</p>
            <p style={styles.lineMeta}>
              {line.baseUnit}
              {showMoney && line.unitSellPrice != null ? ` × ${formatCurrency(line.unitSellPrice)}` : ''}
            </p>
          </div>
          {showMoney && line.total != null && (
            <span style={styles.lineTotal}>{formatCurrency(line.total)}</span>
          )}
          <button
            type="button"
            style={styles.remove}
            disabled={busy}
            aria-label={`Remove ${line.productName}`}
            onClick={() => onRemove(line.movementId, line.productName)}
          >
            <Icon name="trash" size={20} strokeWidth={1.9} />
          </button>
        </div>
      ))}
    </div>
  )
}

const styles = {
  container: { padding: '4px 16px calc(var(--inset-bottom) + 32px)', display: 'flex', flexDirection: 'column', gap: 20 },
  intro: { ...font.subhead },
  hint: { ...font.subhead, marginTop: -4 },
  empty: { ...font.subhead },
  line: { display: 'flex', alignItems: 'center', gap: 10, minHeight: 60, marginRight: -12 },
  qty: { minWidth: 32, fontSize: size.title, fontWeight: 700, flexShrink: 0 },
  lineName: { ...font.body },
  lineMeta: { ...font.footnote },
  lineTotal: { fontSize: size.callout, fontWeight: 600, flexShrink: 0 },
  remove: {
    width: 48,
    height: 48,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'none',
    border: 'none',
    color: color.danger,
    flexShrink: 0,
  },
}
