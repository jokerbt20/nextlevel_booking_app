import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  getAdminAddons,
  getAdminBookingProducts,
  getOffers,
  getPublicBookingProducts,
  getClosedSlots,
  getTakenSlots,
} from '../api/catalog'
import { createAdminBooking, updateBooking } from '../api/bookings'
import {
  KIDS_PER_PIZZA,
  PIZZA_PREFIX,
  fromAdminProduct,
  fromProduct,
  fromService,
  groupByCategory,
  isAdultsItem,
  isPizzaItem,
  productKey,
  serviceKey,
  shortPizzaName,
  splitNotes,
  toBookingItems,
} from '../lib/catalogue'
import { formatCurrency, toDateKey, toTimeKey } from '../utils/format'
import { tierAccent } from '../lib/tiers'
import { useUnsaved } from '../lib/unsaved'
import { STATUS_TONE, color, font, inkOn, radius, size, tint } from '../theme'
import { partyLight } from './BookingRow'
import FormSteps from './FormSteps'
import Icon from './Icon'
import {
  Badge,
  Button,
  Field,
  InlineError,
  Input,
  Section,
  Sheet,
  Stepper,
  TextArea,
} from './ui'

// Bookable party start times differ by day type. /website/slots returns the times
// already taken for a day; what we offer is these minus those.
const WEEKEND_SLOTS = ['12:00', '14:30', '17:00', '19:30'] // Sat & Sun
const WEEKDAY_SLOTS = ['17:00', '19:30'] // Mon–Fri

function slotsForDate(dateStr) {
  if (!dateStr) return []
  const day = new Date(`${dateStr}T00:00`).getDay() // 0 = Sun … 6 = Sat
  return day === 0 || day === 6 ? WEEKEND_SLOTS : WEEKDAY_SLOTS
}

const PARTY_HOURS = 3
const endOf = (slot) => `${String(Number(slot.slice(0, 2)) + PARTY_HOURS).padStart(2, '0')}${slot.slice(2)}`

const STATUSES = [
  { key: 'pending', label: 'Pending', icon: 'clock', hint: 'Came in from the website and still needs a decision.' },
  { key: 'in_plan', label: 'In plan', icon: 'pencil', hint: 'Penciled in. The date is not final yet.' },
  { key: 'confirmed', label: 'Confirmed', icon: 'check', hint: 'Locked in. The slot is held and the customer has been told.' },
]

// In the order they appear, which is the order an error names them in.
const FIELD_NAMES = {
  slot: 'time slot',
  kidAge: 'age',
  customerName: 'first name',
  customerLastName: 'last name',
  customerEmail: 'email',
  girlsNeeded: 'girls needed',
}

/** An icon for a menu category. The owner names those, so this reads the name. */
function categoryLook(name) {
  const n = name.toLowerCase()
  if (n.includes('пиц')) return ['pizza', tint.gold]
  if (n.includes('пија') || n.includes('drink')) return ['cup', tint.cyan]
  if (n.includes('гриц') || n.includes('snack')) return ['snack', tint.pink]
  if (n === 'services') return ['camera', tint.purple]
  return ['fork', tint.lime]
}

const tierPrice = (t, kids) => (kids <= 15 ? t.priceUnder15 : kids <= 25 ? t.priceUnder25 : t.priceOver25)
/** What a line already on the booking was sold for. It keeps that price. */
const agreedPrice = (booking, item) =>
  booking?.items?.find(
    (i) => i.billingMode === 'billed' && (item.addonId ? i.addonId === item.addonId : !i.addonId && i.productId === item.productId),
  )?.unitPrice

/**
 * A package's price for this booking, by the server's rule: an existing booking
 * keeps the price it agreed to while package and kids bracket stay the same, and
 * otherwise pays the price of the day it was made. A new one pays today's.
 */
function packagePriceFor(booking, tier, kids) {
  const variant = kids <= 15 ? 'u15' : kids <= 25 ? 'u25' : 'o25'
  if (booking && booking.tierId === tier.id && booking.packageVariant === variant && booking.packagePrice != null) return booking.packagePrice
  return booking?.packagePrices?.[tier.id]?.[variant] ?? tierPrice(tier, kids)
}
const priceBand = (kids) => (kids <= 15 ? 'up to 15 kids' : kids <= 25 ? 'up to 25 kids' : 'over 25 kids')

/**
 * Create and edit share one form, because they are the same form: the web admin
 * has a single `AdminBookingForm` for both and the two clients have to agree on
 * what a booking line means, or an edit made on the phone would not round-trip.
 *
 * `booking` is the *detail* shape (with `items`), not the list shape — the edit
 * prefills from the booking's real lines rather than re-deriving quantities from
 * the legacy repeated-id array and the notes text.
 */
