// Design tokens. The decisions behind them are in MOBILE-DESIGN.md.
//
// Colours resolve to CSS custom properties defined in styles.css, so the whole
// app follows the system light/dark appearance without any screen knowing.
export const color = {
  bg: 'var(--bg)', // the page
  surface: 'var(--surface)', // sheets, and anything that floats over the page
  surfaceMuted: 'var(--fill)', // wells: fields, tracks, selected thumbs' groove
  border: 'var(--separator)',
  text: 'var(--label)',
  muted: 'var(--label-2)', // secondary text, 4.5:1 or better on page and fill
  faint: 'var(--label-3)', // decoration only: chevrons, empty circles
  primary: 'var(--accent)',
  primaryDark: 'var(--accent-ink)',
  primarySoft: 'var(--accent-soft)',
  onPrimary: 'var(--on-tint)', // text on any solid accent/status colour

  // Status. Green = settled, orange = someone must act, red = wrong or final.
  success: 'var(--green)',
  successSoft: 'var(--green-soft)',
  warning: 'var(--orange)',
  warningSoft: 'var(--orange-soft)',
  danger: 'var(--red)',
  dangerSoft: 'var(--red-soft)',

  // Kept so older call sites resolve. They are neutral on purpose: colour is
  // reserved for the accent, the three statuses and the owner's packages.
  violet: 'var(--label-2)',
  violetSoft: 'var(--fill)',
  slate: 'var(--label-2)',
  slateSoft: 'var(--fill)',
}

export const radius = { sm: 8, md: 12, lg: 16, xl: 16, pill: 999 }

// Only things that float over the page cast a shadow.
export const shadow = { lg: 'var(--shadow-lg)' }

// Seven sizes, and nothing outside them.
export const size = { caption: 12, small: 13, callout: 14, body: 15, title: 17, heading: 22, display: 32 }

export const font = {
  display: { fontSize: size.display, lineHeight: '38px', fontWeight: 700, letterSpacing: '-0.02em', color: color.text },
  title1: { fontSize: size.heading, lineHeight: '28px', fontWeight: 700, letterSpacing: '-0.01em', color: color.text },
  title2: { fontSize: size.title, lineHeight: '23px', fontWeight: 700, color: color.text },
  title3: { fontSize: size.title, lineHeight: '23px', fontWeight: 600, color: color.text },
  headline: { fontSize: size.body, lineHeight: '20px', fontWeight: 600, color: color.text },
  body: { fontSize: size.body, lineHeight: '21px', color: color.text },
  subhead: { fontSize: size.callout, lineHeight: '19px', color: color.muted },
  footnote: { fontSize: size.small, lineHeight: '18px', color: color.muted },
  caption: { fontSize: size.caption, lineHeight: '16px', color: color.muted },
  overline: { fontSize: size.small, lineHeight: '18px', fontWeight: 600, color: color.muted },
}

export const STATUS_TONE = {
  pending: 'danger',
  in_plan: 'danger',
  confirmed: 'success',
}

/**
 * Black or white, whichever is readable on `hex`. Package and staff colours are
 * picked by the owner on the web, so no fixed text colour is safe on them.
 */
export function inkOn(hex) {
  const m = /^#([0-9a-f]{6}|[0-9a-f]{3})/i.exec(hex ?? '')
  if (!m) return color.bg
  const full = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0558 ? '#ffffff' : '#16181d'
}
