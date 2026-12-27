import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'

// A phone without a motor, or with touch feedback off, just stays quiet.
const quiet = () => {}

/** Something was saved. */
export const buzzSaved = () => Haptics.notification({ type: NotificationType.Success }).catch(quiet)

/** Pulled far enough: letting go now refreshes. */
export const buzzTick = () => Haptics.impact({ style: ImpactStyle.Light }).catch(quiet)
