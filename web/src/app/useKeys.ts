import { useEffect, useEffectEvent } from 'react'
import type { Overlay } from './types'

interface PresenterKeys {
  onReset(): void
  onToggleMode(): void
  onToggleOverlay(which: Overlay): void
  onClose(): void
}

function isTextField(el: EventTarget | null): el is HTMLElement {
  return (
    el instanceof HTMLElement &&
    (el.isContentEditable || el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
  )
}

/**
 * Presenter keys (PRD 7.4, FR-17): R reset, P live/replay, E evidence, C concept, Esc close.
 * Letters are ignored while a text field has focus, so a visitor typing "r" never resets.
 * Esc in a text field only leaves the field.
 */
export function useKeys(keys: PresenterKeys): void {
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    const typing = isTextField(e.target)
    if (e.key === 'Escape') {
      if (typing) e.target.blur()
      else keys.onClose()
      return
    }
    if (typing) return
    const key = e.key.toLowerCase()
    if (key === 'r') keys.onReset()
    else if (key === 'p') keys.onToggleMode()
    else if (key === 'e') keys.onToggleOverlay('evidence')
    else if (key === 'c') keys.onToggleOverlay('concept')
  })

  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])
}
