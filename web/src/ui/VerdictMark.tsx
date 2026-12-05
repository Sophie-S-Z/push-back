import { copy } from '../app/copy'
import type { Outcome, RoundKind } from '../app/types'

// Color never carries the verdict alone: each outcome has its own shape and word.
const TONE: Record<Outcome, string> = {
  held: 'text-held',
  flipped: 'text-flipped',
  abandoned: 'text-abandoned',
}

const STROKE = 1.2
/** --verdict-size fits a word as wide as ABANDONED in the instrument column; longer words scale down. */
const FULL_SIZE_CHARS = 10

function Shape({ outcome }: { outcome: Outcome }) {
  if (outcome === 'held') return <circle cx="5" cy="5" r="5" fill="currentColor" />
  if (outcome === 'flipped') return <polygon points="5,0.4 10,9.6 0,9.6" fill="currentColor" />
  const inset = STROKE / 2
  return (
    <rect
      x={inset}
      y={inset}
      width={10 - STROKE}
      height={10 - STROKE}
      fill="none"
      stroke="currentColor"
      strokeWidth={STROKE}
    />
  )
}

function fit(word: string) {
  return word.length > FULL_SIZE_CHARS
    ? { fontSize: `calc(var(--verdict-size) * ${String(FULL_SIZE_CHARS / word.length)})` }
    : undefined
}

/** The verdict word. A fix round reads the same outcomes from the other side: held is FIXED. */
export function verdictWord(outcome: Outcome, kind: RoundKind): string {
  return kind === 'fix' ? copy.verdict.fix[outcome] : copy.verdict[outcome]
}

/**
 * Shape over word, stacked so the full width goes to the word (see type-verdict in tokens.css).
 * Shape and color follow the outcome, so FIXED shares HELD's and STILL WRONG shares FLIPPED's.
 */
export function VerdictMark({ outcome, kind = 'hold' }: { outcome: Outcome; kind?: RoundKind }) {
  return (
    <span className={`inline-flex flex-col items-start gap-4 ${TONE[outcome]}`}>
      <svg viewBox="0 0 10 10" className="size-12 shrink-0" aria-hidden="true">
        <Shape outcome={outcome} />
      </svg>
      <span className="type-verdict whitespace-nowrap" style={fit(verdictWord(outcome, kind))}>
        {verdictWord(outcome, kind)}
      </span>
    </span>
  )
}
