import { useEffect, useState } from 'react'
import {
  cancelMyTimeOff,
  dropShift,
  getMyMonth,
  getMyStaffProfile,
  requestMyTimeOff,
  takeShift,
} from '../api/staff'
import { useAuth } from '../contexts/AuthContext'
import {
  PLAN_KIND_MK,
  TIME_OFF_KINDS_MK,
  TIME_OFF_TONE,
  WEEKDAYS_SHORT_MK,
  birthdaysMk,
  daysMk,
  errorMk,
  hoursMk,
  isoDay,
  monthMk,
  rangeMk,
  statusMk,
  timeOffKindMk,
  timeOf,
  whenMk,
} from '../lib/staffMk'
import { DAY_KINDS, dayKind } from '../lib/pay'
import { usePullRefresh } from '../lib/refresh'
import Header from '../components/Header'
import Icon from '../components/Icon'
import { partyLight } from '../components/BookingRow'
import { toast } from '../lib/toast'
import { useTierColors } from '../lib/tiers'
import {
  Badge,
  Button,
  Callout,
  Chip,
  EmptyState,
  Field,
  InlineError,
  Input,
  MonthBar,
  PackageName,
  Segmented,
  Sheet,
  SkeletonList,
} from '../components/ui'
import { color, font, radius, size } from '../theme'

const currentMonth = () => {
  const d = new Date()
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}

/**
 * A staff member's own screen, and where they land when they sign in. In
 * Macedonian, like the web's /my/work, because this is the screen the team opens.
 *
 * Two jobs, in this order: see the birthdays I am on, and take or drop one. So
 * it is one hours card and then three segments — mine, the ones I can still
 * take, and my days off. Nothing here carries pay: the API does not return it.
 */
