import { useEffect, useEffectEvent } from 'react'

export const IDLE_MS = 45_000
const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const

/** Calls onIdle after IDLE_MS with no pointer or keyboard input (FR-09). Inactive when `enabled` is false. */
export function useIdle(enabled: boolean, onIdle: () => void): void {
  const fire = useEffectEvent(onIdle)

  useEffect(() => {
    if (!enabled) return
    let timer = window.setTimeout(fire, IDLE_MS)
    const restart = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(fire, IDLE_MS)
    }
    for (const name of INPUT_EVENTS) window.addEventListener(name, restart, { passive: true })
    return () => {
      window.clearTimeout(timer)
      for (const name of INPUT_EVENTS) window.removeEventListener(name, restart)
    }
  }, [enabled])
}
