import { useEffect, useRef, useState } from 'react'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import LoginScreen from './pages/LoginScreen'
import BookingsScreen from './pages/BookingsScreen'
import NewBookingScreen from './pages/NewBookingScreen'
import ReportsScreen from './pages/ReportsScreen'
import SettingsScreen from './pages/SettingsScreen'
import MyWorkScreen from './pages/MyWorkScreen'
import StaffScreen from './pages/StaffScreen'
import BottomNav, { NAV_SPACE } from './components/BottomNav'
import Logo from './components/Logo'
import NotifySheet from './components/NotifySheet'
import PullToRefresh from './components/PullToRefresh'
import Toaster from './components/Toaster'
import { App as CapacitorApp } from '@capacitor/app'
import { handleBack } from './lib/backStack'
import { pushStatus, setupPushNotifications } from './push'
import { useLowStockCount } from './lib/lowStock'
import { useOnline } from './lib/network'
import { confirmLeave } from './lib/unsaved'
import { color, font, radius } from './theme'

const TAB = { MY_WORK: 'my-work', BOOKINGS: 'bookings', STAFF: 'staff', REPORTS: 'reports', SETTINGS: 'settings' }

// Operators get the calendar and everything about a booking, but no way to
// create one and no money screens. The server enforces the same split — every
// mutation and every report endpoint is Admin-only — so this is the honest
// shape of the app for that role, not a cosmetic hide.
//
// Creating a booking is an action, not a place, so it lives behind the + in the
// Bookings bar and opens as a modal rather than taking a tab of its own.
const NAV_ITEM = {
  [TAB.MY_WORK]: { key: TAB.MY_WORK, label: 'My Work', icon: 'balloon', iconActive: 'balloon' },
  [TAB.BOOKINGS]: { key: TAB.BOOKINGS, label: 'Bookings', icon: 'calendar', iconActive: 'calendarFill' },
  [TAB.STAFF]: { key: TAB.STAFF, label: 'Staff', icon: 'people', iconActive: 'people' },
  [TAB.REPORTS]: { key: TAB.REPORTS, label: 'Reports', icon: 'chart', iconActive: 'chartFill' },
  [TAB.SETTINGS]: { key: TAB.SETTINGS, label: 'Settings', icon: 'gear', iconActive: 'gearFill' },
}

const LABEL_MK = { [TAB.MY_WORK]: 'Моја работа', [TAB.SETTINGS]: 'Поставки' }

// Set once the notifications question was put, so it is not put on every start.
const ASKED_KEY = 'nl_push_asked'

/**
 * The tabs a login gets, home tab first — the same landing rule as the web:
 *   • Admin             → Bookings, Staff, Reports
 *   • Operator on team  → their own work first, then the bookings calendar
 *   • Operator service  → the bookings calendar (the booth's login has no work)
 *   • Employee          → only their own work; /admin/bookings refuses them
 */
function navFor({ isAdmin, isEmployee, hasMyWork }) {
  const keys = isAdmin
    ? [TAB.BOOKINGS, TAB.STAFF, TAB.REPORTS]
    : isEmployee
      ? [TAB.MY_WORK]
      : hasMyWork
        ? [TAB.MY_WORK, TAB.BOOKINGS]
        : [TAB.BOOKINGS]
  // An animator's screens are in Macedonian, and so are the tabs that lead to them.
  return [...keys, TAB.SETTINGS].map((k) => (isEmployee ? { ...NAV_ITEM[k], label: LABEL_MK[k] } : NAV_ITEM[k]))
}

