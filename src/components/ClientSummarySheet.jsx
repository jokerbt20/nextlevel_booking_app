import { useLayoutEffect, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
// Inlined: fetching it while the picture is made would go through the native http layer.
import logo from '../assets/logo.webp?inline'
import { clientSummary, den, DRINKS_NOTE, summaryText } from '../lib/clientSummary'
import { pictureName, sharePicture } from '../lib/pictures'
import { copyText, viberForwardUrl } from '../lib/supplierOrder'
import { toast } from '../lib/toast'
import { color, font, radius, size } from '../theme'
import Icon from './Icon'
import { Button, Chip, ChipRow, Segmented, Sheet } from './ui'

/**
 * The party as the customer should see it, sent on Viber: as a picture (the same
 * card as on the web) or as plain text.
 */
export default function ClientSummarySheet({ booking, onClose }) {
  const card = useRef(null)
  const [as, setAs] = useState('picture')
  const [prices, setPrices] = useState(true)
  const [notes, setNotes] = useState(true)
  const [busy, setBusy] = useState(false)

  const s = clientSummary(booking)
  const text = summaryText(s, { prices, notes })

  async function send() {
    setBusy(true)
    try {
      // Twice the size, so it stays sharp when the customer zooms in.
      const url = await toPng(card.current, { pixelRatio: 2, skipFonts: true, backgroundColor: '#ffffff' })
      await sharePicture(url.split(',')[1], `${pictureName('nextlevel', s.kidName || booking.customerName)}.png`, 'Send to the customer')
    } catch {
      toast('Could not make the picture. Send it as text instead.')
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (await copyText(text)) toast('Copied. Paste it in Viber.', 'success')
    else toast('Could not copy. Press and hold the text to copy it.')
  }

  return (
    <Sheet
      title="Send to the customer"
      subtitle="Costs, profit and staff are not on it."
      onClose={onClose}
      footer={
        <div style={styles.footer}>
          {as === 'picture' ? (
            <Button full disabled={busy} onClick={send}>
              <Icon name="send" size={18} strokeWidth={2.2} /> {busy ? 'Making the picture…' : 'Send picture'}
            </Button>
          ) : (
            <>
              <Button variant="neutral" style={{ flex: 1 }} onClick={copy}>
                <Icon name="copy" size={18} strokeWidth={2.2} /> Copy
              </Button>
              <a href={viberForwardUrl(text)} className="pressable" style={styles.viber}>
                <Icon name="send" size={18} strokeWidth={2.2} /> Open Viber
              </a>
            </>
          )}
        </div>
      }
    >
      <div style={styles.stack}>
        <Segmented options={[{ key: 'picture', label: 'Picture' }, { key: 'text', label: 'Text' }]} value={as} onChange={setAs} />
        <ChipRow>
          <Chip active={prices} onClick={() => setPrices((v) => !v)}>
            <Icon name={prices ? 'check' : 'plus'} size={16} strokeWidth={2.6} /> Prices
          </Chip>
          {s.notes && (
            <Chip active={notes} onClick={() => setNotes((v) => !v)}>
              <Icon name={notes ? 'check' : 'plus'} size={16} strokeWidth={2.6} /> Note
            </Chip>
          )}
        </ChipRow>
        {s.notes && notes && <p style={font.footnote}>The booking’s note is on it. Turn it off if it is only for the team.</p>}

        {as === 'picture' ? (
          <Shrunk>
            <Card innerRef={card} s={s} prices={prices} notes={notes} />
          </Shrunk>
        ) : (
          <pre style={styles.text}>{text}</pre>
        )}
      </div>
    </Sheet>
  )
}

/** Shows the full-size card scaled to the phone's width. The card itself keeps its size. */
function Shrunk({ children }) {
  const box = useRef(null)
  const [fit, setFit] = useState({ scale: 0.6, height: 600 })
  useLayoutEffect(() => {
    const measure = () => {
      const scale = Math.min(1, box.current.clientWidth / WIDTH)
      setFit({ scale, height: box.current.firstElementChild.offsetHeight * scale })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box.current)
    observer.observe(box.current.firstElementChild)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={box} style={{ height: fit.height, overflow: 'hidden', borderRadius: radius.md }}>
      <div style={{ width: WIDTH, transform: `scale(${fit.scale})`, transformOrigin: '0 0' }}>{children}</div>
    </div>
  )
}

/* ── The card ──────────────────────────────────────────────────────────────
 * Its colours are its own, not the app's: it is a picture that leaves the app,
 * and it matches the one the web makes. System fonts only, so nothing has to be
 * loaded into the picture first.
 */
const WIDTH = 560
const FONT = 'Roboto, system-ui, sans-serif'

function Card({ innerRef, s, prices, notes }) {
  return (
    <div ref={innerRef} style={{ width: WIDTH, fontFamily: FONT, color: '#1e1b4b', background: '#ffffff', letterSpacing: 0, lineHeight: 1.4 }}>
      <div style={{ background: 'linear-gradient(135deg, #2e1065 0%, #6d28d9 55%, #db2777 100%)', padding: '24px 32px 28px', textAlign: 'center', color: '#ffffff' }}>
        <img src={logo} alt="Next Level" style={{ height: 74, margin: '0 auto', display: 'block' }} />
        <p style={{ marginTop: 12, fontSize: 13, letterSpacing: '0.22em', textTransform: 'uppercase', opacity: 0.85 }}>Потврда за роденден</p>
        <p style={{ marginTop: 4, fontSize: 30, fontWeight: 800, lineHeight: 1.15 }}>
          🎉 {s.kidName || 'Роденденска забава'}
          {s.kidAge != null && <span style={{ fontWeight: 600 }}> · {s.kidAge} год.</span>}
        </p>
        <p style={{ marginTop: 10, display: 'inline-block', borderRadius: 999, padding: '4px 14px', fontSize: 12, fontWeight: 700, background: s.isConfirmed ? '#0b8f63' : '#fbbf24', color: s.isConfirmed ? '#ffffff' : '#422006' }}>
          {s.isConfirmed ? '✓ ПОТВРДЕНО' : 'ЧЕКА ПОТВРДА'} · Бр. {s.id}
        </p>
      </div>

      <div style={{ padding: '22px 28px 8px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Info icon="📅" label="Датум" value={s.date ?? '-'} wide />
          <Info icon="🕒" label="Почеток" value={s.time ? `${s.time} часот` : '-'} />
          <Info icon="⭐" label="Пакет" value={s.tierName ?? '-'} />
          <Info icon="🧒" label="Деца" value={s.kidsCount} />
          <Info icon="🧑" label="Возрасни" value={s.adultsCount} />
        </div>

        {s.pizzas.length > 0 && (
          <Block title="🍕 Пици за деца" aside={`${s.pizzaCount} пици · во пакетот`}>
            {s.pizzas.map((p, i) => (
              <Line key={i} left={<><b style={{ color: '#6d28d9' }}>{p.qty ? `${p.qty}×` : ''}</b> {p.name}</>} />
            ))}
          </Block>
        )}
        {s.groups.map((g) => (
          <Block key={g.key} title={g.title} aside={prices ? den(g.total) : null}>
            {g.lines.map((l, i) => (
              <Line key={i} left={<>{l.name}{l.qty > 1 && <b style={{ color: '#6d28d9' }}> × {l.qty}</b>}</>} right={prices ? den(l.price * l.qty) : null} />
            ))}
          </Block>
        ))}
        {notes && s.notes && (
          <Block title="📝 Белешка">
            <p style={{ padding: '11px 14px', fontSize: 14, lineHeight: 1.55, color: '#334155', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: '#fffbeb' }}>{s.notes}</p>
          </Block>
        )}

        {prices && s.total != null && (
          <div style={{ marginTop: 16, borderRadius: 18, padding: '14px 18px', background: 'linear-gradient(135deg, #ede9fe, #fce7f3)', color: '#4c1d95' }}>
            {s.packagePrice > 0 && <Sum label={`Пакет ${s.tierName ?? ''} · ${s.kidsCount} деца`} value={s.packagePrice} />}
            {s.groups.map((g) => (
              <Sum key={g.key} label={g.label} value={g.total} />
            ))}
            <div style={{ marginTop: 8, paddingTop: 10, borderTop: '1px dashed #c4b5fd', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>Вкупно за плаќање</span>
              <span style={{ fontSize: 26, fontWeight: 800, color: '#6d28d9' }}>{den(s.total)}</span>
            </div>
            <p style={{ marginTop: 8, fontSize: 12, lineHeight: 1.45, color: '#6b21a8' }}>{DRINKS_NOTE}</p>
          </div>
        )}
      </div>

      <div style={{ padding: '14px 28px 22px', textAlign: 'center' }}>
        <p style={{ fontSize: 14, fontWeight: 600, color: '#6d28d9' }}>Ви благодариме! Се гледаме на забавата 🎈</p>
        <p style={{ marginTop: 2, fontSize: 12, color: '#64748b' }}>nextlevel.mk</p>
      </div>
    </div>
  )
}

function Info({ icon, label, value, wide }) {
  return (
    <div style={{ gridColumn: wide ? 'span 2' : undefined, borderRadius: 16, padding: '10px 14px', background: '#f5f3ff', border: '1px solid #ede9fe' }}>
      <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#7c3aed' }}>{icon} {label}</p>
      <p style={{ marginTop: 2, fontSize: wide ? 19 : 17, fontWeight: 700 }}>{value}</p>
    </div>
  )
}

function Block({ title, aside, children }) {
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <p style={{ fontSize: 15, fontWeight: 800 }}>{title}</p>
        {aside && <p style={{ fontSize: 12, fontWeight: 600, color: '#7c3aed' }}>{aside}</p>}
      </div>
      <div style={{ borderRadius: 16, border: '1px solid #ede9fe', overflow: 'hidden' }}>{children}</div>
    </div>
  )
}

const Line = ({ left, right }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '9px 14px', fontSize: 14, borderBottom: '1px solid #f5f3ff', color: '#334155' }}>
    <span>{left}</span>
    {right && <b style={{ color: '#6d28d9', whiteSpace: 'nowrap' }}>{right}</b>}
  </div>
)

const Sum = ({ label, value }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '3px 0', fontSize: 14 }}>
    <span>{label}</span>
    <b style={{ whiteSpace: 'nowrap' }}>{den(value)}</b>
  </div>
)

const styles = {
  stack: { display: 'flex', flexDirection: 'column', gap: 14 },
  footer: { display: 'flex', gap: 8, marginTop: 12 },
  text: { ...font.body, margin: 0, padding: '14px 16px', borderRadius: radius.md, background: color.surfaceMuted, fontFamily: 'inherit', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', userSelect: 'text', WebkitUserSelect: 'text' },
  viber: { flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: radius.pill, background: color.cta, color: color.onPrimary, fontSize: size.body, fontWeight: 600 },
}
