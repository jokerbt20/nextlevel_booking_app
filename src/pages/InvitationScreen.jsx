import { useEffect, useRef, useState } from 'react'
import { createInvitation, getInvitationStatus } from '../api/bookings'
import { useBackHandler } from '../lib/backStack'
import { includesInvitation } from '../lib/clientSummary'
import { pictureName, sharePicture, shrinkPicture } from '../lib/pictures'
import { toast } from '../lib/toast'
import { confirmLeave, useUnsaved } from '../lib/unsaved'
import { formatDate, toDateKey, toTimeKey } from '../utils/format'
import { color, font, radius } from '../theme'
import Header from '../components/Header'
import Icon from '../components/Icon'
import Screen from '../components/Screen'
import { Button, Callout, Chip, ChipRow, Field, InlineError, Input, Section, TextArea } from '../components/ui'

const IDEAS = [
  ['Гејминг', 'Гејминг и неон, златни сјајни букви'],
  ['Принцеза', 'Принцеза, розово и златно, круна'],
  ['Супер херои', 'Супер херои, сино и црвено'],
  ['Фудбал', 'Фудбал, зелено и бело'],
  ['Елегантно', 'Едноставно и елегантно, пастелни бои'],
]

/**
 * A birthday invitation as a picture, painted on the server with the NextLevel
 * logo. Each attempt costs the owner a little, so nothing is painted until asked,
 * and every version made here is kept to choose from.
 */
