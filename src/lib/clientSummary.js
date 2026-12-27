import { splitNotes } from './catalogue'

/**
 * What the customer is sent about their party, in Macedonian. The words and the
 * split of the total follow the web's "Summary for the client". Costs, profit and
 * staff are never part of it.
 */
const MONTHS = ['јануари', 'февруари', 'март', 'април', 'мај', 'јуни', 'јули', 'август', 'септември', 'октомври', 'ноември', 'декември']
const WEEKDAYS = ['Недела', 'Понеделник', 'Вторник', 'Среда', 'Четврток', 'Петок', 'Сабота']
const pad = (n) => String(n).padStart(2, '0')

/** 18560 → "18.560 ден" */
export const den = (n) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ден`

const linesTotal = (lines) => lines.reduce((s, l) => s + l.price * l.qty, 0)

/** The packages that come with an invitation, by the names the owner gave them. */
export const includesInvitation = (tierName) => ['PRO', 'EXPERT'].includes((tierName ?? '').trim().toUpperCase())

export function clientSummary(booking) {
  const d = booking.eventDate ? new Date(booking.eventDate) : null
  const { pizzaLine, freeText } = splitNotes(booking.notes)
  const pizzas = (pizzaLine ?? '')
    .replace(/^Пица:/, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = /^(\d+)×\s*(.*)$/.exec(s)
      return { qty: Number(m?.[1] ?? 0), name: (m?.[2] ?? s).replace(/Пица\s*[–-]\s*/u, '') }
    })
  const lines = (booking.lineItems ?? []).map((l) => ({ name: l.name, price: l.unitPrice, qty: l.quantity, audience: l.category }))
  const kids = lines.filter((l) => l.audience === 'kids')
  const adults = lines.filter((l) => l.audience !== 'kids')
  return {
    id: booking.id,
    kidName: booking.kidName,
    kidAge: booking.kidAge,
    isConfirmed: booking.status === 'confirmed',
    date: d && `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`,
    time: d && (d.getHours() || d.getMinutes()) ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : null,
    tierName: booking.tierName,
    kidsCount: booking.kidsCount ?? 0,
    adultsCount: booking.adultsCount ?? 0,
    pizzas,
    pizzaCount: pizzas.reduce((s, p) => s + p.qty, 0),
    groups: [
      { key: 'kids', title: '🎈 Дополнително за децата', label: 'Дополнително за децата', lines: kids, total: linesTotal(kids) },
      { key: 'adults', title: '🍽️ Нарачка за возрасните', label: 'Нарачка за возрасните', lines: adults, total: linesTotal(adults) },
    ].filter((g) => g.lines.length > 0),
    // The package is what is left of the total once the ordered lines are taken out.
    packagePrice: Math.max(0, (booking.totalPrice ?? 0) - linesTotal(lines)),
    total: booking.totalPrice,
    notes: freeText,
  }
}

export const DRINKS_NOTE =
  'Цената е за пакетот и храната. Пијалоците на возрасните не се вклучени, се нарачуваат и плаќаат на самата забава.'

/** The same summary as a plain message, for customers who cannot open a picture. */
export function summaryText(s, { prices, notes }) {
  const out = [
    `🎉 Роденден${s.kidName ? `: ${s.kidName}` : ''}${s.kidAge != null ? `, ${s.kidAge} год.` : ''}`,
    s.isConfirmed ? '✅ Потврдено' : '⏳ Чека потврда',
    '',
    s.date && `📅 ${s.date}${s.time ? ` во ${s.time}` : ''}`,
    s.tierName && `⭐ Пакет: ${s.tierName}`,
    `🧒 Деца: ${s.kidsCount}${s.adultsCount ? `, возрасни: ${s.adultsCount}` : ''}`,
  ]
  if (s.pizzas.length) out.push('', '🍕 Пици за деца (во пакетот)', ...s.pizzas.map((p) => `${p.qty ? `${p.qty}× ` : ''}${p.name}`))
  for (const g of s.groups) {
    out.push('', g.title, ...g.lines.map((l) => `${l.qty}× ${l.name}${prices ? `, ${den(l.price * l.qty)}` : ''}`))
  }
  if (notes && s.notes) out.push('', `📝 ${s.notes}`)
  if (prices && s.total != null) {
    out.push('', ...(s.packagePrice > 0 ? [`Пакет: ${den(s.packagePrice)}`] : []))
    out.push(...s.groups.map((g) => `${g.label}: ${den(g.total)}`), `💜 Вкупно: ${den(s.total)}`, DRINKS_NOTE)
  }
  out.push('', 'Ви благодариме! Се гледаме на забавата 🎈', 'nextlevel.mk')
  return out.filter((l) => l !== false && l != null).join('\n').trim()
}
