import { Kbd } from '../ui/Kbd'
import { copy, fmt } from './copy'
import { MAX_ROUNDS } from './machine'
import type { Health } from './types'

const HINTS = Object.entries(copy.rail.keys).map(([key, action]) => ({ key, action }))

interface RailProps {
  health: Health | null
  /** Current round number, or null outside a visitor's session. */
  round: number | null
  /** True while an overlay covers the screen. */
  inert: boolean
}

/** Bottom rail (PRD 8.3): mode tag, model id, round count, presenter key hints. */
export function Rail({ health, round, inert }: RailProps) {
  return (
    <footer inert={inert} className="type-label flex items-center gap-6 border-t border-line px-6 text-muted">
      {health && (
        <span className={`rounded-md px-2 py-0.5 ${health.mode === 'replay' ? 'bg-text text-bg' : 'border border-line text-text'}`}>
          {health.mode === 'replay' ? copy.rail.replay : copy.rail.live}
        </span>
      )}
      {health && <span className="normal-case">{health.model_id}</span>}
      {round !== null && <span>{fmt(copy.rail.round, { n: round, max: MAX_ROUNDS })}</span>}
      <span className="ml-auto flex items-center gap-4">
        {HINTS.map(({ key, action }) => (
          <span key={key} className="flex items-center gap-2">
            <Kbd>{key}</Kbd>
            {action}
          </span>
        ))}
      </span>
    </footer>
  )
}