function AppInner() {
  const auth = useAuth()
  const { session, isAdmin, isRestoring } = auth
  const nav = navFor(auth)
  const homeTab = nav[0].key
  const [tab, setTab] = useState(null)
  const [pendingBookingId, setPendingBookingId] = useState(null)
  // { date } while the new-booking modal is open.
  const [composer, setComposer] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  // Products running low, shown as a count on the Reports tab (Admin only).
  const lowStock = useLowStockCount(!!session && isAdmin, refreshKey)
  // Coming back online refreshes the bookings and the low-stock count by itself.
  const online = useOnline(() => setRefreshKey((k) => k + 1))
  const scroller = useRef(null)
  // The back and push handlers are registered once, so they read the role here.
  const authRef = useRef(auth)
  authRef.current = auth

  useEffect(() => {
    if (!session) return
    return setupPushNotifications(({ type, bookingId }) => {
      if (!confirmLeave()) return
      setComposer(null)
      const has = (key) => navFor(authRef.current).some((n) => n.key === key)
      // Days off and shifts lead to the staff screens: the owner answers requests
      // under Staff, a staff member reads their own under My Work.
      if (type === 'timeoff' || type === 'shift') {
        if (type === 'timeoff' && has(TAB.STAFF)) setTab(TAB.STAFF)
        else if (has(TAB.MY_WORK)) setTab(TAB.MY_WORK)
        return
      }
      // Everything else is about a booking, and only means something to a login
      // that can open bookings.
      if (!has(TAB.BOOKINGS)) return
      setTab(TAB.BOOKINGS)
      if (bookingId) setPendingBookingId(bookingId)
    })
  }, [session])

  // Say what notifications are for before Android asks, once, after the first
  // screen has had a moment to appear.
  const [isAskingPush, setIsAskingPush] = useState(false)
  const isIn = !!session && !isRestoring
  useEffect(() => {
    if (!isIn || localStorage.getItem(ASKED_KEY)) return
    let alive = true
    const t = setTimeout(async () => {
      if ((await pushStatus()) === 'prompt' && alive) setIsAskingPush(true)
    }, 1500)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [isIn])

  // The hardware back button. Anything dismissable — a sheet, a detail screen,
  // an edit form — has registered what back means for it; only when nothing has
  // does a press act on the tab bar, and only at the very root does it exit.
  useEffect(() => {
    let remove = () => {}
    CapacitorApp.addListener('backButton', () => {
      if (handleBack()) return
      // Not on the first tab: back goes there before it goes anywhere near
      // closing the app, the way a bottom-nav app is expected to behave.
      const home = navFor(authRef.current)[0].key
      setTab((current) => {
        if (current && current !== home) return home
        CapacitorApp.exitApp()
        return current
      })
    }).then((handle) => {
      remove = () => handle.remove()
    })
    return () => remove()
  }, [])

  // Each tab starts at its top.
  useEffect(() => {
    scroller.current?.scrollTo(0, 0)
  }, [tab])

  // Trading the stored refresh token for a live one takes a moment. Showing the
  // login screen during it is what used to make the app "forget" the user.
  if (isRestoring) return <Splash />
  if (!session) return <LoginScreen />

  // A role change (or a stale tab from a previous session) must never leave an
  // operator parked on an admin screen; no choice yet means the home tab.
  const activeTab = nav.some((n) => n.key === tab) ? tab : homeTab

  return (
    <div style={styles.app}>
      <div ref={scroller} style={styles.scroller}>
        <div key={activeTab} style={styles.column}>
        {activeTab === TAB.BOOKINGS && (
          <BookingsScreen
            refreshKey={refreshKey}
            pendingBookingId={pendingBookingId}
            onConsumePendingBookingId={() => setPendingBookingId(null)}
            onCreate={isAdmin ? (date) => setComposer({ date: date ?? null }) : undefined}
          />
        )}
        {activeTab === TAB.MY_WORK && <MyWorkScreen />}
        {activeTab === TAB.STAFF && isAdmin && <StaffScreen />}
        {activeTab === TAB.REPORTS && isAdmin && <ReportsScreen />}
        {activeTab === TAB.SETTINGS && <SettingsScreen />}
        </div>
      </div>

      <PullToRefresh scroller={scroller} />

      {!online && (
        <p style={styles.offline} role="status">
          {auth.isEmployee ? 'Нема интернет' : 'No connection. You see what was last loaded.'}
        </p>
      )}
      <BottomNav
        tab={activeTab}
        setTab={setTab}
        items={nav.map((n) =>
          n.key === TAB.REPORTS && lowStock > 0
            ? { ...n, badge: lowStock, badgeLabel: `${lowStock} products running low` }
            : n,
        )}
      />

      {isAskingPush && !composer && (
        <NotifySheet
          isEmployee={auth.isEmployee}
          isAdmin={isAdmin}
          onClose={() => {
            localStorage.setItem(ASKED_KEY, '1')
            setIsAskingPush(false)
          }}
        />
      )}

      {composer && isAdmin && (
        <NewBookingScreen
          initialDate={composer.date}
          onCancel={() => setComposer(null)}
          onCreated={() => {
            setComposer(null)
            setTab(TAB.BOOKINGS)
            setRefreshKey((k) => k + 1)
          }}
        />
      )}
    </div>
  )
}

function Splash() {
  return (
    <div style={styles.splash} aria-busy="true">
      <div className="sign-light" aria-hidden="true" />
      <Logo width={260} />
      <p style={font.subhead}>Signing you in…</p>
    </div>
  )
}

const styles = {
  app: { position: 'relative', height: '100%', background: color.bg },
  scroller: { height: '100%', overflowY: 'auto' },
  column: { maxWidth: 720, margin: '0 auto', paddingBottom: NAV_SPACE },
  offline: {
    ...font.footnote,
    position: 'absolute',
    zIndex: 31,
    left: '50%',
    bottom: NAV_SPACE,
    transform: 'translateX(-50%)',
    width: 'max-content',
    maxWidth: 'calc(100% - 32px)',
    color: color.warning,
    background: 'var(--offline)',
    borderRadius: radius.pill,
    fontWeight: 600,
    textAlign: 'center',
    padding: '8px 16px',
  },
  splash: {
    position: 'relative',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    background: color.bg,
  },
}

export default function App() {
  return (
    <AuthProvider>
      <AppInner />
      <Toaster />
    </AuthProvider>
  )
}