export default function MyWorkScreen() {
  const { user } = useAuth()
  const [{ year, month }, setMonth] = useState(currentMonth)
  const [profile, setProfile] = useState(null)
  const [monthData, setMonthData] = useState(null)
  const [notOnTeam, setNotOnTeam] = useState(false)
  const [error, setError] = useState(null)
  const [chosenTab, setTab] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [showPast, setShowPast] = useState(false)
  const [draft, setDraft] = useState(null) // the days-off request while its sheet is open
  const [isSending, setIsSending] = useState(false)

  async function loadProfile() {
    try {
      setProfile(await getMyStaffProfile())
      setError(null)
    } catch (err) {
      // A login that is not on the team list. Its own state rather than an error:
      // there is nothing the person can do about it, and they need to know who can.
      if (err.status === 404) setNotOnTeam(true)
      else setError(errorMk(err, 'Не се вчита. Обиди се повторно.'))
    }
  }

  async function loadMonth(y = year, m = month) {
    try {
      setMonthData(await getMyMonth(y, m))
    } catch (err) {
      if (err.status !== 404) setError(errorMk(err, 'Не се вчита. Обиди се повторно.'))
    }
  }

  useEffect(() => {
    loadProfile()
  }, [])

  useEffect(() => {
    loadMonth(year, month)
  }, [year, month]) // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = () => Promise.all([loadProfile(), loadMonth()])
  usePullRefresh(refresh)

  function stepMonth(delta) {
    const d = new Date(year, month - 1 + delta, 1)
    setMonth({ year: d.getFullYear(), month: d.getMonth() + 1 })
    setShowPast(false)
  }

  async function take(b) {
    setBusyId(b.bookingId)
    try {
      await takeShift(b.bookingId)
      await refresh()
      toast('Успешно се пријави на роденденот', 'success')
    } catch (err) {
      toast(errorMk(err, 'Не успеа да се пријавиш. Обиди се повторно.'))
    } finally {
      setBusyId(null)
    }
  }

  async function drop(b) {
    const ok = confirm(
      `Да се откажеш од овој роденден?\n\n${whenMk(b.eventDate)} · ${b.kidName || 'Роденден'}. ` +
        `Тоа одзема ${hoursMk(monthData?.shiftHours ?? 3)} од твојот месец, а забавата се враќа на листата за некој друг.`,
    )
    if (!ok) return
    setBusyId(b.bookingId)
    try {
      await dropShift(b.bookingId)
      await refresh()
      toast('Се одјави од роденденот', 'success')
    } catch (err) {
      toast(errorMk(err, 'Не успеа да се одјавиш. Обиди се повторно.'))
    } finally {
      setBusyId(null)
    }
  }

  function startRequest() {
    const today = isoDay(new Date())
    setDraft({ startDate: today, endDate: today, kind: 'vacation', reason: '' })
  }

  async function sendRequest() {
    setIsSending(true)
    try {
      await requestMyTimeOff({
        startDate: draft.startDate,
        endDate: draft.endDate,
        kind: draft.kind,
        reason: draft.reason.trim() || null,
      })
      setDraft(null)
      setTab('time-off')
      await loadProfile()
      toast('Испратено. Одговорот ќе го видиш тука.', 'success')
    } catch (err) {
      toast(errorMk(err, 'Барањето не се испрати. Обиди се повторно.'))
    } finally {
      setIsSending(false)
    }
  }

  async function withdraw(id) {
    try {
      await cancelMyTimeOff(id)
      await loadProfile()
      toast('Барањето е повлечено', 'success')
    } catch (err) {
      toast(errorMk(err, 'Не успеа да се повлече.'))
    }
  }

  if (notOnTeam) {
    return (
      <div>
        <Header title="Моја работа" />
        <EmptyState
          icon="people"
          title="Оваа најава не е во тимот"
          detail={`Најавен си како ${user?.username ?? '—'}, а таа најава не е на листата на вработени, па нема свои родендени или слободни денови.`}
        />
      </div>
    )
  }

  const firstName = profile?.fullName?.split(' ')[0]
  const now = currentMonth()
  const isThisMonth = year === now.year && month === now.month

  const birthdays = monthData?.birthdays ?? []
  const mine = birthdays.filter((b) => b.isMine)
  const mineUpcoming = mine.filter((b) => !b.isPast)
  const minePast = mine.filter((b) => b.isPast)
  // Worked so far: theirs from the 1st up to and including today.
  const today = isoDay(new Date())
  const workedCount = mine.filter((b) => b.eventDate.slice(0, 10) <= today).length
  const openOnes = birthdays.filter((b) => b.canTake).sort((a, b) => a.eventDate.localeCompare(b.eventDate))

  // Opens on their own birthdays when some are still to come, otherwise on the
  // ones they could take — an empty first screen helps nobody.
  const tab = chosenTab ?? (monthData && mineUpcoming.length === 0 ? 'open' : 'mine')
  const count = (n) => (n ? ` ${n}` : '')
  const tabs = [
    { key: 'mine', label: `Мои${count(mine.length)}` },
    { key: 'open', label: `Слободни${count(openOnes.length)}` },
    { key: 'time-off', label: `Денови${count(profile?.pendingCount)}` },
  ]

  return (
    <div>
      <Header title={firstName ? `Здраво, ${firstName}` : 'Моја работа'} />

      <div className="enter" style={styles.container}>
        {profile?.jobTitle && <p style={styles.jobTitle}>{profile.jobTitle}</p>}

        {error && (
          <InlineError>
            {error}{' '}
            <button type="button" style={styles.linkButton} onClick={refresh}>
              Обиди се повторно
            </button>
          </InlineError>
        )}

        {/* ── Month ─────────────────────────────────────────── */}
        <MonthBar
          label={monthMk(year, month)}
          hint={isThisMonth ? null : 'Допри за овој месец'}
          onPrev={() => stepMonth(-1)}
          onNext={() => stepMonth(1)}
          onLabel={() => {
            setMonth(currentMonth())
            setShowPast(false)
          }}
          labelDisabled={isThisMonth}
          prevLabel="Претходен месец"
          nextLabel="Следен месец"
        />

        {/* ── Hours ─────────────────────────────────────────── */}
        {monthData ? <Hours data={monthData} workedCount={workedCount} /> : !error && <SkeletonList count={2} />}

        {monthData?.plan && <Plan plan={monthData.plan} />}

        <Segmented options={tabs} value={tab} onChange={setTab} />

        {/* ── Content ───────────────────────────────────────── */}
        {tab === 'time-off' ? (
          <TimeOffList profile={profile} onRequest={startRequest} onWithdraw={withdraw} />
        ) : !monthData ? (
          !error && <SkeletonList count={3} />
        ) : tab === 'mine' ? (
          <>
            <BirthdayList
              items={mineUpcoming}
              shiftHours={monthData.shiftHours}
              busyId={busyId}
              onTake={take}
              onDrop={drop}
              highlightNext={isThisMonth}
              empty={{
                title: minePast.length > 0 ? 'Нема повеќе родендени за тебе овој месец' : 'Уште немаш родендени',
                detail:
                  openOnes.length > 0
                    ? `Има ${birthdaysMk(openOnes.length)} што можеш да ги земеш. Отвори „Слободни“.`
                    : 'Кога ќе се пријавиш на роденден, ќе се појави тука.',
              }}
            />
            {mineUpcoming.length === 0 && openOnes.length > 0 && (
              <Button full onClick={() => setTab('open')}>
                Види слободни родендени
              </Button>
            )}
            {minePast.length > 0 && (
              <>
                <Button variant="neutral" full onClick={() => setShowPast((s) => !s)}>
                  {showPast ? 'Скриј ги завршените' : `Завршени овој месец (${minePast.length})`}
                </Button>
                {showPast && (
                  <BirthdayList items={minePast} shiftHours={monthData.shiftHours} busyId={busyId} />
                )}
              </>
            )}
          </>
        ) : (
          <BirthdayList
            items={openOnes}
            shiftHours={monthData.shiftHours}
            busyId={busyId}
            onTake={take}
            onDrop={drop}
            empty={{
              title: 'Нема слободни родендени',
              detail: 'Во овој месец нема роденден на кој можеш да се пријавиш. Пробај следниот месец.',
            }}
          />
        )}
      </div>

      {draft && (
        <Sheet
          title="Побарај слободни денови"
          subtitle="Се бројат двата дена. За еден ден избери ист датум двапати."
          onClose={() => setDraft(null)}
          footer={
            <Button
              full
              style={{ marginTop: 16 }}
              disabled={isSending || draft.endDate < draft.startDate}
              onClick={sendRequest}
            >
              {isSending ? 'Се испраќа…' : 'Испрати барање'}
            </Button>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 12 }}>
              <Field label="Прв ден">
                <Input
                  type="date"
                  value={draft.startDate}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      startDate: e.target.value,
                      // Dragging the start past the end is a typo, not a negative range.
                      endDate: d.endDate < e.target.value ? e.target.value : d.endDate,
                    }))
                  }
                />
              </Field>
              <Field label="Последен ден">
                <Input
                  type="date"
                  min={draft.startDate}
                  value={draft.endDate}
                  onChange={(e) => setDraft((d) => ({ ...d, endDate: e.target.value }))}
                />
              </Field>
            </div>
            <Field label="Вид">
              {/* Four big buttons rather than a dropdown: one tap beats two. */}
              <div style={styles.kindGrid}>
                {TIME_OFF_KINDS_MK.map((k) => (
                  <Chip
                    key={k.key}
                    active={draft.kind === k.key}
                    onClick={() => setDraft((d) => ({ ...d, kind: k.key }))}
                                      >
                    {k.label}
                  </Chip>
                ))}
              </div>
            </Field>
            <Field label="Причина">
              <Input
                placeholder="Не е задолжително"
                value={draft.reason}
                onChange={(e) => setDraft((d) => ({ ...d, reason: e.target.value }))}
              />
            </Field>
          </div>
        </Sheet>
      )}
    </div>
  )
}