export default function InvitationScreen({ booking, onClose, onMarkSent }) {
  const [facts, setFacts] = useState({
    kidName: booking.kidName ?? '',
    kidAge: booking.kidAge != null ? String(booking.kidAge) : '',
    date: toDateKey(booking.eventDate),
    time: toTimeKey(booking.eventDate),
  })
  const [prompt, setPrompt] = useState('')
  const [example, setExample] = useState(null)
  const [designs, setDesigns] = useState([]) // newest first, as base64 JPEGs
  const [shown, setShown] = useState(0)
  const [isPainting, setIsPainting] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [wasSent, setWasSent] = useState(false) // the picture left the app
  const [isReady, setIsReady] = useState(true)
  const [error, setError] = useState(null)
  const top = useRef(null)
  const file = useRef(null)
  const alive = useRef(true)

  const hasInvitation = includesInvitation(booking.tierName)
  const current = designs[shown]
  const set = (patch) => setFacts((f) => ({ ...f, ...patch }))

  // A painted picture lives only on this screen until it is sent.
  useUnsaved(isPainting || (designs.length > 0 && !wasSent))
  const leave = () => confirmLeave() && onClose()
  useBackHandler(leave)

  useEffect(() => {
    alive.current = true
    getInvitationStatus(booking.id)
      .then((s) => alive.current && setIsReady(s.configured !== false))
      .catch(() => {})
    return () => {
      alive.current = false
    }
  }, [booking.id])

  async function paint() {
    if (!facts.kidName.trim()) return setError('Write the child’s name.')
    if (!facts.date) return setError('Pick the date.')
    setError(null)
    setIsPainting(true)
    top.current?.scrollIntoView({ block: 'end' })
    try {
      const picture = await createInvitation(booking.id, {
        kidName: facts.kidName.trim(),
        kidAge: facts.kidAge,
        date: facts.date,
        time: facts.time,
        prompt: prompt.trim(),
        image: example,
      })
      if (!alive.current) return
      setDesigns((d) => [picture, ...d])
      setShown(0)
      setWasSent(false)
    } catch (err) {
      if (alive.current) setError(err.message)
    } finally {
      if (alive.current) setIsPainting(false)
    }
  }

  async function send() {
    setIsSending(true)
    try {
      if (await sharePicture(current, `${pictureName('pokana', facts.kidName)}.jpg`, 'Send the invitation')) setWasSent(true)
    } catch {
      toast('Could not open sharing. Try again.')
    } finally {
      setIsSending(false)
    }
  }

  async function pick(e) {
    const chosen = e.target.files?.[0]
    e.target.value = ''
    if (!chosen) return
    try {
      setExample(await shrinkPicture(chosen))
    } catch {
      toast('Could not open that picture. Choose another one.')
    }
  }

  return (
    <Screen kind="modal" level={2} label="Invitation">
      <Header title="Invitation" onClose={leave} />
      <span ref={top} />
      <div style={styles.page}>
        {!isReady && (
          <Callout tone="warning">
            <p style={{ ...font.subhead, color: color.text }}>Invitations are not set up on the server yet.</p>
          </Callout>
        )}
        <InlineError>{error}</InlineError>

        {(isPainting || current) && (
          <div style={styles.result}>
            {isPainting ? (
              <div className="skeleton" style={styles.painting} role="status">
                <Icon name="sparkles" size={36} strokeWidth={1.6} />
                <p style={font.headline}>Painting the invitation</p>
                <p style={font.subhead}>About 15 seconds. Keep this screen open.</p>
              </div>
            ) : (
              <img src={`data:image/jpeg;base64,${current}`} alt="The invitation" style={styles.picture} />
            )}
            {!isPainting && (
              <>
                <p style={font.subhead}>Check the name, date and time before sending. A painted letter can come out wrong.</p>
                <Button full disabled={isSending} onClick={send}>
                  <Icon name="send" size={18} strokeWidth={2.2} /> Send on Viber or elsewhere
                </Button>
                {hasInvitation && !booking.invitationSent && (
                  <Button full variant="success" onClick={() => onMarkSent(true)}>
                    <Icon name="check" size={18} strokeWidth={2.4} /> Mark as sent
                  </Button>
                )}
              </>
            )}
            {designs.length > 1 && !isPainting && (
              <div style={styles.versions} className="no-scrollbar">
                {designs.map((d, i) => (
                  <button
                    key={designs.length - i}
                    type="button"
                    aria-label={`Version ${designs.length - i}`}
                    aria-pressed={i === shown}
                    style={{ ...styles.version, ...(i === shown ? styles.versionOn : {}) }}
                    onClick={() => setShown(i)}
                  >
                    <img src={`data:image/jpeg;base64,${d}`} alt="" style={styles.thumb} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <Section title="On the invitation" icon="balloon" hue="var(--brand-pink)">
          <Field label="Child’s name" hint="Write it as it should appear, in Cyrillic: Јана, not Jana.">
            <Input icon="smile" value={facts.kidName} placeholder="Јана" onChange={(e) => set({ kidName: e.target.value })} />
          </Field>
          <div style={styles.pair}>
            <Field label="Turning">
              <Input inputMode="numeric" value={facts.kidAge} placeholder="7" onChange={(e) => set({ kidAge: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
            </Field>
            <Field label="Time">
              <Input type="time" value={facts.time} onChange={(e) => set({ time: e.target.value })} />
            </Field>
          </div>
          <Field label="Date">
            <Input type="date" value={facts.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
        </Section>

        <Section title="How it looks" icon="sparkles" hue="var(--brand-purple)" footer="Leave it empty for the NextLevel gaming look.">
          <ChipRow>
            {IDEAS.map(([label, idea]) => {
              const isOn = prompt.includes(idea)
              return (
                <Chip key={label} active={isOn} onClick={() => setPrompt((p) => (isOn ? p.replace(idea, '').trim() : [p, idea].filter(Boolean).join('\n')))}>
                  {label}
                </Chip>
              )
            })}
          </ChipRow>
          <Field label="Your wishes">
            <TextArea value={prompt} maxLength={2000} placeholder="Неон виолетово и розово, златно име, ѕвезди…" onChange={(e) => setPrompt(e.target.value)} />
          </Field>
          <input ref={file} type="file" accept="image/*" hidden onChange={pick} />
          {example ? (
            <div style={styles.example}>
              <img src={example.url} alt="Your example" style={styles.exampleImage} />
              <p style={{ ...font.subhead, flex: 1 }}>The invitation follows this theme and its colours.</p>
              <Button variant="ghost" size="small" onClick={() => setExample(null)}>Remove</Button>
            </div>
          ) : (
            <Button full variant="neutral" onClick={() => file.current.click()}>
              <Icon name="camera" size={20} strokeWidth={2} /> Add an example picture
            </Button>
          )}
        </Section>

        <Button full variant={current ? 'neutral' : 'primary'} disabled={isPainting || !isReady} onClick={paint}>
          <Icon name="sparkles" size={18} strokeWidth={2} /> {isPainting ? 'Painting…' : current ? 'Make another version' : 'Create invitation'}
        </Button>

        {hasInvitation && (
          <div style={styles.state}>
            <span style={{ flex: 1 }}>
              <span style={{ ...font.headline, display: 'block', color: booking.invitationSent ? color.success : color.warning }}>
                {booking.invitationSent ? 'Invitation sent' : 'Not sent yet'}
              </span>
              <span style={font.footnote}>
                {booking.invitationSent && booking.invitationSentAt ? `Marked ${formatDate(booking.invitationSentAt)}` : `${booking.tierName} includes an invitation`}
              </span>
            </span>
            <Button size="small" variant="neutral" onClick={() => onMarkSent(!booking.invitationSent)}>
              {booking.invitationSent ? 'Not sent after all' : 'Mark as sent'}
            </Button>
          </div>
        )}
      </div>
    </Screen>
  )
}

const styles = {
  page: { padding: '4px 16px calc(var(--inset-bottom) + 32px)', display: 'flex', flexDirection: 'column', gap: 20 },
  pair: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  result: { display: 'flex', flexDirection: 'column', gap: 12 },
  painting: { aspectRatio: '2 / 3', maxHeight: '60vh', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.lg, background: color.card, color: 'var(--brand-purple)', textAlign: 'center' },
  picture: { width: '100%', borderRadius: radius.lg, display: 'block' },
  versions: { display: 'flex', gap: 8, overflowX: 'auto' },
  version: { width: 64, height: 96, flexShrink: 0, padding: 0, border: 'none', borderRadius: radius.sm, overflow: 'hidden', background: color.card, opacity: 0.6 },
  versionOn: { opacity: 1, boxShadow: `0 0 0 2px ${color.text}`, margin: 2 },
  thumb: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  example: { display: 'flex', alignItems: 'center', gap: 12 },
  exampleImage: { width: 72, height: 72, objectFit: 'cover', borderRadius: radius.md },
  state: { display: 'flex', alignItems: 'center', gap: 12 },
}
