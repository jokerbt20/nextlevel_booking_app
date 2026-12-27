import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

/**
 * Keeps the clock and battery readable when the phone changes between light and
 * dark while the app is open (sunset, battery saver). Android only sets this at
 * launch, which left white icons on a white bar until the next cold start.
 */
export function followSystemTheme() {
  if (!Capacitor.isNativePlatform()) return
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const apply = () =>
    SystemBars.setStyle({ style: query.matches ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
  apply()
  query.addEventListener('change', apply)
}
