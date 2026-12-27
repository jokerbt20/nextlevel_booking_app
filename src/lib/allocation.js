/**
 * Real profit per party: what a party made, less an equal share of its own
 * month's rent, wages and bills. The same rule as the web's `lib/allocation.ts`,
 * so a party never shows two different profits.
 *
 * The share is the month's bills over every party in that month, the ones still
 * to come included. A month with bills and no parties keeps its bills whole.
 */
const monthOf = (iso) => (iso ? iso.slice(0, 7) : null)
export const monthKey = (year, month) => `${year}-${String(month).padStart(2, '0')}`

function startOfToday() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** What one party in this month carries of its bills. */
export const shareOf = (m) => (m && m.events > 0 ? m.fixedExpenses / m.events : 0)

/**
 * The report's parties, each with { isUpcoming, share, realProfit, realMargin, month }.
 * Today counts as upcoming even once the party is over, because what it used is
 * recorded afterwards.
 */
export function partiesWithShare(report) {
  const months = new Map((report?.months ?? []).map((m) => [monthKey(m.year, m.month), m]))
  const today = startOfToday()
  return (report?.birthdays ?? []).map((b) => {
    const month = months.get(monthOf(b.eventDate)) ?? null
    const share = shareOf(month)
    const realProfit = b.profit - share
    return {
      ...b,
      month,
      share,
      realProfit,
      realMargin: b.revenue > 0 ? (realProfit / b.revenue) * 100 : 0,
      isUpcoming: b.eventDate ? new Date(b.eventDate).getTime() >= today : false,
    }
  })
}

const plain = (n) => Math.round(n || 0).toLocaleString('en-US')
/** "9,431 in, 2,490 costs, 2,450 bills", short enough for one line of a row. */
export const flowText = (revenue, costs, bills) => `${plain(revenue)} in, ${plain(costs)} costs, ${plain(bills)} bills`

export const sum = (list, pick) => list.reduce((total, x) => total + (Number(pick(x)) || 0), 0)
