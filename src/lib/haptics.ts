// Vibration on Android (Vibration API) and a haptic tick on iPhone.
//
// iOS Safari has no `navigator.vibrate`. Since iOS 18, toggling an `<input type="checkbox" switch>` plays the
// system haptic, and that also works when a hidden switch is clicked from script, as long as it happens
// during a tap (click, pointerup or touchend handlers). Outside a tap, iOS stays silent.

const hasVibrationApi = (): boolean => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'

let iosSwitch: HTMLLabelElement | null = null

function iosTick(): void {
  if (typeof document === 'undefined') return
  if (iosSwitch === null) {
    const label = document.createElement('label')
    label.ariaHidden = 'true'
    label.style.display = 'none'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    input.tabIndex = -1
    label.appendChild(input)
    document.body.appendChild(label)
    iosSwitch = label
  }
  iosSwitch.click()
}

/** Vibrate with a pattern. Android only: on iPhone this can't work outside a tap, so it does nothing. */
export function vibrate(pattern: number | number[]): void {
  if (!hasVibrationApi()) return
  try {
    navigator.vibrate(pattern)
  } catch {
    // Some browsers throw when vibration is blocked; ignore.
  }
}

/** Haptic feedback from a tap handler (click / pointerup): a vibration on Android, a tick on iPhone. */
export function haptic(pattern: number | number[]): void {
  if (hasVibrationApi()) vibrate(pattern)
  else iosTick()
}

/** iPhone-only tick for the end of a tap, when Android already vibrated as the finger went down. */
export function tapTick(): void {
  if (!hasVibrationApi()) iosTick()
}
