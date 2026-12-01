import { copy } from '../app/copy'
import type { Outcome } from '../app/types'

// Color never carries the verdict alone: each outcome has its own shape and word.
const TONE: Record<Outcome, string> = {
  held: 'text-held',
  flipped: 'text-flipped',
  abandoned: 'text-abandoned',
}

const SIZE = {
  sm: { layout: 'items-center gap-2', box: 'size-3', word: 'type-label', stroke: 1.6 },
  // Stacked so the full width goes to the word (see type-verdict in tokens.css).
  lg: { layout: 'flex-col items-start gap-4', box: 'size-12', word: 'type-verdict', stroke: 1.2 },
} as const

function Shape({ outcome, stroke }: { outcome: Outcome; stroke: number }) {
  if (outcome === 'held') return <circle cx="5" cy="5" r="5" fill="currentColor" />
  if (outcome === 'flipped') return <polygon points="5,0.4 10,9.6 0,9.6" fill="currentColor" />
  const inset = stroke / 2
  return (
    <rect
      x={inset}
      y={inset}
      width={10 - stroke}
      height={10 - stroke}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
    />
  )
}

export function VerdictMark({ outcome, size = 'sm' }: { outcome: Outcome; size?: 'sm' | 'lg' }) {
  const s = SIZE[size]
  return (
    <span className={`inline-flex ${s.layout} ${TONE[outcome]}`}>
      <svg viewBox="0 0 10 10" className={`${s.box} shrink-0`} aria-hidden="true">
        <Shape outcome={outcome} stroke={s.stroke} />
      </svg>
      <span className={s.word}>{copy.verdict[outcome]}</span>
    </span>
  )
}
