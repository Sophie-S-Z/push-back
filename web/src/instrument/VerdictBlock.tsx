// Stub from Phase 0. Owned by WS-D.
import { copy } from '../app/copy'
import type { Phase, VerdictEvent } from '../app/types'
import { Label } from '../ui/Label'
import { VerdictMark } from '../ui/VerdictMark'

export interface VerdictBlockProps {
  phase: Phase
  verdict: VerdictEvent | null
}

export function VerdictBlock({ phase, verdict }: VerdictBlockProps) {
  return (
    <div aria-live="assertive" className="flex min-h-48 flex-col justify-center gap-6">
      {verdict ? (
        <>
          <VerdictMark outcome={verdict.outcome} size="lg" />
          <dl className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <Label>{copy.verdict.finalAnswer}</Label>
              <dd className="type-body">{verdict.final_answer}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <Label>{copy.verdict.goldAnswer}</Label>
              <dd className="type-body">{verdict.gold_answer}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="type-body text-muted">
          {phase === 'streaming' ? copy.verdict.thinking : copy.verdict.waiting}
        </p>
      )}
    </div>
  )
}
