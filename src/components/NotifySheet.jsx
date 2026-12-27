import { useState } from 'react'
import { enablePush } from '../push'
import { color, font, radius, tint } from '../theme'
import Icon from './Icon'
import { Button, Sheet } from './ui'

const TEXT = {
  office: {
    title: 'Hear about bookings right away',
    detail: 'Android will ask for permission next. You can change it any time in Settings.',
    points: [
      ['calendar', tint.cyan, 'A booking comes in or is confirmed'],
      ['people', tint.pink, 'Someone asks for days off', 'admin'],
    ],
    yes: 'Turn on notifications',
    no: 'Not now',
  },
  staff: {
    title: 'Дознај веднаш за новите родендени',
    detail: 'Android ќе те праша за дозвола. Можеш да смениш во Поставки.',
    points: [
      ['balloon', tint.cyan, 'Кога си ставена на нов роденден'],
      ['calendar', tint.pink, 'Кога има одговор за слободните денови'],
    ],
    yes: 'Вклучи известувања',
    no: 'Не сега',
  },
}

/** Says what the notifications are for before Android puts its bare question. */
export default function NotifySheet({ isEmployee, isAdmin, onClose }) {
  const [busy, setBusy] = useState(false)
  const t = isEmployee ? TEXT.staff : TEXT.office
  async function turnOn() {
    setBusy(true)
    await enablePush()
    onClose()
  }
  return (
    <Sheet
      title={t.title}
      subtitle={t.detail}
      onClose={onClose}
      footer={
        <div style={styles.buttons}>
          <Button full disabled={busy} onClick={turnOn}>{t.yes}</Button>
          <Button full variant="ghost" onClick={onClose}>{t.no}</Button>
        </div>
      }
    >
      {t.points
        .filter(([, , , who]) => !who || isAdmin)
        .map(([icon, hue, text]) => (
          <div key={icon} style={styles.point}>
            <span style={{ ...styles.tile, color: hue, background: `color-mix(in srgb, ${hue} 18%, transparent)` }}>
              <Icon name={icon} size={22} />
            </span>
            <span style={{ ...font.body, flex: 1 }}>{text}</span>
          </div>
        ))}
    </Sheet>
  )
}

const styles = {
  point: { display: 'flex', alignItems: 'center', gap: 14, minHeight: 60, color: color.text },
  tile: { width: 42, height: 42, borderRadius: radius.md, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  buttons: { display: 'flex', flexDirection: 'column', gap: 4, marginTop: 12 },
}
