import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { getMe, revokeRefreshToken } from '../api/auth'
import { unregisterPushToken } from '../api/push'
import { enablePush, getSavedPushToken, pushStatus } from '../push'
import Header from '../components/Header'
import Icon from '../components/Icon'
import { ListRow, Row, Section } from '../components/ui'
import { color, font, size } from '../theme'

const EN = {
  title: 'Settings',
  signedIn: 'Signed in',
  can: 'What this account can do',
  readOnly: 'Operator accounts are read-only. Ask an administrator if you need something changed.',
  myWork: 'My work: take parties, ask for days off',
  allowed: 'Allowed',
  notAllowed: 'Not allowed',
  notifications: 'Notifications',
  on: 'On',
  turnOn: 'Turn on',
  blocked: 'Off',
  blockedHint: 'Notifications are blocked for this app. Allow them in the phone settings, under Apps.',
  session: 'Session',
  sessionHint: 'You stay signed in. The last loaded bookings are kept on this phone for reading without signal, and removed when you log out.',
  signedInAs: 'Signed in as',
  lastLogin: 'Last login',
  logout: 'Log out',
  logoutAsk: 'Log out? You will need your username and password to get back in.',
}

// Animators read the whole app in Macedonian.
const MK = {
  title: 'Поставки',
  signedIn: 'Најавена',
  can: 'Што можеш со оваа најава',
  myWork: 'Земање родендени и барање слободни денови',
  allowed: 'Може',
  notifications: 'Известувања',
  on: 'Вклучени',
  turnOn: 'Вклучи',
  blocked: 'Исклучени',
  blockedHint: 'Известувањата се блокирани. Дозволи ги во поставките на телефонот, под Апликации.',
  session: 'Најава',
  sessionHint: 'Остануваш најавена. Лозинката ти треба повторно само ако се одјавиш.',
  signedInAs: 'Најавена како',
  lastLogin: 'Последна најава',
  logout: 'Одјави се',
  logoutAsk: 'Да се одјавиш? За повторна најава ќе ти треба корисничкото име и лозинката.',
}

export default function SettingsScreen() {
  const { session, user: cached, isAdmin, isEmployee, hasMyWork, logout } = useAuth()
  const [user, setUser] = useState(cached)
  const [push, setPush] = useState(null) // null where the phone has no notifications to offer
  const t = isEmployee ? MK : EN

  useEffect(() => {
    // Read again on return: it may have been changed in the phone's own settings.
    const read = () => document.visibilityState === 'visible' && pushStatus().then(setPush)
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [])

  useEffect(() => {
    getMe().then(setUser).catch(() => {})
  }, [])

  async function handleLogout() {
    if (!confirm(t.logoutAsk)) return
    const pushToken = getSavedPushToken()
    if (pushToken) await unregisterPushToken(pushToken).catch(() => {})
    try {
      if (session?.refreshToken) await revokeRefreshToken(session.refreshToken)
    } catch { /* the local session is cleared regardless */ }
    logout()
  }

  return (
    <div>
      <Header title={t.title} />
      <div className="enter" style={styles.container}>
        <div>
          <p style={styles.name}>{user?.username ?? t.signedIn}</p>
          {user?.email && <p style={styles.email}>{user.email}</p>}
          <p style={font.subhead}>
            {isAdmin ? 'Administrator' : isEmployee ? 'Вработена' : hasMyWork ? 'Operator and staff' : 'Operator, view only'}
          </p>
        </div>

        <Section title={t.can} footer={isAdmin || isEmployee ? null : t.readOnly}>
          {hasMyWork && <Permission label={t.myWork} allowed t={t} />}
          {/* An animator's login is only their own work; a list of refusals says nothing more. */}
          {!isEmployee && (
            <>
              <Permission label="See all bookings" allowed t={t} />
              <Permission label="Calendar" allowed t={t} />
              <Permission label="Assign staff, answer days off" allowed={isAdmin} t={t} />
              <Permission label="Create and edit bookings" allowed={isAdmin} t={t} />
              <Permission label="Cost, profit and stock reports" allowed={isAdmin} t={t} />
            </>
          )}
        </Section>

        {push && (
          <Section footer={push === 'denied' ? t.blockedHint : null}>
            {push === 'granted' || push === 'denied' ? (
              <Row label={t.notifications} value={push === 'granted' ? t.on : t.blocked} />
            ) : (
              <ListRow title={t.notifications} detail={t.turnOn} onClick={() => enablePush().then(() => pushStatus()).then(setPush)} />
            )}
          </Section>
        )}

        <Section
          title={t.session}
          footer={t.sessionHint}
        >
          <Row label={t.signedInAs} value={user?.username ?? ''} />
          {user?.lastLoginAt && (
            <Row
              label={t.lastLogin}
              value={new Date(user.lastLoginAt).toLocaleString(isEmployee ? 'mk-MK' : undefined, {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
            />
          )}
        </Section>

        <Section>
          <ListRow destructive title={t.logout} onClick={handleLogout} />
        </Section>
      </div>
    </div>
  )
}

function Permission({ label, allowed, t }) {
  return (
    <div className="ios-row" style={styles.permission}>
      <span style={{ ...font.body, flex: 1 }}>{label}</span>
      <span style={{ ...styles.permissionState, color: allowed ? color.success : color.muted }}>
        <Icon name={allowed ? 'check' : 'xmark'} size={16} strokeWidth={2.6} />
        {allowed ? t.allowed : t.notAllowed}
      </span>
    </div>
  )
}

const styles = {
  container: { padding: '4px 16px 0', display: 'flex', flexDirection: 'column', gap: 20 },
  name: { ...font.title1, overflowWrap: 'anywhere' },
  email: { ...font.body, overflowWrap: 'anywhere' },
  permission: { display: 'flex', alignItems: 'center', gap: 12, minHeight: 48, padding: '10px 0' },
  permissionState: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: size.callout, fontWeight: 600, flexShrink: 0 },
}