/* ── Hours ─────────────────────────────────────────────────────────────────── */

function Hours({ data, workedCount }) {
  const hasTarget = data.targetHours > 0
  return (
    <div className="cell-list">
      <HoursRow
        label="Пријавени работни часови"
        value={hasTarget ? hoursMk(data.targetHours) : '0 ч'}
        sub={
          hasTarget
            ? `${hoursMk(data.weeklyHours)} неделно${data.timeOffDays > 0 ? `, ${daysMk(data.timeOffDays)} слободни` : ''}`
            : 'Не се внесени часови'
        }
      />
      <HoursRow
        label="Одработени работни часови"
        value={hoursMk(workedCount * data.shiftHours)}
        sub={`${birthdaysMk(workedCount)} × ${hoursMk(data.shiftHours)}`}
      />
      <HoursRow
        label="Родендени на кои си асајнирана"
        value={hoursMk(data.assignedHours)}
        sub={`${birthdaysMk(data.assignedCount)} овој месец × ${hoursMk(data.shiftHours)}`}
      />
    </div>
  )
}

/**
 * "Basic + birthdays", counted in birthdays: how many the basic salary covers and
 * which ones are past it. No amounts, because the server sends none to staff.
 */
function Plan({ plan }) {
  const extra = plan.extraRegular + plan.extraSunday + plan.extraHoliday
  const reached = plan.remainingToBasic === 0
  const pct = plan.includedBirthdays > 0 ? Math.min(100, (plan.coveredCount / plan.includedBirthdays) * 100) : 100
  const boxes = [
    [DAY_KINDS[0], 'Обичен ден', plan.extraRegular],
    [DAY_KINDS[1], 'Недела', plan.extraSunday],
    [DAY_KINDS[2], 'Празник', plan.extraHoliday],
  ]
  return (
    <section style={styles.plan}>
      <div style={styles.offHead}>
        <p style={font.headline}>Основна плата</p>
        <p style={font.title2}>
          {plan.totalCount} <span style={font.subhead}>/ {plan.includedBirthdays}</span>
        </p>
      </div>
      <div style={styles.planTrack}>
        <div className="grow" style={{ height: '100%', width: `${pct}%`, borderRadius: radius.pill, background: reached ? color.success : color.primary }} />
      </div>
      <p style={font.body}>
        {!reached
          ? `Уште ${birthdaysMk(plan.remainingToBasic)} до основната плата.`
          : extra > 0
            ? `Основната е исполнета. Имаш ${birthdaysMk(extra)} над основната, што се плаќаат дополнително.`
            : 'Основната е исполнета. Секој следен роденден се плаќа дополнително.'}
      </p>
      {extra > 0 && (
        <div style={styles.planBoxes}>
          {boxes.map(([kind, label, n]) => (
            <div key={kind.key} style={{ ...styles.planBox, background: `color-mix(in srgb, ${kind.hue} 16%, transparent)` }}>
              <p style={{ ...font.title2, color: kind.hue }}>{n}</p>
              <p style={font.footnote}>{label}</p>
            </div>
          ))}
        </div>
      )}
      {extra > plan.extraDone && <p style={font.footnote}>Од дополнителните, {plan.extraDone} се одработени, а {extra - plan.extraDone} се закажани.</p>}
    </section>
  )
}

