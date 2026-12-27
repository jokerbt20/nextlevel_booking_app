import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

/**
 * The app is always black, so the clock and battery are always light. Android
 * resets them when the phone itself switches between light and dark, so they are
 * set again then.
 */
export function keepStatusIconsLight() {
  if (!Capacitor.isNativePlatform()) return
  const apply = () => SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {})
  apply()
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply)
  document.addEventListener('visibilitychange', () => document.hidden || apply())
}
