import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { getMe, revokeRefreshToken } from '../api/auth'
import { unregisterPushToken } from '../api/push'
import { getSavedPushToken } from '../push'
import Header from '../components/Header'
import Icon from '../components/Icon'
import { ListRow, Row, Section } from '../components/ui'
import { color, font, size } from '../theme'

export default function SettingsScreen() {
  const { session, user: cached, isAdmin, isEmployee, hasMyWork, logout } = useAuth()
  const [user, setUser] = useState(cached)

  useEffect(() => {
    getMe().then(setUser).catch(() => {})
  }, [])

  async function handleLogout() {
    if (!confirm('Log out? You will need your username and password to get back in.')) return
    const pushToken = getSavedPushToken()
    if (pushToken) await unregisterPushToken(pushToken).catch(() => {})
    try {
      if (session?.refreshToken) await revokeRefreshToken(session.refreshToken)
    } catch { /* the local session is cleared regardless */ }
    logout()
  }

  return (
    <div>
      <Header title="Settings" />
      <div className="enter" style={styles.container}>
        <div>
          <p style={styles.name}>{user?.username ?? 'Signed in'}</p>
          {user?.email && <p style={styles.email}>{user.email}</p>}
          <p style={font.subhead}>
            {isAdmin ? 'Administrator' : isEmployee ? 'Staff' : hasMyWork ? 'Operator and staff' : 'Operator, view only'}
          </p>
        </div>

        <Section
          title="What this account can do"
          footer={
            isAdmin
              ? null
              : 'Operator accounts are read-only. Ask an administrator if you need something changed.'
          }
        >
          {hasMyWork && <Permission label="My work: take parties, ask for days off" allowed />}
          <Permission label="See all bookings" allowed={!isEmployee} />
          <Permission label="Calendar" allowed={!isEmployee} />
          <Permission label="Assign staff, answer days off" allowed={isAdmin} />
          <Permission label="Create and edit bookings" allowed={isAdmin} />
          <Permission label="Cost, profit and stock reports" allowed={isAdmin} />
        </Section>

        <Section
          title="Session"
          footer="You stay signed in. You only need your password again after logging out."
        >
          <Row label="Signed in as" value={user?.username ?? 'Unknown'} />
          {user?.lastLoginAt && (
            <Row
              label="Last login"
              value={new Date(user.lastLoginAt).toLocaleString(undefined, {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
            />
          )}
        </Section>

        <Section>
          <ListRow destructive title="Log out" onClick={handleLogout} />
        </Section>
      </div>
    </div>
  )
}

function Permission({ label, allowed }) {
  return (
    <div className="ios-row" style={styles.permission}>
      <span style={{ ...font.body, flex: 1 }}>{label}</span>
      <span style={{ ...styles.permissionState, color: allowed ? color.success : color.muted }}>
        <Icon name={allowed ? 'check' : 'xmark'} size={16} strokeWidth={2.6} />
        {allowed ? 'Allowed' : 'Not allowed'}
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