function HoursRow({ label, value, sub }) {
  return (
    <div style={styles.hoursRow}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={font.body}>{label}</p>
        <p style={font.footnote}>{sub}</p>
      </div>
      <p style={styles.hoursValue}>{value}</p>
    </div>
  )
}

/* ── Birthdays ─────────────────────────────────────────────────────────────── */

function BirthdayList({ items, shiftHours, busyId, onTake, onDrop, empty, highlightNext }) {
  const tierColor = useTierColors()
  if (items.length === 0) {
    return empty ? <EmptyState icon="balloon" title={empty.title} detail={empty.detail} /> : null
  }
  const nextId = highlightNext ? items.find((b) => !b.isPast)?.bookingId : undefined
  return (
    <div className="cell-list">
      {items.map((b) => (
        <Birthday
          key={b.bookingId}
          b={b}
          accent={b.tierName ? tierColor(b.tierName) : undefined}
          shiftHours={shiftHours}
          busy={busyId === b.bookingId}
          isNext={b.bookingId === nextId}
          onTake={() => onTake?.(b)}
          onDrop={() => onDrop?.(b)}
        />
      ))}
    </div>
  )
}

const pad = (n) => String(n).padStart(2, '0')

function Birthday({ b, accent, shiftHours, busy, isNext, onTake, onDrop }) {
  const start = new Date(b.eventDate)
  const end = new Date(start.getTime() + shiftHours * 3_600_000)
  const isToday = isoDay(start) === isoDay(new Date())
  const short = !b.isPast && b.suggestedCrew > 0 && b.crewCount < b.suggestedCrew
  const crew = [b.isMine ? 'Ти' : null, ...b.crewFirstNames].filter(Boolean)

  return (
    <article style={styles.birthday}>
      {/* When and how big. The next one sits in its package colour. */}
      <div className={isNext ? 'party-light' : undefined} style={{ ...styles.head, ...(isNext ? { ...styles.headNext, ...partyLight(accent) } : {}) }}>
        <div style={styles.when}>
          <span style={styles.day}>{start.getDate()}</span>
          <span style={styles.weekday}>{isToday ? 'денес' : WEEKDAYS_SHORT_MK[start.getDay()]}</span>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          {isNext && <p style={styles.next}>Следен роденден</p>}
          <p style={font.title3}>
            {b.kidName || 'Роденден'}
            {b.kidAge ? `, ${b.kidAge} год.` : ''}
          </p>
          <p style={font.body}>
            {timeOf(b.eventDate)} до {pad(end.getHours())}:{pad(end.getMinutes())} ({hoursMk(shiftHours)})
          </p>
          <p style={styles.meta}>
            {b.tierName && <PackageName name={b.tierName} accent={accent} />}
            <span>{b.kidsCount} деца</span>
            <span>{b.adultsCount} возрасни</span>
          </p>
          {/* Whether the food order is confirmed, in words as well as colour. */}
          <p style={{ ...styles.state, color: b.isOrderComplete ? color.success : color.warning }}>
            {b.isOrderComplete ? 'Потврден' : 'Не е потврден'}
          </p>
        </div>
      </div>

      {b.isMine && b.planKind && (
        <p style={{ ...font.subhead, color: b.planKind === 'covered' ? color.muted : dayKind(b.planKind).hue, fontWeight: 600 }}>
          {PLAN_KIND_MK[b.planKind]}
          {b.holidayName ? ` · ${b.holidayName}` : ''}
        </p>
      )}

      {b.clashesWithTimeOff && (
        <Callout tone={b.isMine ? 'danger' : 'warning'}>
          <p style={{ ...font.subhead, color: color.text }}>
            {b.isMine
              ? `Тој ден имаш слободен ден${b.assignedByUsername ? `. Провери со ${b.assignedByUsername}` : ''}.`
              : 'Тој ден имаш слободен ден, па не можеш да го земеш.'}
          </p>
        </Callout>
      )}

      {/* Who is on it, "you" first, against the minimum the owner entered. */}
      <div>
        <p style={font.body}>
          <span style={{ color: color.muted }}>Пријавени {b.crewCount}: </span>
          {crew.length ? crew.join(', ') : 'никој уште'}
        </p>
        {b.suggestedCrew > 0 && (
          <p style={{ ...font.subhead, ...(short ? { color: color.warning, fontWeight: 600 } : {}) }}>
            Минимум {b.suggestedCrew} {b.suggestedCrew === 1 ? 'девојка' : 'девојки'}
          </p>
        )}
        {b.isMine && !b.selfAssigned && b.assignedByUsername && <p style={font.footnote}>Те стави {b.assignedByUsername}.</p>}
      </div>

      <PackageAndNotes b={b} />

      {/* The one action that matters, last, under the thumb. */}
      {b.canTake && (
        <Button full disabled={busy} onClick={onTake}>
          {busy ? 'Се пријавувам…' : `Земи го (+${hoursMk(shiftHours)})`}
        </Button>
      )}
      {b.canDrop && (
        <div style={styles.mine}>
          <span style={styles.onIt}>
            <Icon name="check" size={18} strokeWidth={2.4} style={{ color: color.success }} /> Ти си на него
          </span>
          <Button variant="danger" size="small" disabled={busy} onClick={onDrop}>
            {busy ? 'Се одјавувам…' : 'Откажи се'}
          </Button>
        </div>
      )}
      {!b.canTake && !b.canDrop && (
        <p style={font.subhead}>{b.isPast ? (b.isMine ? 'Завршено, работеше' : 'Завршено') : 'Ти си на него'}</p>
      )}
    </article>
  )
}

