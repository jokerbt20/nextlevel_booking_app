import { PushNotifications } from '@capacitor/push-notifications'
import { registerPushToken } from './api/push'

const TOKEN_KEY = 'nl_push_token'

export function getSavedPushToken() {
  return localStorage.getItem(TOKEN_KEY)
}

/** 'granted', 'denied', 'prompt', 'prompt-with-rationale', or null where there is no push. */
export async function pushStatus() {
  try {
    return (await PushNotifications.checkPermissions()).receive
  } catch {
    return null
  }
}

/** Puts Android's question, and registers this phone when the answer is yes. */
export async function enablePush() {
  try {
    const { receive } = await PushNotifications.requestPermissions()
    if (receive === 'granted') await PushNotifications.register()
    return receive
  } catch (err) {
    console.warn('Push notification setup failed', err)
    return null
  }
}

export function setupPushNotifications(onNotificationTap) {
  const registrationListener = PushNotifications.addListener('registration', (token) => {
    localStorage.setItem(TOKEN_KEY, token.value)
    registerPushToken(token.value).catch(() => {})
  })

  const registrationErrorListener = PushNotifications.addListener('registrationError', (err) => {
    console.warn('Push registration error', err)
  })

  // The notification's data says where it leads: { type?, bookingId?, timeOffId? }.
  const tapListener = PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
    const data = action.notification?.data ?? {}
    onNotificationTap({
      type: data.type ?? null,
      bookingId: data.bookingId ? Number(data.bookingId) : null,
    })
  })

  // Asking comes later, from NotifySheet or Settings, once it is clear what for.
  pushStatus().then((status) => {
    if (status === 'granted') PushNotifications.register().catch((err) => console.warn('Push notification setup failed', err))
  })

  return () => {
    registrationListener.remove()
    registrationErrorListener.remove()
    tapListener.remove()
  }
}