export default function BookingForm({ booking, initialDate, onSaved }) {
  const isEdit = !!booking

  const [tiers, setTiers] = useState([])
  const [catalogue, setCatalogue] = useState([])
  const [isCatalogueReady, setIsCatalogueReady] = useState(false)
  // null = not known (still asking, or no answer): nothing is then called free.
  const [takenSlots, setTakenSlots] = useState(null)
  // Times the owner closed. Customers cannot book them; the owner still can, as on the web.
  const [closures, setClosures] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState(null)
  const [errs, setErrs] = useState({})
  const [showPizza, setShowPizza] = useState(false)

  // Anything the person changed; leaving then asks first.
  const [isDirty, setIsDirty] = useState(false)
  useUnsaved(isDirty)
  const formRef = useRef(null)

  const initialNotes = splitNotes(booking?.notes)

  const [form, setForm] = useState(() => ({
    customerName: booking?.customerName ?? '',
    customerLastName: booking?.customerLastName ?? '',
    customerPhone: booking?.customerPhone ?? '',
    customerEmail: booking?.customerEmail ?? '',
    kidName: booking?.kidName ?? '',
    // A string, so an unanswered age stays blank instead of showing a misleading 0.
    kidAge: booking?.kidAge != null ? String(booking.kidAge) : '',
    eventDate: booking ? toDateKey(booking.eventDate) : (initialDate ?? ''),
    slot: booking ? toTimeKey(booking.eventDate) : '',
    kidsCount: String(booking?.kidsCount ?? 15),
    adultsCount: String(booking?.adultsCount ?? 0),
    // Typed by the owner. Blank = not set, which the server stores as null. It
    // must always be sent on an edit: the server reads a missing value as "clear".
    girlsNeeded: booking?.girlsNeeded != null ? String(booking.girlsNeeded) : '',
    tierId: booking?.tierId ?? null,
    status: booking?.status ?? 'confirmed',
    notes: initialNotes.freeText,
  }))

  const [kidsQty, setKidsQty] = useState({})
  const [adultsQty, setAdultsQty] = useState({})
  const [pizzaQtyMap, setPizzaQtyMap] = useState({})
  // Until the picker is touched we re-save the original line verbatim, so a
  // legacy or hand-written "Пица: …" note is never dropped by a round-trip.
  const [pizzaTouched, setPizzaTouched] = useState(false)

  useEffect(() => {
    getOffers().then(setTiers).catch(() => {})
    Promise.all([
      getAdminAddons().catch(() => []),
      getAdminBookingProducts()
        .catch(() => [])
        .then(async (list) =>
          // Without products there are no pizzas to pick, so fall back to the
          // public list of the same bookable products rather than show nothing.
          list.length > 0 ? list.map(fromAdminProduct) : (await getPublicBookingProducts().catch(() => [])).map(fromProduct),
        ),
    ])
      .then(([services, products]) => {
        setCatalogue([
          // Retired goods are excluded: they live in the product catalogue now,
          // so offering both would list every pizza twice.
          ...services.filter((s) => s.kind === 'service' && s.isActive).map((s) => {
            const service = fromService(s)
            return { ...service, price: agreedPrice(booking, service) ?? booking?.servicePrices?.[s.id] ?? service.price }
          }),
          ...products.map((p) =>
            // An edit is charged at the prices of the day the booking was made,
            // so the form shows those rather than today's list price.
            ({ ...p, price: agreedPrice(booking, p) ?? booking?.productPrices?.[p.productId] ?? p.price }),
          ),
        ])
      })
      .finally(() => setIsCatalogueReady(true))
  }, [])

  // Prefill the quantity maps once the catalogue is in — an existing booking's
  // lines are meaningless until we can look each one up by key.
  useEffect(() => {
    if (!isEdit || !isCatalogueReady) return
    const billedKids = {}
    const billedAdults = {}
    const included = {}
    for (const item of booking.items ?? []) {
      const key = item.addonId ? serviceKey(item.addonId) : productKey(item.productId)
      const entry = catalogue.find((c) => c.key === key)
      const bucket =
        item.billingMode === 'included' ? included : isAdultsItem(entry ?? {}) ? billedAdults : billedKids
      bucket[key] = (bucket[key] ?? 0) + Number(item.quantity)
    }
    setKidsQty(billedKids)
    setAdultsQty(billedAdults)
    setPizzaQtyMap(included)
  }, [isEdit, isCatalogueReady]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setTakenSlots(null)
    setClosures(null)
    if (!form.eventDate) return
    let alive = true // a slow answer for a day already left must not be shown
    getTakenSlots(form.eventDate).then((s) => alive && setTakenSlots(s)).catch(() => {})
    getClosedSlots(form.eventDate).then((c) => alive && setClosures(c)).catch(() => {})
    return () => {
      alive = false
    }
  }, [form.eventDate])

  function update(patch) {
    setIsDirty(true)
    setForm((prev) => ({ ...prev, ...patch }))
    setError(null)
    setErrs((prev) => {
      const next = { ...prev }
      Object.keys(patch).forEach((k) => delete next[k])
      return next
    })
  }

  /* ── Derived ─────────────────────────────────────────────────────────────── */

  const kids = Number(form.kidsCount) || 0
  const selectedTier = tiers.find((t) => t.id === form.tierId) ?? null
  const daySlots = slotsForDate(form.eventDate)
  const isKnown = takenSlots && closures // only then may a time be called free
  const closureOf = (slot) => closures?.find((c) => c.slot === null || c.slot === slot)
  const originalSlot = isEdit ? toTimeKey(booking.eventDate) : ''
  const originalDate = isEdit ? toDateKey(booking.eventDate) : ''

  const allPizzaTypes = catalogue.filter(isPizzaItem)
  const kidsItems = catalogue.filter((i) => !isAdultsItem(i))
  const adultsItems = catalogue.filter(isAdultsItem)

  // Anything the package already covers by name is not offered again as a paid
  // extra — except when editing a booking that already carries it, or saving
  // the form would quietly drop the line.
  const includedNames = new Set(
    (selectedTier?.amenities ?? []).map((a) => a.amenityName.toLowerCase().trim()),
  )
  // Pizzas stay in this list too. A pizza ordered *on top of* the package is a
  // billed line, separate from the free ones picked in the sheet — the website
  // stores those per unit, so there has to be a way to add and count them here.
  const paidKidsItems = kidsItems.filter(
    (i) => !includedNames.has(i.name.toLowerCase().trim()) || (kidsQty[i.key] ?? 0) > 0,
  )

  // Pizza is free in any tier whose food/drink amenities list it — not just Pro.
  const tierIncludesPizza = (selectedTier?.amenities ?? [])
    .filter((a) => {
      const t = a.amenityType.toLowerCase()
      return t.includes('food') || t.includes('drink')
    })
    .some((a) => a.amenityName.toLowerCase().includes('пица'))

  const pizzaAllowance = tierIncludesPizza ? Math.ceil(kids / KIDS_PER_PIZZA) : 0
  const pizzaChosen = Object.values(pizzaQtyMap).reduce((s, n) => s + n, 0)
  const pizzaComplete = pizzaAllowance === 0 || pizzaChosen >= pizzaAllowance

  // Grouped by catalogue category — "Пици", "Специјалитети" — because that is
  // how the owner reads their own menu. Services carry no product category.
  const paidKidsGroups = groupByCategory(paidKidsItems, 'Services')
  const adultsGroups = groupByCategory(adultsItems, 'Other')

  const subtotalOf = (map) =>
    Object.entries(map).reduce((sum, [key, n]) => {
      const item = catalogue.find((c) => c.key === key)
      return sum + (item ? item.price * n : 0)
    }, 0)
  const kidsSubtotal = subtotalOf(kidsQty)
  const adultsSubtotal = subtotalOf(adultsQty)

  const estimate = useMemo(() => {
    const packagePrice = selectedTier ? packagePriceFor(booking, selectedTier, kids) : 0
    // Included pizzas are deliberately absent: the package already paid for them.
    const billed = [kidsQty, adultsQty].reduce(
      (sum, map) =>
        sum +
        Object.entries(map).reduce((s, [key, n]) => {
          const item = catalogue.find((c) => c.key === key)
          return s + (item ? item.price * n : 0)
        }, 0),
      0,
    )
    return packagePrice + billed
  }, [selectedTier, kids, catalogue, kidsQty, adultsQty])

  function setQty(setter, key, n) {
    setIsDirty(true)
    setter((prev) => {
      const next = { ...prev }
      if (n <= 0) delete next[key]
      else next[key] = n
      return next
    })
  }

  function setPizza(key, n) {
    setIsDirty(true)
    setPizzaTouched(true)
    setPizzaQtyMap((prev) => {
      const total = Object.values(prev).reduce((s, v) => s + v, 0)
      const current = prev[key] ?? 0
      // Never let the picker exceed what the package includes.
      if (n > current && total >= pizzaAllowance) return prev
      const next = { ...prev }
      if (n <= 0) delete next[key]
      else next[key] = n
      return next
    })
  }

  /* ── Submit ──────────────────────────────────────────────────────────────── */

  function validate() {
    const e = {}
    if (!form.customerName.trim()) e.customerName = 'Required'
    if (!form.customerLastName.trim()) e.customerLastName = 'Required'
    if (form.kidAge.trim() && !/^\d+$/.test(form.kidAge.trim())) e.kidAge = 'Numbers only'
    if (form.girlsNeeded.trim() && !(/^\d+$/.test(form.girlsNeeded.trim()) && Number(form.girlsNeeded) <= 10))
      e.girlsNeeded = '0 to 10'
    if (form.customerEmail.trim() && !/^\S+@\S+\.\S+$/.test(form.customerEmail.trim()))
      e.customerEmail = 'Not a valid email'
    if (form.eventDate && !form.slot) e.slot = 'Choose a time slot'
    setErrs(e)
    return Object.keys(FIELD_NAMES).filter((k) => e[k]) // in the order of the form
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    const wrong = validate()
    if (wrong.length) {
      setError(`Check the ${wrong.map((k) => FIELD_NAMES[k]).join(', ')}. ${wrong.length === 1 ? 'It is' : 'They are'} marked in red.`)
      // The button is at the bottom and the fields are not: go to the first one.
      requestAnimationFrame(() => {
        const first = formRef.current?.querySelector('[data-error]')
        first?.scrollIntoView({ block: 'center' })
        first?.querySelector('input')?.focus({ preventScroll: true })
      })
      return
    }
    if (tierIncludesPizza && !pizzaComplete) {
      setError(`Choose all ${pizzaAllowance} pizzas included with this package.`)
      setShowPizza(true)
      return
    }

    const pizzaNote = pizzaTouched
      ? Object.keys(pizzaQtyMap).length
        ? `${PIZZA_PREFIX} ` +
          Object.entries(pizzaQtyMap)
            .map(([key, n]) => `${n}× ${allPizzaTypes.find((p) => p.key === key)?.name ?? key}`)
            .join(', ')
        : null
      : initialNotes.pizzaLine

    const body = {
      tierId: form.tierId,
      kidsCount: kids,
      adultsCount: Number(form.adultsCount) || 0,
      girlsNeeded: form.girlsNeeded.trim() ? Number(form.girlsNeeded) : null,
      // Real lines with real quantities. The server re-prices every one against
      // the catalogue, so no amount here is trusted.
      items: [
        ...toBookingItems(catalogue, kidsQty),
        ...toBookingItems(catalogue, adultsQty),
        ...toBookingItems(catalogue, pizzaQtyMap, 'included'),
      ],
      // Send the wall-clock time as picked. toISOString() would shift it by the
      // timezone offset (17:00 → 15:00 here) and corrupt both the stored time
      // and slot-availability matching.
      eventDate: form.eventDate && form.slot ? `${form.eventDate}T${form.slot}:00` : null,
      notes: [pizzaNote, form.notes.trim() || null].filter(Boolean).join('\n') || null,
      customerName: form.customerName.trim(),
      customerLastName: form.customerLastName.trim(),
      customerEmail: form.customerEmail.trim() || null,
      customerPhone: form.customerPhone.trim() || null,
      kidName: form.kidName.trim() || null,
      kidAge: form.kidAge.trim() ? Number(form.kidAge) : null,
      status: form.status,
    }

    setIsSaving(true)
    try {
      if (isEdit) await updateBooking(booking.id, body)
      else await createAdminBooking(body)
      setIsDirty(false)
      onSaved?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setIsSaving(false)
    }
  }

  /* ── Render ──────────────────────────────────────────────────────────────── */

  const has = (...keys) => keys.some((k) => errs[k])
  const extras = [kidsQty, adultsQty].some((m) => Object.keys(m).length > 0)
  const steps = [
    { key: 'when', label: 'When', icon: 'calendar', hue: tint.cyan, done: !!(form.eventDate && form.slot), wrong: has('slot') },
    { key: 'child', label: 'Child', icon: 'balloon', hue: tint.pink, done: !!form.kidName.trim(), wrong: has('kidAge') },
    {
      key: 'customer',
      label: 'Parent',
      icon: 'person',
      hue: tint.blue,
      done: !!(form.customerName.trim() && form.customerLastName.trim()),
      wrong: has('customerName', 'customerLastName', 'customerEmail'),
    },
    { key: 'party', label: 'Party', icon: 'sparkles', hue: tint.purple, done: !!selectedTier && pizzaComplete, wrong: has('girlsNeeded') },
    { key: 'food', label: 'Extras', icon: 'pizza', hue: tint.gold, done: extras },
    { key: 'status', label: 'Status', icon: 'flag', hue: tint.lime },
  ]

  const status = STATUSES.find((s) => s.key === form.status)
  const summary = [
    selectedTier?.name,
    form.eventDate &&
      new Date(`${form.eventDate}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + (form.slot ? ` ${form.slot}` : ''),
  ].filter(Boolean)

  return (
    <>
      <form ref={formRef} style={styles.form} onSubmit={handleSubmit} noValidate>
        <FormSteps steps={steps} formRef={formRef} />

        <div style={styles.container}>
        <Section title="When" icon="calendar" hue={tint.cyan} data-step="when">
          <DayStrip value={form.eventDate} onPick={(eventDate) => update({ eventDate, slot: '' })} />
          <Field label="Event date">
            <Input
              type="date"
              icon="calendar"
              value={form.eventDate}
              onChange={(e) => update({ eventDate: e.target.value, slot: '' })}
            />
          </Field>

          {form.eventDate && (
            <Field label="Time slot" error={errs.slot}>
              <div style={styles.slots}>
                {daySlots.map((slot) => {
                  // The booking's own slot reads as taken on its own day — it is
                  // taken, by this booking — so it must stay selectable.
                  const isOwn = isEdit && slot === originalSlot && form.eventDate === originalDate
                  const taken = !!takenSlots?.includes(slot) && !isOwn
                  const closed = !taken && !!closureOf(slot)
                  const active = form.slot === slot
                  return (
                    <button
                      key={slot}
                      type="button"
                      className="pressable"
                      aria-pressed={active}
                      disabled={taken}
                      onClick={() => update({ slot })}
                      style={{ ...styles.slot, ...(active ? styles.on : {}), ...(taken ? styles.slotTaken : {}) }}
                    >
                      <span style={styles.slotTime}>{slot}</span>
                      <span style={{ ...styles.slotNote, color: active ? 'inherit' : taken ? color.danger : closed ? color.warning : isKnown ? color.success : color.muted }}>
                        {taken ? 'Booked' : isOwn ? 'Current' : closed ? 'Closed' : isKnown ? 'Free' : `to ${endOf(slot)}`}
                      </span>
                    </button>
                  )
                })}
              </div>
              {form.slot && closureOf(form.slot) && !(form.slot === originalSlot && form.eventDate === originalDate) && (
                <p style={styles.warn}>
                  You closed this time{closureOf(form.slot).reason ? ` (${closureOf(form.slot).reason})` : ''}. You can still save the booking.
                </p>
              )}
              {daySlots.length > 0 && daySlots.every((s) => takenSlots?.includes(s)) && (
                <p style={styles.warn}>Every slot on this day is already booked.</p>
              )}
            </Field>
          )}
        </Section>

        <Section title="Birthday child" icon="balloon" hue={tint.pink} data-step="child">
          <div style={styles.row}>
            <div style={{ flex: 2, minWidth: 0 }}>
              <Field label="Name">
                <Input
                  icon="smile"
                  value={form.kidName}
                  placeholder="Marko"
                  onChange={(e) => update({ kidName: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Turning" error={errs.kidAge}>
              <Input
                inputMode="numeric"
                value={form.kidAge}
                invalid={!!errs.kidAge}
                placeholder="7"
                onChange={(e) => update({ kidAge: e.target.value })}
              />
            </Field>
          </div>
        </Section>

        <Section title="Parent" icon="person" hue={tint.blue} data-step="customer">
          <div style={styles.row}>
            <Field label="First name" error={errs.customerName}>
              <Input
                value={form.customerName}
                invalid={!!errs.customerName}
                placeholder="Ana"
                onChange={(e) => update({ customerName: e.target.value })}
              />
            </Field>
            <Field label="Last name" error={errs.customerLastName}>
              <Input
                value={form.customerLastName}
                invalid={!!errs.customerLastName}
                placeholder="Petrovska"
                onChange={(e) => update({ customerLastName: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Phone">
            <Input
              type="tel"
              inputMode="tel"
              icon="phone"
              value={form.customerPhone}
              placeholder="+389 70 123 456"
              onChange={(e) => update({ customerPhone: e.target.value })}
            />
          </Field>
          <Field label="Email" error={errs.customerEmail}>
            <Input
              type="email"
              inputMode="email"
              icon="mail"
              autoCapitalize="none"
              value={form.customerEmail}
              invalid={!!errs.customerEmail}
              placeholder="ana@example.com"
              onChange={(e) => update({ customerEmail: e.target.value })}
            />
          </Field>
        </Section>

        <Section title="Party size" icon="people" hue={tint.lime} data-step="party">
          <CountRow
            icon="balloon"
            hue={tint.pink}
            label="Kids"
            hint={`Priced as ${priceBand(kids)}`}
            value={form.kidsCount}
            onChange={(kidsCount) => update({ kidsCount })}
          />
          <CountRow icon="person" hue={tint.blue} label="Adults" value={form.adultsCount} onChange={(adultsCount) => update({ adultsCount })} />
          {/* Blank is an answer of its own here: the owner has not decided yet. */}
          <CountRow
            icon="people"
            hue={tint.purple}
            label="Girls needed"
            hint="From the team, 0 to 10"
            value={form.girlsNeeded}
            max={10}
            canBeBlank
            error={errs.girlsNeeded}
            onChange={(girlsNeeded) => update({ girlsNeeded })}
          />
        </Section>

        <Section title="Package" icon="sparkles" hue={tint.purple}>
          <div style={styles.tiers}>
            {tiers.map((t) => {
              const active = form.tierId === t.id
              const accent = tierAccent(t.colorHex)
              const covers = (t.amenities ?? []).map((a) => a.amenityName).join(', ')
              return (
                <button
                  key={t.id}
                  type="button"
                  className={active ? 'pressable party-light' : 'pressable'}
                  aria-pressed={active}
                  onClick={() => {
                    update({ tierId: active ? null : t.id })
                    if (!isEdit) setPizzaQtyMap({})
                  }}
                  style={{ ...styles.tier, ...(active ? { ...partyLight(accent), boxShadow: `inset 0 0 0 2px ${accent}` } : {}) }}
                >
                  <span style={{ ...styles.tierMark, background: accent, color: inkOn(accent) }}>
                    {active && <Icon name="check" size={16} strokeWidth={3} className="pop" />}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={styles.tierName}>{t.name}</span>
                    {covers && <span style={styles.tierCovers}>{covers}</span>}
                  </span>
                  <span style={styles.tierPrice}>{formatCurrency(packagePriceFor(booking, t, kids))}</span>
                </button>
              )
            })}
          </div>

          {/* The kids' free pizzas belong to the package, so they are picked right
              here. Always offered when editing, so an admin can correct the
              flavours even if the current package would not include pizzas. */}
          {!selectedTier && !isEdit && (
            <p style={styles.pizzaHint}>
              Choose a package to pick the kids’ pizzas.
            </p>
          )}
          {allPizzaTypes.length > 0 && (tierIncludesPizza || isEdit) && (
            <button type="button" className="cell-button bleed" style={styles.pizzaButton} onClick={() => setShowPizza(true)}>
              <IconTile name="pizza" hue={tint.gold} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={styles.pizzaTitle}>Included pizzas</p>
                <p style={styles.pizzaSub}>
                  {pizzaAllowance > 0
                    ? `${pizzaAllowance} pizzas (${pizzaAllowance * KIDS_PER_PIZZA} slices) free with this package`
                    : 'This package includes no pizzas'}
                </p>
              </div>
              <Badge tone={pizzaComplete ? 'success' : 'warning'}>
                {pizzaComplete ? 'Done' : `${pizzaChosen} of ${pizzaAllowance}`}
              </Badge>
              <Icon name="chevronRight" size={16} strokeWidth={2.4} style={{ color: color.faint }} />
            </button>
          )}

        </Section>

        {/* ── Items for the birthday ──────────────────────────────────────────
            Split the way the website splits it. The kids' food IS the package:
            free pizzas at one per four children, plus the kid services. Anything
            bought on top is ordered from the adults' menu, which is why every
            product in the catalogue carries audience 'adults'. */}

        <Section
          title="Extras for the kids"
          icon="smile"
          hue={tint.pink}
          data-step="food"
          action={
            kidsSubtotal > 0 ? <span style={font.headline}>{formatCurrency(kidsSubtotal)}</span> : null
          }
        >
          {paidKidsGroups.map(({ category, items }) => (
            <ItemGroup
              key={category}
              category={category}
              items={items}
              qty={kidsQty}
              onChange={(key, n) => setQty(setKidsQty, key, n)}
            />
          ))}

          {paidKidsGroups.length === 0 && allPizzaTypes.length === 0 && (
            <p style={styles.hint}>Nothing extra is available for the kids in this package.</p>
          )}
          {paidKidsGroups.length === 0 && allPizzaTypes.length > 0 && (
            <p style={styles.hint}>
              The free pizzas are picked under Package above. Everything else for the children is
              covered by the package; extra food is ordered below.
            </p>
          )}
        </Section>

        <Section
          title="Extras for the adults"
          icon="cup"
          hue={tint.gold}
          action={
            adultsSubtotal > 0 ? <span style={font.headline}>{formatCurrency(adultsSubtotal)}</span> : null
          }
        >
          {adultsGroups.map(({ category, items }) => (
            <ItemGroup
              key={category}
              category={category}
              items={items}
              qty={adultsQty}
              onChange={(key, n) => setQty(setAdultsQty, key, n)}
            />
          ))}
          {adultsGroups.length === 0 && <p style={styles.hint}>No orderable products in the catalogue.</p>}
        </Section>

        <Section title="Status" icon="flag" hue={tint.lime} data-step="status">
          <div style={styles.statuses} role="radiogroup" aria-label="Status">
            {STATUSES.map((o) => {
              const active = form.status === o.key
              const tone = STATUS_TONE[o.key]
              return (
                <button
                  key={o.key}
                  type="button"
                  className="pressable"
                  role="radio"
                  aria-checked={active}
                  onClick={() => update({ status: o.key })}
                  style={{
                    ...styles.status,
                    ...(active ? { color: color[tone], background: color[`${tone}Soft`], boxShadow: `inset 0 0 0 2px ${color[tone]}` } : {}),
                  }}
                >
                  <Icon name={o.icon} size={22} strokeWidth={2.2} />
                  {o.label}
                </button>
              )
            })}
          </div>
          <p style={styles.hint}>{status?.hint}</p>
        </Section>

        <Section title="Notes" icon="note" hue={tint.gold}>
          <TextArea
            value={form.notes}
            placeholder="Any special requests…"
            onChange={(e) => update({ notes: e.target.value })}
          />
        </Section>

        </div>

        {/* Always in reach, so the price is seen changing and saving never means
            scrolling to the end of the form. */}
        <div style={styles.footer}>
          <InlineError style={{ marginBottom: 10 }}>{error}</InlineError>
          <div style={styles.footerRow}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={styles.summary}>{summary.join(' · ') || 'Estimated total'}</p>
              <p style={font.title2} aria-label={`Estimated total ${formatCurrency(estimate)}`}>
                <span key={estimate} className="tick">{formatCurrency(estimate)}</span>
              </p>
            </div>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving…' : isEdit ? 'Save changes' : 'Create booking'}
            </Button>
          </div>
        </div>
      </form>

      {showPizza && (
        <Sheet
          title="Included pizzas"
          subtitle={
            pizzaAllowance > 0
              ? `${pizzaAllowance} pizzas (${pizzaAllowance * KIDS_PER_PIZZA} slices) come free with this package. Pick the combination for the party.`
              : 'The selected package does not include pizzas, but you can still record what was served.'
          }
          onClose={() => setShowPizza(false)}
          footer={
            <Button full style={{ marginTop: 14 }} onClick={() => setShowPizza(false)}>
              Done
            </Button>
          }
        >
          <div
            style={{
              ...styles.pizzaStatus,
              background: pizzaComplete ? color.successSoft : color.warningSoft,
              color: pizzaComplete ? color.success : color.warning,
            }}
          >
            {pizzaComplete
              ? 'All pizzas chosen'
              : `${pizzaChosen} of ${pizzaAllowance} chosen, ${pizzaAllowance - pizzaChosen} left`}
            {/* One mark per pizza, filling up as they are picked. */}
            {pizzaAllowance > 0 && pizzaAllowance <= 14 && (
              <span style={styles.pizzaDots} aria-hidden="true">
                {Array.from({ length: pizzaAllowance }, (_, n) => (
                  <Icon key={n} name="pizza" size={20} strokeWidth={2} style={{ opacity: n < pizzaChosen ? 1 : 0.28 }} />
                ))}
              </span>
            )}
          </div>

          {allPizzaTypes.map((p) => {
            const qty = pizzaQtyMap[p.key] ?? 0
            return (
              <div key={p.key} style={styles.pizzaRow}>
                <span style={styles.pizzaName}>{shortPizzaName(p.name)}</span>
                <Stepper
                  value={qty}
                  onChange={(n) => setPizza(p.key, n)}
                  max={qty + Math.max(0, pizzaAllowance - pizzaChosen)}
                />
              </div>
            )
          })}
          {allPizzaTypes.length === 0 && (
            <p style={styles.hint}>No pizza products are set up in the catalogue.</p>
          )}
        </Sheet>
      )}
    </>
  )
}

const DAYS_AHEAD = 28

/** The next four weeks, one tap each. Anything further is the date field below. */
function DayStrip({ value, onPick }) {
  const strip = useRef(null)
  const days = useMemo(() => {
    const now = new Date()
    return Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i))
  }, [])
  useEffect(() => {
    const el = strip.current
    const on = el?.querySelector('[aria-pressed="true"]')
    if (on) el.scrollTo({ left: Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2) })
  }, [value])

  return (
    <div ref={strip} className="no-scrollbar bleed" style={styles.strip} role="group" aria-label="Pick a day">
      {days.map((d, i) => {
        const key = toDateKey(d)
        const active = key === value
        const weekend = d.getDay() === 0 || d.getDay() === 6
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            aria-label={d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            // Picking the day again must not clear the time already chosen for it.
            onClick={() => !active && onPick(key)}
            style={{ ...styles.day, ...(active ? styles.on : {}) }}
          >
            <span style={{ ...styles.dayName, color: active ? 'inherit' : weekend ? tint.pink : color.muted }}>
              {i === 0 ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short' })}
            </span>
            <span style={styles.dayNumber}>{d.getDate()}</span>
            <span style={{ ...styles.dayName, color: active ? 'inherit' : color.muted }}>{d.toLocaleDateString(undefined, { month: 'short' })}</span>
          </button>
        )
      })}
    </div>
  )
}

function IconTile({ name, hue }) {
  return (
    <span style={{ ...styles.tile, color: hue, background: `color-mix(in srgb, ${hue} 18%, transparent)` }}>
      <Icon name={name} size={20} strokeWidth={2} />
    </span>
  )
}

/**
 * How many, by tapping or typing. The value stays the text that was typed, so a
 * half-cleared field is not turned into a zero. With `canBeBlank`, going below
 * zero clears it to "Not set".
 */
function CountRow({ icon, hue, label, hint, value, max = Infinity, canBeBlank, error, onChange }) {
  const id = useId()
  const isBlank = String(value).trim() === ''
  const n = Number(value) || 0
  const canLess = n > 0 || (canBeBlank && !isBlank)
  return (
    <div className="ios-row" style={styles.count} data-error={error ? '' : undefined}>
      <IconTile name={icon} hue={hue} />
      <label htmlFor={id} style={{ flex: 1, minWidth: 0 }}>
        <span style={styles.countLabel}>{label}</span>
        {(error || hint) && <span style={{ ...styles.countHint, ...(error ? { color: color.danger, fontWeight: 600 } : {}) }}>{error || hint}</span>}
      </label>
      <div style={styles.counter}>
        <button
          type="button"
          aria-label={`Fewer: ${label}`}
          disabled={!canLess}
          onClick={() => onChange(n > 0 ? String(n - 1) : '')}
          style={{ ...styles.counterButton, ...(canLess ? {} : { color: color.faint }) }}
        >
          <Icon name="minus" size={18} strokeWidth={2.4} />
        </button>
        <input
          id={id}
          className="field"
          inputMode="numeric"
          value={value}
          placeholder={canBeBlank ? 'Not set' : '0'}
          aria-invalid={error ? true : undefined}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(e.target.value)}
          style={{ ...styles.counterInput, ...(isBlank && canBeBlank ? { fontSize: size.small, fontWeight: 500 } : {}) }}
        />
        <button
          type="button"
          aria-label={`More: ${label}`}
          disabled={n >= max}
          onClick={() => onChange(String(n + 1))}
          style={{ ...styles.counterButton, color: n >= max ? color.faint : color.primary }}
        >
          <Icon name="plus" size={18} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  )
}

/**
 * One catalogue category. Folded, it still says what was chosen from it, so the
 * whole order can be read without opening anything.
 */
function ItemGroup({ category, items, qty, onChange }) {
  const [open, setOpen] = useState(null) // null = nobody has touched it yet
  const chosen = items.filter((i) => qty[i.key] > 0)
  const isOpen = open ?? items.length <= 3
  const count = chosen.reduce((n, i) => n + qty[i.key], 0)
  const [icon, hue] = categoryLook(category)
  return (
    <div style={styles.group}>
      <button type="button" className="cell-button bleed" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} style={styles.groupHead}>
        <IconTile name={icon} hue={hue} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={styles.countLabel}>{category}</span>
          <span style={{ ...styles.countHint, ...(count ? { color: color.text } : {}) }}>
            {count ? chosen.map((i) => `${qty[i.key]}× ${i.name}`).join(', ') : `${items.length} to choose from`}
          </span>
        </span>
        <Icon name="chevronDown" size={18} strokeWidth={2.4} className="turn" style={{ color: color.muted, transform: isOpen ? 'rotate(180deg)' : 'none' }} />
      </button>
      {isOpen && (
        <div className="cell-list">
          {items.map((item) => (
            <ItemRow
              key={item.key}
              item={item}
              qty={qty[item.key] ?? 0}
              onChange={(n) => onChange(item.key, n)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function ItemRow({ item, qty, onChange }) {
  const selected = qty > 0
  return (
    <div style={styles.itemRow}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ ...styles.itemName, ...(selected ? { fontWeight: 600 } : {}) }}>{item.name}</p>
        <p style={styles.itemPrice}>
          {formatCurrency(item.price)}
          {item.description ? ` · ${item.description}` : ''}
          {/* The line total only appears once it says something new. */}
          {qty > 1 ? <b style={{ color: color.text }}>{` · ${formatCurrency(item.price * qty)}`}</b> : ''}
        </p>
      </div>
      {selected ? (
        <Stepper value={qty} onChange={onChange} />
      ) : (
        <button type="button" className="pressable" aria-label={`Add ${item.name}`} onClick={() => onChange(1)} style={styles.add}>
          <Icon name="plus" size={18} strokeWidth={2.4} />
        </button>
      )}
    </div>
  )
}

const styles = {
  form: { flex: 1, display: 'flex', flexDirection: 'column' },
  container: { flex: 1, padding: '4px 16px 24px', display: 'flex', flexDirection: 'column', gap: 20 },
  row: { display: 'flex', gap: 12 },
  hint: { ...font.footnote },
  warn: { ...font.footnote, color: color.warning, marginTop: 8, fontWeight: 600 },

  on: { background: color.cta, color: color.onPrimary },
  summary: { ...font.footnote, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },

  strip: { position: 'relative', display: 'flex', gap: 8, overflowX: 'auto', padding: '0 16px' },
  day: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 58,
    minHeight: 76,
    padding: '0 6px',
    flexShrink: 0,
    border: 'none',
    borderRadius: radius.md,
    background: color.surfaceMuted,
    color: color.text,
  },
  dayName: { fontSize: size.caption, lineHeight: '16px', fontWeight: 600 },
  dayNumber: { fontSize: size.title, lineHeight: '25px', fontWeight: 700 },

  slots: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 },
  slot: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '0 8px',
    minHeight: 54,
    padding: '6px 14px',
    border: 'none',
    borderRadius: radius.md,
    background: color.surfaceMuted,
    color: color.text,
  },
  slotTaken: { color: color.muted, background: 'transparent', boxShadow: `inset 0 0 0 1px ${color.border}` },
  slotTime: { fontSize: size.title, fontWeight: 700 },
  slotNote: { fontSize: size.small, fontWeight: 600 },

  tiers: { display: 'flex', flexDirection: 'column', gap: 8 },
  tier: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    padding: '10px 14px',
    textAlign: 'left',
    border: 'none',
    borderRadius: radius.md,
    background: color.surfaceMuted,
    color: color.text,
  },
  tierMark: { width: 28, height: 28, borderRadius: radius.pill, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  tierName: { ...font.headline, display: 'block' },
  tierCovers: { ...font.footnote, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  tierPrice: { ...font.headline, whiteSpace: 'nowrap' },

  tile: { width: 38, height: 38, borderRadius: radius.md, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  count: { display: 'flex', alignItems: 'center', gap: 12, minHeight: 64, padding: '8px 0' },
  countLabel: { ...font.headline, display: 'block' },
  countHint: { ...font.footnote, display: 'block' },
  counter: { display: 'flex', alignItems: 'center', flexShrink: 0, background: color.surfaceMuted, borderRadius: radius.pill },
  counterButton: { width: 44, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'none', color: color.text },
  counterInput: { width: 58, height: 46, padding: 0, textAlign: 'center', fontSize: size.body, fontWeight: 700, color: color.text, background: 'none', border: 'none', borderRadius: radius.sm },

  statuses: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  status: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 76,
    padding: '8px 2px',
    border: 'none',
    borderRadius: radius.md,
    background: color.surfaceMuted,
    color: color.muted,
    fontSize: size.small,
    fontWeight: 600,
  },

  pizzaHint: { ...font.subhead },
  pizzaButton: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    width: 'calc(100% + 32px)',
    minHeight: 60,
    padding: '8px 16px',
    textAlign: 'left',
    background: 'transparent',
    border: 'none',
    color: color.text,
  },
  pizzaTitle: { ...font.headline },
  pizzaSub: { ...font.footnote },
  pizzaDots: { display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  pizzaStatus: { padding: '10px 12px', borderRadius: radius.md, fontSize: size.callout, fontWeight: 600 },
  pizzaRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 60,
    padding: '8px 0',
    borderBottom: `1px solid ${color.border}`,
  },
  pizzaName: { ...font.body },

  itemRow: { display: 'flex', alignItems: 'center', gap: 12, minHeight: 64, padding: '8px 0' },
  group: { margin: 0 },
  groupHead: { display: 'flex', alignItems: 'center', gap: 12, width: 'calc(100% + 32px)', minHeight: 60, padding: '8px 16px', textAlign: 'left', background: 'transparent', border: 'none', color: color.text },
  add: { width: 46, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: 'none', borderRadius: radius.pill, background: color.surfaceMuted, color: color.primary },
  itemName: { ...font.body },
  itemPrice: { ...font.footnote },

  footer: {
    position: 'sticky',
    bottom: 0,
    zIndex: 10,
    background: 'linear-gradient(transparent, #000 24px)',
    // Some keyboards zero the inset while the gesture bar is still there.
    padding: '24px 16px max(calc(var(--inset-bottom) + 10px), 24px)',
  },
  footerRow: { display: 'flex', alignItems: 'center', gap: 16 },
}