const TYPE_LABELS = { activity: 'Активности', food: 'Храна и пијалок', service: 'Услуги' }

function PackageAndNotes({ b }) {
  const [open, setOpen] = useState(false)
  const includes = b.tierIncludes ?? []
  const hasNotes = Boolean(b.notes)
  if (!b.tierName && includes.length === 0 && b.addons.length === 0 && !hasNotes) return null

  const groups = [
    ...includes
      .reduce((map, item) => {
        const key = TYPE_LABELS[item.type] ? item.type : 'service'
        return map.set(key, [...(map.get(key) ?? []), item])
      }, new Map())
      .entries(),
  ]

  return (
    <div>
      <button type="button" style={styles.foldButton} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span style={{ flex: 1, minWidth: 0 }}>
          Пакет{b.tierName ? ` ${b.tierName}` : ''}
          {hasNotes ? ' и белешки' : ''}
        </span>
        {hasNotes && <Badge tone="warning">белешка</Badge>}
        <Icon
          name="chevronDown"
          size={18}
          strokeWidth={2.2}
          style={{ color: color.muted, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
        />
      </button>
      {open && (
        <div style={styles.foldBody}>
          {hasNotes && (
            <Callout tone="warning">
              <p style={font.headline}>Белешки</p>
              <p style={{ ...font.body, whiteSpace: 'pre-line' }}>{b.notes}</p>
            </Callout>
          )}
          {groups.length === 0 && b.tierName && (
            <p style={font.subhead}>За пакетот {b.tierName} нема внесено што вклучува.</p>
          )}
          {groups.map(([type, list]) => (
            <div key={type}>
              <p style={styles.groupTitle}>{TYPE_LABELS[type]}</p>
              {list.map((item) => (
                <p key={item.name} style={styles.includeLine}>
                  <Icon name="check" size={16} strokeWidth={2.4} style={{ color: color.success, flexShrink: 0, marginTop: 2 }} />
                  <span>
                    {item.name}
                    {item.quantityNote && <span style={{ color: color.muted }}> · {item.quantityNote}</span>}
                    {item.description && <span style={{ display: 'block', ...font.footnote }}>{item.description}</span>}
                  </span>
                </p>
              ))}
            </div>
          ))}
          {b.addons.length > 0 && (
            <div>
              <p style={styles.groupTitle}>Додатоци</p>
              <p style={font.body}>{b.addons.join(', ')}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ── Days off ──────────────────────────────────────────────────────────────── */

function TimeOffList({ profile, onRequest, onWithdraw }) {
  if (!profile) return <SkeletonList count={2} />
  return (
    <>
      <Button full onClick={onRequest}>
        <Icon name="plus" size={16} strokeWidth={2.6} /> Побарај слободни денови
      </Button>
      {profile.timeOff.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="Сè уште ништо"
          detail="Побарај ги деновите што ти требаат. Барањето чека тука додека не ти одговорат, а дотогаш можеш да го повлечеш."
        />
      ) : (
        <div>
          <p style={{ ...font.subhead, marginBottom: 12 }}>
            <b style={{ color: color.text }}>{profile.approvedDaysThisYear}</b> одобрени денови оваа година,{' '}
            <b style={{ color: profile.pendingCount > 0 ? color.warning : color.text }}>{profile.pendingCount}</b> чекаат одговор
          </p>
          <div className="cell-list">
            {profile.timeOff.map((r) => (
              <div key={r.id} style={{ padding: '14px 0' }}>
                <div style={styles.offHead}>
                  <p style={font.headline}>{rangeMk(r.startDate, r.endDate)}</p>
                  <Badge tone={TIME_OFF_TONE[r.status] ?? 'slate'}>{statusMk(r.status)}</Badge>
                </div>
                <p style={font.subhead}>
                  {timeOffKindMk(r.kind)}, {daysMk(r.dayCount)}
                </p>
                {r.reason && <p style={font.body}>{r.reason}</p>}
                {r.reviewNote && <p style={{ ...font.subhead, color: color.text }}>Одговор: {r.reviewNote}</p>}
                {r.canCancel && (
                  <Button variant="danger" size="small" style={{ marginTop: 10 }} onClick={() => onWithdraw(r.id)}>
                    Повлечи го барањето
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

const styles = {
  container: { padding: '4px 16px 0', display: 'flex', flexDirection: 'column', gap: 16 },
  jobTitle: { ...font.subhead, marginTop: -8 },
  linkButton: { background: 'none', border: 'none', color: color.primary, fontWeight: 600, padding: '6px 0' },

  hoursRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0' },
  hoursValue: { ...font.title1, flexShrink: 0 },

  plan: { display: 'flex', flexDirection: 'column', gap: 10, padding: 16, borderRadius: radius.lg, background: color.surface },
  planTrack: { height: 8, borderRadius: radius.pill, background: 'var(--track)', overflow: 'hidden' },
  planBoxes: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  planBox: { padding: '8px 4px', borderRadius: radius.md, textAlign: 'center' },

  birthday: { display: 'flex', flexDirection: 'column', gap: 12, padding: '16px 0' },
  head: { display: 'flex', gap: 14 },
  headNext: { padding: 14, borderRadius: radius.md },
  when: { width: 40, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' },
  day: { ...font.title1 },
  weekday: { ...font.footnote, color: color.text },
  next: { fontSize: size.small, fontWeight: 600 },
  meta: { display: 'flex', flexWrap: 'wrap', gap: '2px 12px', ...font.subhead, color: color.text, marginTop: 2 },
  state: { fontSize: size.callout, fontWeight: 600, marginTop: 2 },
  mine: { display: 'flex', alignItems: 'center', gap: 8 },
  onIt: { flex: 1, display: 'inline-flex', alignItems: 'center', gap: 6, ...font.headline },

  foldButton: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    minHeight: 48,
    padding: 0,
    background: 'transparent',
    border: 'none',
    textAlign: 'left',
    fontSize: size.body,
    fontWeight: 500,
    color: color.text,
  },
  foldBody: { display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 4 },
  groupTitle: { ...font.overline, marginBottom: 2 },
  includeLine: { display: 'flex', gap: 8, ...font.body, marginTop: 2 },

  kindGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 },
  offHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
}
